"""Reads a student's file (PDF, Word, PowerPoint, text or a photo) into clean notes for the open world.
The heavy reading runs in its own small process, so a broken file can be stopped and never slows down other players.
Nothing is written to disk: a file lives in memory while it is read, and its text for ten minutes after that.
Pages stay separated by a form feed, so the page can let the student choose which pages to play."""
import collections
import concurrent.futures
import io
import itertools
import json
import os
import re
import secrets
import subprocess
import sys
import threading
import time
import xml.etree.ElementTree as ET
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ingest  # noqa: E402

MAX_BYTES = 25 * 1024 * 1024
MAX_PAGES, MAX_CHARS, MAX_XML = 1000, 2_000_000, 80_000_000
READ_TIME, SCAN_TIME, SCAN_PAGES, SCAN_STEP = 90, 280, 120, 4
TYPES = "PDF, Word (.docx), PowerPoint (.pptx), text files and photos of notes"
PAGE = "\f"


class Unreadable(Exception):
    """The message is shown to the student."""


# ------------------------------------------------------------------ which kind of file is it? (the name can lie, the content cannot)
def kind_of(name, data):
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if b"%PDF-" in data[:1024]:
        return "pdf"
    if data[:4] == b"PK\x03\x04":
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                names = z.namelist()
        except zipfile.BadZipFile:
            raise Unreadable("This file is damaged. Try saving or downloading it again.")
        if "word/document.xml" in names:
            return "docx"
        if any(n.startswith("ppt/slides/") for n in names):
            return "pptx"
        raise Unreadable(f"I can't read this kind of file. I can read {TYPES}.")
    if data[:8] == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
        if ext in ("docx", "pptx") or "EncryptedPackage".encode("utf-16-le") in data:
            raise Unreadable("This file is locked with a password. Remove the password and try again.")
        raise Unreadable("This is an old Office file. Open it, choose Save As, pick .docx or PDF, and try again.")
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if ext == "rtf" or data[:5] == b"{\\rtf":
        raise Unreadable("I can't read .rtf files. Save it as .docx or PDF and try again.")
    if ext in ("pdf", "docx", "pptx"):
        raise Unreadable("This file is damaged. Try saving or downloading it again.")
    if ext in ("txt", "md", "text", "csv", "html", "htm", ""):
        return "html" if ext in ("html", "htm") else "text"
    raise Unreadable(f"I can't read this kind of file. I can read {TYPES}.")


def plain_text(data):
    for bom, enc in ((b"\xff\xfe", "utf-16"), (b"\xfe\xff", "utf-16"), (b"\xef\xbb\xbf", "utf-8-sig")):
        if data.startswith(bom):
            return data.decode(enc, "replace")
    try:
        s = data.decode("utf-8")
    except UnicodeDecodeError:
        s = data.decode("cp1252", "replace")
    if s.count("\x00") > len(s) // 50 or sum(c < " " and c not in "\n\r\t\f" for c in s[:20000]) > 200:
        raise Unreadable(f"I can't read this kind of file. I can read {TYPES}.")
    return s.replace(PAGE, "\n")


# ------------------------------------------------------------------ Word
W, M, MC = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}", "{http://schemas.openxmlformats.org/officeDocument/2006/math}", "{http://schemas.openxmlformats.org/markup-compatibility/2006}"


def docx(data):
    """Pages (as Word last saw them) of lines. Keeps headings, list items, tables, tabs, equations and text boxes."""
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        if z.getinfo("word/document.xml").file_size > MAX_XML:
            raise Unreadable("This Word file is too big to read. Split it into smaller files.")
        root = ET.fromstring(z.read("word/document.xml"))
        pics = sorted((i for i in z.infolist() if re.match(r"word/media/.+\.(png|jpe?g|webp)$", i.filename, re.I) and 15_000 < i.file_size < 12_000_000), key=lambda i: [int(x) for x in re.findall(r"\d+", i.filename)])
        pics = [z.read(i) for i in pics[:12]]
    pages = [[]]

    def turn():
        if any(s.strip() for s in pages[-1]):
            pages.append([])

    def para(p, sink):
        out, boxes = [], []

        def walk(e):
            t = e.tag
            if t in (W + "t", M + "t"):
                out.append(e.text or "")
            elif t == W + "tab":
                out.append(" ")
            elif t in (W + "br", W + "cr"):
                if e.get(W + "type") == "page" and sink is None:
                    flush(); turn()
                else:
                    out.append("\n")
            elif t == W + "lastRenderedPageBreak":
                if sink is None and "".join(out).strip() == "":
                    turn()
            elif t == W + "txbxContent":
                boxes.append(e)
            elif t in (MC + "Fallback", W + "pPr", W + "rPr", W + "del", W + "instrText"):
                return
            else:
                for c in e:
                    walk(c)

        def flush():
            s = "".join(out).strip()
            out.clear()
            if s:
                st = p.find(f"{W}pPr/{W}pStyle")
                st = (st.get(W + "val") or "").lower() if st is not None else ""
                if st.startswith(("heading", "title")):
                    s = "# " + s.replace("\n", " ")
                elif p.find(f"{W}pPr/{W}numPr") is not None:
                    s = "• " + s
                (pages[-1] if sink is None else sink).append(s)
        for c in p:
            walk(c)
        flush()
        for b in boxes:
            block(b, sink)

    def table(t, sink):
        for row in t.iter(W + "tr"):
            cells = []
            for c in row.findall(W + "tc"):
                inner = []
                block(c, inner)
                cells.append(inner)
            words = [" ".join(x.lstrip("#• ") for x in c) for c in cells]
            words = [w for w in words if w.strip()]
            to = pages[-1] if sink is None else sink
            if any(len(w.split()) > 40 for w in words):          # a table used only to place text on the page
                for c in cells:
                    to.extend(c)
            elif words:
                to.append(words[0] + (": " + ", ".join(words[1:]) if words[1:] else ""))

    def block(e, sink):
        for c in e:
            if c.tag == W + "p":
                para(c, sink)
            elif c.tag == W + "tbl":
                table(c, sink)
            elif c.tag in (W + "sdt", W + "sdtContent", W + "ins", W + "customXml", W + "smartTag"):
                block(c, sink)
    block(root.find(W + "body"), None)
    out = []
    for p in pages:                                                # Word does not always know its pages: the usual parts of a report also start a new one
        out.append([])
        for x in p:
            s = x.lstrip("# ")
            if out[-1] and len(s) < 60 and (SKIP_HEAD.match(s) or PART_HEAD.match(s)):
                out.append([])
            out[-1].append(x)
    return ["\n".join(p) for p in out if p], pics


# ------------------------------------------------------------------ PDF
def garbled(s):
    """Some PDFs show fine but hide nonsense behind the letters. Those pages are read like a scan."""
    s = re.sub(r"\s", "", s)
    if len(s) < 40:
        return False
    odd = sum(c == "\ufffd" or "\ue000" <= c <= "\uf8ff" or c < " " for c in s) + 6 * len(re.findall(r"\(cid:\d+\)|/[a-z]\d{2,}", s))
    return odd > len(s) * 0.25


def pdf(data, tell=lambda **k: None):
    """(page texts, pages that are only pictures, number of pages). PDFium is quick and rarely splits words; pypdf is the backup."""
    try:
        import pypdfium2 as fium
    except ImportError:
        return pdf_backup(data, tell)
    try:
        doc = fium.PdfDocument(data)
        total = len(doc)
    except fium.PdfiumError as e:
        if "password" in str(e).lower() or "security" in str(e).lower():
            raise Unreadable("This PDF is locked with a password. Remove the password and try again.")
        return pdf_backup(data, tell)
    out, scans, t0 = [], [], time.time()
    for n in range(min(total, MAX_PAGES)):
        if time.time() - t0 > READ_TIME - 20:
            break
        s, seen = "", False
        try:
            p = doc[n]
            s = p.get_textpage().get_text_range()
            if garbled(s):
                s, seen = "", True
            elif len(s.strip()) < 25:                             # a picture of a page, or words drawn as shapes, not an empty page
                kinds = [o.type for o in itertools.islice(p.get_objects(max_depth=3), 400)]
                seen = 3 in kinds or kinds.count(2) > 60
        except Exception:
            pass
        if seen:
            scans.append(n)
        out.append(re.sub("[\x02\ufffe]\\s*", "\u00ad\n", s))
        if n % 10 == 9:
            tell(page=n + 1, pages=total)
    if not total:
        raise Unreadable("This PDF has no pages.")
    return out, scans, total


def pdf_backup(data, tell):
    from pypdf import PdfReader
    from pypdf.errors import FileNotDecryptedError, DependencyError
    try:
        r = PdfReader(io.BytesIO(data))
        if r.is_encrypted and not r.decrypt(""):
            raise Unreadable("This PDF is locked with a password. Remove the password and try again.")
        total = len(r.pages)
    except (FileNotDecryptedError, DependencyError):
        raise Unreadable("This PDF is locked. Save an unlocked copy and try again.")
    except Unreadable:
        raise
    except Exception:
        raise Unreadable("This PDF is damaged. Try saving or downloading it again.")
    if not total:
        raise Unreadable("This PDF has no pages.")
    out, scans, t0 = [], [], time.time()
    for n in range(min(total, MAX_PAGES)):
        if time.time() - t0 > READ_TIME - 20:
            break
        try:
            p = r.pages[n]
            s = p.extract_text() or ""
        except Exception:
            p, s = None, ""
        if garbled(s):
            s = ""
            scans.append(n)
        elif len(s.strip()) < 25 and p is not None:
            try:                                                 # a picture of a page, or a page drawn without any text, not an empty one
                if len(p.images) or len(p.get_contents().get_data() if p.get_contents() else b"") > 3000:
                    scans.append(n)
            except Exception:
                pass
        out.append(s)
        if n % 5 == 4:
            tell(page=n + 1, pages=total)
    return out, scans, total


# ------------------------------------------------------------------ from pages to notes a story can use
BULLET = re.compile(r"^\s*(?:[-–*•▪◦‣●○■➢✓\uf0b7\uf0a7\uf0d8]|\(?(?:\d{1,2}(?:\.\d{1,2})*|[a-zA-Z]|[ivx]{1,4})[.)]|\d{1,2}(?:\.\d{1,2})+(?= [A-Z])|(?:Step|Fig\.?|Figure|Table|Unit|Chapter|Part|Module|Q)\s?\d+[.:]?)\s+")
MARK = re.compile(r"^\s*[-–*•▪◦‣●○■➢✓\uf0b7\uf0a7\uf0d8]\s*")
SPACED = re.compile(r"^(?:\S ){5,}\S$|(?:\b\w ){6,}")
SKIP_HEAD = re.compile(r"^\W*(?:table of contents|contents|list of (?:figures|tables|abbreviations|symbols)(?: and \w+)?|acknowledge?ments?|bona ?fide certificate|certificate|declaration|index|references|bibliography|works cited)\W*$", re.I)
PART_HEAD = re.compile(r"^(?:abstract|preface|introduction|(?:chapter|unit|module|appendix|annexure)[ -]*(?:\d+|[ivx]+|[a-z])\b.*|1\.?0? introduction)\W*$", re.I)
END_HEAD = re.compile(r"^\W*(?:chapter )?[\divx.]*\W*(?:references|bibliography|works cited)\W*$", re.I)


def wrap_lines(lines):
    """Joins lines that were only broken because the page ended there; headings, list items and table rows stay apart."""
    wide = sorted(len(x) for x in lines)[int(len(lines) * 0.85)] if lines else 0
    out, prev = [], 0
    for raw in lines:
        s = raw.strip()
        if not s:
            prev = 0
            continue
        full, low = prev > max(28, wide * 0.68), s[0].islower()
        if out and out[-1].endswith("\u00ad") and prev:
            out[-1] = out[-1][:-1] + s
        elif out and prev and not s.startswith("#") and not out[-1].startswith("#") and not BULLET.match(s) and (low and not re.search(r"[.!?:]$", out[-1]) or low and full or prev > max(45, wide * 0.85) and not re.search(r"[.!?:]$", out[-1])):
            a = out[-1]
            if low and re.search(r"[a-z]{2}-$", a):
                out[-1] = a[:-1] + s
            else:
                out[-1] = a + " " + s
        else:
            out.append(s)
        prev = len(s)
    return out


def tidy(pages, wrap):
    """Takes out what is not study material: running headers, page numbers, cover, contents, certificates, references."""
    fix = str.maketrans({"ﬁ": "fi", "ﬂ": "fl", "ﬀ": "ff", "ﬃ": "ffi", "ﬄ": "ffl", "ﬅ": "st", "\u00a0": " ", "\u200b": "", "\ufeff": "", "\x00": "", "\f": "\n", "\r": "\n", "\t": " ", "\x0b": "\n"})
    pages = [[re.sub(r"(?<=[A-Za-z]{2}) -(?=[A-Za-z]{2})", "-", re.sub(r" {2,}", " ", x)).strip() for x in p.replace("\r\n", "\n").translate(fix).split("\n")] for p in pages]
    if wrap:
        same, count = lambda s: re.sub(r"\d+", "#", s.lower()), collections.Counter()
        edge = lambda p: [i for i in (lambda k: k[:3] + k[-3:])([i for i, x in enumerate(p) if x])]
        for p in pages:
            count.update({same(p[i]) for i in edge(p)})
        often = {s for s, n in count.items() if n >= max(3, 0.35 * len(pages)) and len(s) < 110}
        for p in pages:
            rows = [i for i, x in enumerate(p) if x]
            for i, near in [(i, True) for i in rows[:3]] + [(i, False) for i in rows[:-4:-1]]:      # from the edge inwards, stopping at the first real line
                if i == rows[0] or near is False and i == rows[-1]:
                    going = True
                if not going:
                    continue
                if same(p[i]) in often or re.fullmatch(r"(?i)\W*(?:page|slide)?\W*(?:\d{1,4}|[ivxl]{1,6})(?:\W*(?:of|/)\W*\d{1,4})?\W*", p[i]):
                    p[i] = ""
                else:
                    going = False
        pages = [[x for x in p if not SPACED.search(x)] for p in pages]
    full, out, ending = sum(len(" ".join(p).split()) for p in pages), [], False
    prose = lambda p: sum(1 for s in re.split(r"(?<=[.!?])\s+", " ".join(x if x[-1:] in ".:;!?" or len(x) > 40 else x + "." for x in p if x)) if len(s.split()) >= 7)
    wordy = sum(prose(p) >= 2 for p in pages) >= 0.35 * len(pages)
    front, k = len(pages) > 5 and wordy, 0
    for n, p in enumerate(pages):
        lines = [x for x in p if x]
        body = False
        if lines:
            dots = sum(bool(re.search(r"(?:\.{3,}|…|\s)\s*(?:\d{1,3}|[ivxl]{1,5})$", x)) for x in lines)
            contents = len(lines) >= 5 and dots >= 0.5 * len(lines)
            head = next((x.lstrip("# ") for x in lines[:3] if SKIP_HEAD.match(x.lstrip("# "))), None)
            early = n < max(4, min(18, len(pages) * 0.25))
            if contents or (early and len(pages) > 5 and head and not END_HEAD.match(head)):
                lines = []
            elif front and early and prose(lines) < 3:             # cover pages have names and numbers, hardly any sentences
                lines = []
            else:
                body = True
        if body:
            front = False
            if ending and any(re.match(r"^\W*(?:appendix|annexure|chapter|unit)\b", x.lstrip("# "), re.I) for x in lines[:4]):
                ending = False
            if ending:
                lines = []
            for i, x in enumerate(lines):
                if n >= 0.6 * len(pages) and END_HEAD.match(x.lstrip("# ")):
                    after = lines[i + 1:]
                    back = next((j for j, y in enumerate(after) if re.match(r"^\W*(?:appendix|annexure)\b", y, re.I)), None)
                    lines, ending = lines[:i] + (after[back:] if back is not None else []), back is None and len(pages) > 1
                    break
        lines = wrap_lines(lines) if wrap else lines
        lines = [MARK.sub("", x).lstrip("# ").strip() for x in lines]
        out.append("\n".join(x for x in lines if x))
    kept = sum(len(t.split()) for t in out)
    if kept < 0.5 * full:                                         # too much would be lost, so this file is built differently: keep it all
        out, kept = ["\n".join(y for y in (MARK.sub("", x).lstrip("# ").strip() for x in (wrap_lines(p) if wrap else p)) if y) for p in pages], full
    skipped = any(p and not t for p, t in zip((" ".join(q).strip() for q in pages), out))
    for i in range(len(out) - 1):                                 # a sentence that runs over to the next page
        nxt = next((j for j in range(i + 1, min(i + 3, len(out))) if out[j]), None)
        if wrap and out[i] and nxt and re.search(r"[a-z,;]$", out[i]) and out[nxt][0].islower():
            head, _, rest = out[nxt].partition("\n")
            m = re.match(r".*?[.!?](?=\s|$)", head)
            if m and len(m[0]) < 400:
                out[i] += " " + m[0]
                out[nxt] = (head[m.end():].strip() + "\n" + rest).strip()
    return out, skipped


def read_file(name, data, tell=lambda **k: None):
    """Runs in the small process. {pages, scans, pics, total, kind, skipped}"""
    kind = kind_of(name, data)
    scans, pics, total = [], [], None
    try:
        if kind == "pdf":
            pages, scans, total = pdf(data, tell)
        elif kind == "docx":
            pages, pics = docx(data)
        elif kind == "pptx":
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                if sum(i.file_size for i in z.infolist() if i.filename.startswith("ppt/slides/slide")) > MAX_XML:
                    raise Unreadable("This PowerPoint is too big to read. Split it into smaller files.")
            pages = [re.sub(r"^# Slide \d+: ", "", p.strip()) for p in re.split(r"\n(?=# Slide \d+: )", ingest._pptx(data)) if p.strip()]
        elif kind == "html":
            p = ingest._Strip()
            p.feed(plain_text(data))
            pages = ["".join(p.out)]
        elif kind == "text":
            pages = [plain_text(data)]
        else:
            pages = []
    except Unreadable:
        raise
    except Exception as e:
        print(type(e).__name__, str(e)[:200], file=sys.stderr)
        raise Unreadable("This file is damaged. Try saving or downloading it again.")
    return {"kind": kind, "pages": pages, "scans": scans, "total": total or len(pages), "pics": pics if sum(len(p.split()) for p in pages) < 40 else []}


# ------------------------------------------------------------------ jobs
JOBS, _lock = collections.OrderedDict(), threading.Lock()
_pool = concurrent.futures.ThreadPoolExecutor(max_workers=3, thread_name_prefix="reader")
_eyes = concurrent.futures.ThreadPoolExecutor(max_workers=4, thread_name_prefix="scan")
WAITING = 12


def start(name, data, ai=True):
    if not data:
        raise Unreadable("This file is empty.")
    if len(data) > MAX_BYTES:
        raise Unreadable("This file is bigger than 25 MB. Try a smaller one.")
    kind_of(name, data)                                            # a wrong kind of file is refused at once
    with _lock:
        now = time.time()
        for k in [k for k, j in JOBS.items() if now - j["at"] > 600]:
            del JOBS[k]
        if sum(j["state"] == "reading" for j in JOBS.values()) >= WAITING:
            raise Unreadable("Many files are being read right now. Try again in a minute.")
        jid = secrets.token_hex(12)
        JOBS[jid] = {"id": jid, "at": now, "state": "reading", "say": "Opening your file", "done": 0.05}
    _pool.submit(_run, JOBS[jid], name, data, ai)
    return JOBS[jid]


def get(jid):
    with _lock:
        j = JOBS.get(jid)
        return dict(j) if j else None


def _child(job, name, data):
    """Reads the file in another process, which is stopped if it takes too long."""
    env = {k: v for k, v in os.environ.items() if not re.search(r"KEY|TOKEN|SECRET|PASS|DATABASE", k)}      # the file reader needs no secrets
    p = subprocess.Popen([sys.executable, os.path.abspath(__file__), "--read"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=env, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    timer = threading.Timer(READ_TIME, p.kill)
    timer.start()
    last = {}
    try:
        try:
            p.stdin.write(json.dumps(name).encode() + b"\n" + data)
            p.stdin.close()
        except OSError:
            pass
        for line in p.stdout:
            last = json.loads(line)
            if "page" in last:
                job.update(say=f"Reading page {last['page']} of {last['pages']}", done=0.05 + 0.75 * last["page"] / last["pages"])
        p.wait()
    except ValueError:
        last = {}
    finally:
        timer.cancel()
        if p.poll() is None:
            p.kill()
        p.stdout.close()
    if "error" in last:
        raise Unreadable(last["error"])
    if "kind" not in last:
        raise Unreadable("This file could not be read. Try another copy, or paste the text instead.")
    return last


def look(job, data, got):
    """Pages that are only pictures are read by an AI that can see."""
    import base64
    import llm
    pages, todo = got["pages"], []
    if got["kind"].startswith("image/"):
        pages.append("")
        todo = [(0, lambda: (data, got["kind"]))]
    elif got["pics"]:
        base = len(pages)
        for i, b in enumerate(got["pics"]):
            pages.append("")
            raw = base64.b64decode(b)
            todo.append((base + i, lambda raw=raw: (raw, kind_of("", raw))))
    else:
        few = got["scans"][:SCAN_PAGES]
        groups = [few[i:i + SCAN_STEP] for i in range(0, len(few), SCAN_STEP)]
        todo = [(g[0], lambda g=g: (ingest.pdf_pages(data, g), "application/pdf")) for g in groups]
    said, t0 = 0, time.time()

    def one(make):
        llm.patience(45)
        d, mime = make()
        return llm.transcribe(d, mime)
    jobs = {_eyes.submit(one, make): n for n, make in todo}
    job.update(say="Reading the pictures of your pages", done=0.3)
    failed = 0
    try:
        for f in concurrent.futures.as_completed(jobs, timeout=SCAN_TIME):
            try:
                s = re.sub(r"[*_]{2,}", "", f.result())
                s = re.sub(r"(?m)^\s*```.*$", "", s)
                pages[jobs[f]] = (pages[jobs[f]] + "\n" + s).strip()
            except Exception as e:
                failed += 1
                print("reader: a picture was not read:", type(e).__name__, str(e)[:120], flush=True)
            said += 1
            job.update(done=0.3 + 0.65 * said / len(todo))
    except concurrent.futures.TimeoutError:
        failed += len(todo) - said
        for f in jobs:
            f.cancel()
    return failed, len(todo)


def _run(job, name, data, ai):
    try:
        got = _child(job, name, data)
        note, pics = [], got["kind"].startswith("image/") or bool(got["pics"])
        words = lambda: sum(len(re.findall(r"\w+", p)) for p in got["pages"])
        need = pics or bool(got["scans"])
        before = words()
        if need:
            import llm
            if ai and llm.available():
                failed, tried = look(job, data, got)
                if failed == tried and before < 25:
                    raise Unreadable("This file is only pictures, and the picture reader is busy right now. Try again in a few minutes, or paste the text.")
                if failed:
                    note.append("Some pages are pictures I couldn't read.")
                if len(got["scans"]) > SCAN_PAGES:
                    note.append(f"I could read only the first {SCAN_PAGES} pages that are pictures.")
            elif before < 25:
                raise Unreadable("This file is only pictures. The picture reader isn't available right now, so please paste the text.")
            else:
                note.append("Some pages are pictures I couldn't read.")
        job.update(say="Tidying up", done=0.97)
        wrap = got["kind"] == "pdf"
        pages, skipped = tidy(got["pages"], wrap)
        if skipped:
            note.append("I left out pages like the cover, contents and references.")
        if len(got["pages"]) < got["total"]:
            note.append(f"This file is very long, so I read the first {len(got['pages'])} pages.")
        text = PAGE.join(pages)
        if len(text) > MAX_CHARS:
            text = text[:MAX_CHARS]
            note.append("This file is very long, so I left out the end.")
        n = len(re.findall(r"\w+", text))
        if n < 3:
            raise Unreadable("I found no words in this file.")
        if n < 60:
            note.append("There is very little text in it, so the story will be simple.")
        # pages the student can choose from: only when the numbers are real
        count = got["total"] if wrap else len(pages) if got["kind"] == "pptx" else None
        job.update(text=text, words=n, pages=count, choose=bool(wrap and not got["scans"] and len(got["pages"]) > 1), note=" ".join(note), state="ready", done=1)
    except Unreadable as e:
        job.update(state="failed", error=str(e))
    except Exception as e:
        print("reader:", type(e).__name__, str(e)[:200], flush=True)
        job.update(state="failed", error="This file could not be read. Try another copy, or paste the text instead.")


def main():
    import base64
    raw = sys.stdin.buffer
    out = lambda o: (sys.stdout.write(json.dumps(o) + "\n"), sys.stdout.flush())
    name = json.loads(raw.readline())
    try:
        got = read_file(name, raw.read(), lambda **k: out(k))
        got["pics"] = [base64.b64encode(p).decode() for p in got["pics"]]
        out(got)
    except Unreadable as e:
        out({"error": str(e)})


if __name__ == "__main__" and "--read" in sys.argv:
    main()
