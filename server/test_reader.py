"""File reading for the open world. Builds real PDF, Word, PowerPoint and picture files in memory. --ai also reads a scanned page and a photo."""
import io
import json
import os
import sys
import time
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import api  # noqa: E402
import reader  # noqa: E402

bad = []


def ok(c, msg):
    print(("  ok   " if c else "  FAIL ") + str(msg)[:300], flush=True)
    if not c:
        bad.append(msg)


W, MC, MM = "http://schemas.openxmlformats.org/wordprocessingml/2006/main", "http://schemas.openxmlformats.org/markup-compatibility/2006", "http://schemas.openxmlformats.org/officeDocument/2006/math"
LEAF = "Photosynthesis is the process by which green plants make their own food. It takes place in the chloroplasts of leaf cells. Chlorophyll absorbs light energy from the sun, and the plant uses it to join carbon dioxide and water into glucose. "


def zipped(files):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        for k, v in files.items():
            z.writestr(k, v)
    return b.getvalue()


def p(*runs, style=None, num=False):
    pr = (f'<w:pStyle w:val="{style}"/>' if style else "") + ("<w:numPr/>" if num else "")
    return f"<w:p><w:pPr>{pr}</w:pPr>" + "".join(r if r.startswith("<") else f"<w:r><w:t>{r}</w:t></w:r>" for r in runs) + "</w:p>"


def word(body, extra=None):
    return zipped({"word/document.xml": f'<w:document xmlns:w="{W}" xmlns:mc="{MC}" xmlns:m="{MM}"><w:body>{body}</w:body></w:document>', **(extra or {})})


def pdf(pages, lock=None, picture=None):
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.utils import ImageReader
    from reportlab.pdfgen import canvas
    b = io.BytesIO()
    kw = {}
    if lock:
        from reportlab.lib.pdfencrypt import StandardEncryption
        kw["encrypt"] = StandardEncryption(lock[0], ownerPassword="owner", canPrint=1)
    c = canvas.Canvas(b, pagesize=A4, **kw)
    for lines in pages:
        if lines == "picture":
            c.drawImage(ImageReader(io.BytesIO(picture)), 0, 0, *A4)
        else:
            for i, x in enumerate(lines):
                c.drawString(60, 790 - 17 * i, x)
        c.showPage()
    c.save()
    return b.getvalue()


def photo(text):
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new("RGB", (1240, 1754), "#f4f1e6")
    d = ImageDraw.Draw(im)
    try:
        f = ImageFont.truetype("arial.ttf", 38)
    except OSError:
        f = ImageFont.load_default(38)
    for i, x in enumerate(wrap(text, 55)):
        d.text((90, 110 + 62 * i), x, fill="#1d2440", font=f)
    b = io.BytesIO()
    im.save(b, "JPEG", quality=80)
    return b.getvalue()


def wrap(s, n=80):
    import textwrap
    return textwrap.wrap(s, n)


def read(name, data, ai=False):
    try:
        j = reader.start(name, data, ai=ai)
    except reader.Unreadable as e:
        return {"state": "failed", "error": str(e)}
    t = time.time()
    while reader.get(j["id"])["state"] == "reading" and time.time() - t < 200:
        time.sleep(0.05)
    return reader.get(j["id"])


# ---- Word
box = f'<w:r><mc:AlternateContent><mc:Choice><w:txbxContent>{p("Stomata are tiny pores.")}</w:txbxContent></mc:Choice><mc:Fallback><w:txbxContent>{p("Stomata are tiny pores.")}</w:txbxContent></mc:Fallback></mc:AlternateContent></w:r>'
row = lambda *c: "<w:tr>" + "".join(f"<w:tc>{p(x)}</w:tc>" for x in c) + "</w:tr>"
j = read("notes.docx", word(p("Plant food", style="Heading1") + p(LEAF) + p("Light", "<w:r><w:tab/></w:r>", "stage") + p("Two", "<w:r><w:br/></w:r>", "lines") + p("needs water", num=True) + p("Pores", box) + f'<w:tbl>{row("Part", "Job")}{row("Leaf", "makes food")}</w:tbl>' + p("E = ", "<m:oMath><m:r><m:t>mc</m:t></m:r></m:oMath>") + p('<w:del><w:r><w:delText>old words</w:delText></w:r></w:del>', "kept")))
t = j.get("text", "")
ok(j["state"] == "ready" and "Plant food\n" in t and "#" not in t, "Word: headings are read")
ok("Light stage" in t and "Two\nlines" in t, "Word: tabs and line breaks do not glue words together")
ok(t.count("Stomata are tiny pores.") == 1, "Word: a text box is read once")
ok("Leaf: makes food" in t and "E = mc" in t and "old words" not in t and "•" not in t, "Word: tables, equations, lists and deleted words")
ok(j["choose"] is False and j["words"] > 40, "Word: no page choice")
ok("glucose" in read("wrong-name.pdf", word(p(LEAF)))["text"], "a Word file with the wrong name is still read")

# ---- PowerPoint and text
A = "http://schemas.openxmlformats.org/drawingml/2006/main"
j = read("a.pptx", zipped({f"ppt/slides/slide{n}.xml": f'<p:sld xmlns:p="x" xmlns:a="{A}"><a:p><a:r><a:t>{t}</a:t></a:r></a:p><a:p><a:r><a:t>Plants make sugar from light {n}</a:t></a:r></a:p></p:sld>' for n, t in enumerate(["Intro", "Details"], 1)}))
ok(j["state"] == "ready" and j["pages"] == 2 and "Intro\nPlants" in j["text"] and "Slide 1" not in j["text"], "PowerPoint slides")
ok("naïve café" in read("a.txt", "Le naïve café est ouvert.".encode("utf-16"))["text"] and "naïve café" in read("a.txt", "Le naïve café est ouvert.".encode("cp1252"))["text"], "text files from old and new Notepad")
ok("தாவரங்கள்" in read("t.txt", "தாவரங்கள் தங்கள் உணவை தாங்களே தயாரிக்கின்றன. இது ஒளிச்சேர்க்கை.".encode())["text"], "Tamil text")

# ---- files that cannot be read say why
for name, data, want in [("a.doc", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"0" * 900, "old Office"), ("a.docx", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"0" * 900, "password"), ("a.docx", b"hello", "damaged"), ("a.docx", b"PK\x03\x04broken", "damaged"),
                         ("a.docx", zipped({"word/document.xml": "<w:broken"}), "damaged"), ("a.xlsx", zipped({"xl/workbook.xml": "x"}), "can't read this kind"), ("a.exe", b"MZ\x00\x01" * 90, "can't read this kind"), ("a.txt", b"\x00\x01\x02\x03" * 90, "can't read this kind"),
                         ("a.pdf", b"%PDF-1.4 nothing here", "damaged"), ("a.pdf", b"", "empty"), ("a.txt", b"  .  ", "no words"), ("a.rtf", b"{\\rtf1 hi}", ".rtf")]:
    j = read(name, data)
    ok(j["state"] == "failed" and want in j["error"], f"{name}: {j.get('error', 'was read?')}")
bomb = '<!DOCTYPE x [<!ENTITY a "aaaaaaaaaa">' + "".join(f'<!ENTITY {chr(98 + i)} "{("&" + chr(97 + i) + ";") * 10}">' for i in range(9)) + "]><x>&j;</x>"
t0 = time.time()
j = read("bomb.docx", zipped({"word/document.xml": bomb}))
ok(j["state"] == "failed" and time.time() - t0 < 20, f"a file made to choke the server is stopped ({time.time() - t0:.1f} s)")

# ---- PDF
try:
    import reportlab, PIL  # noqa: F401,E401
except ImportError:
    print("  skip PDF tests: reportlab or Pillow is not installed")
else:
    facts = ["Roots", "Stems", "Leaves", "Seeds", "Flowers", "Fruits", "Buds", "Bark", "Pores"]
    body = [["Biology Unit 3", *wrap(f"{facts[i - 1]} have their own work. " + LEAF + f"{facts[i - 2]} show one more part of the leaf in detail and shows how the plant keeps its food for the coming night.", 78), "", f"Page {i} of 9"] for i in range(3, 9)]
    front = [["Biology Unit 3", "Green College", "Asha R 7140252", "Page 1 of 9"], ["Contents", *[f"Topic number {k} ........ {k * 3}" for k in range(1, 9)], "Page 2 of 9"]]
    refs = [["Biology Unit 3", "References", "[1] Some Author, A Long Title About Leaves, 2019.", "Page 9 of 9"]]
    file = pdf(front + body + refs)
    j = read("unit3.pdf", file)
    pages = j["text"].split("\f")
    "--show" in sys.argv and print(pages[:4], pages[-1])
    ok(j["pages"] == 9 and len(pages) == 9 and j["choose"], "PDF: page numbers stay true")
    ok(not pages[0] and not pages[1] and not pages[8] and "Some Author" not in j["text"] and "left out" in j["note"], "PDF: cover, contents and references are left out")
    ok("Biology Unit 3" not in j["text"] and "Page 4" not in j["text"], "PDF: running headers and page numbers are left out")
    ok("chloroplasts of leaf cells. Chlorophyll absorbs light energy from the sun, and the plant" in pages[3].replace("\n", " ") and max(len(x) for x in pages[3].split("\n")) > 100, "PDF: broken lines are joined into sentences")
    ok("Green" in read("short.pdf", pdf([["Green plants make their own food."]]))["text"], "PDF: one short page")
    ok("password" in read("l.pdf", pdf(body, lock=("secret",)))["error"], "PDF: locked with a password")
    ok(read("l.pdf", pdf(body, lock=("",)))["state"] == "ready", "PDF: only protected against printing, so it opens")
    keep = sys.modules.get("pypdfium2")
    pic = photo(LEAF)
    j = read("scan.pdf", pdf(["picture"], picture=pic))
    ok(j["state"] == "failed" and "only pictures" in j["error"], "PDF: a scan without AI says so")
    j = read("mixed.pdf", pdf(body + ["picture"], picture=pic))
    ok(j["state"] == "ready" and "pictures" in j["note"], "PDF: text is kept when one page is a picture")
    t0 = time.time()
    j = read("book.pdf", pdf([["Book of leaves", *wrap(f"Page {i} is about the plant. " + LEAF * 6, 80)] for i in range(500)]))
    ok(j["state"] == "ready" and j["pages"] == 500 and j["words"] > 90000, f"PDF: a 500-page book, {j.get('words')} words in {time.time() - t0:.1f} s")
    a, b, n = reader.pdf_backup(file, lambda **k: None)
    ok(n == 9 and "chloroplasts" in a[3], "PDF: the backup reader works too")
    if "--ai" in sys.argv:
        for name, data in (("photo.jpg", pic), ("scan.pdf", pdf(["picture"] * 2, picture=pic)), ("pasted.docx", word(p("My notes"), {"word/media/image1.jpeg": pic}))):
            t0 = time.time()
            j = read(name, data, ai=True)
            ok(j["state"] == "ready" and "chloroplasts" in j["text"], f"AI reads {name} in {time.time() - t0:.0f} s: {j.get('text', j.get('error'))[:120]!r}")

# ---- the web address
import base64  # noqa: E402
call = lambda m, path, body=None, ip="9.9.9.9": api.dispatch(api.Req(m, path, {}, body, {}, ip))
code, j = call("POST", "/api/read", {"name": "a.txt", "data": base64.b64encode(LEAF.encode()).decode()})
ok(code == 200 and "text" not in j, "upload starts")
for _ in range(200):
    code, j = call("GET", "/api/read/" + j["id"])
    if j["state"] != "reading":
        break
    time.sleep(0.05)
ok(j["state"] == "ready" and "glucose" in j["text"] and json.dumps(j), "text comes back")
ok(call("GET", "/api/read/" + "0" * 24)[0] == 404 and call("POST", "/api/read", {})[0] == 400 and call("POST", "/api/read", {"name": "a.exe", "data": "TVoA"})[0] == 400, "wrong requests are refused")
codes = [call("POST", "/api/read", {"name": "a.exe", "data": "TVoA"}, "8.8.8.8")[0] for _ in range(31)]
ok(codes[-1] == 429 and codes[0] == 400, "one visitor cannot flood the reader")
print("\nAll passed" if not bad else f"\n{len(bad)} FAILED")
sys.exit(bool(bad))
