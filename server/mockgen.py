"""Builder used when no AI is available (or the AI is too busy): a plan + chapters made straight from the student's text.
Promise: every sentence of the upload is taught, once, in order. Questions come from the whole chapter, start to end, and mix
definitions, reasons, spot-the-true-statement, numbers and fill-in-the-blank, with wrong answers taken from the same document."""
import random
import re
from collections import Counter

STOP = set("""about above after again against all also although always among and another any are around because been before being between both but can could did does doing down during each either else even every first for from further had has have having her here him his how however into its itself just like made make many may more most much must never new not now off often only other our out over own same she should since some such than that the their them then there these they this those through thus too under until upon very was were what when where whether which while who whom why will with within without would you your called known using used use uses usually several different important example examples""".split())
# words that are never a key idea on their own
WEAK = set("""takes place green light energy produce produces produced contain contains stage stages called large small occur occurs happens happen carry carries store stored stores extra later level levels means mainly making needs number numbers amount amounts parts process processes makes given gives going group groups people person thing things times years first second third often found based begin begins start starts ended final work works working works shows shown high higher lower limits limited result results reaction reactions molecule molecules series structure structures surface change changes different increase increases decrease decreases cause causes caused affect affects depends depend within every point points state states order areas large major minor general common special certain various overall present presence absence place places enough water inside outside across toward towards around along leave leaves split splitting releases release released absorb absorbs absorbed reflects convert converts converted combine combined including provides provide allows allow become becomes remain remains form forms formed type types kind kinds plays role essential describe describes studied recorded keeps slowly separate""".split())
BOSS = ["Warlord Kragg", "Siege Titan", "Iron Marshal", "Dread Captain", "Steel Baron", "Night Regent", "Ash Tyrant", "Storm Reaver"]
MOODS = ["science", "nature", "conflict", "history", "abstract"]
NAMES = ["Mentor Aria", "Archivist Venn", "Sage Orin", "Captain Lyra", "Scholar Ives", "Warden Tamsin", "Tutor Bram", "Keeper Noor"]
UNITS_PER_CHAPTER, MAX_CHAPTERS, LINE = 16, 40, 300


# ------------------------------------------------------------------ text -> units (nothing is thrown away)
def _blocks(text):
    """Paragraphs. PDF text breaks lines in the middle of sentences, so wrapped lines are joined again; headings and bullets stay apart."""
    out, cur = [], ""
    bullet = re.compile(r"^\s*(?:[-*•▪◦‣]|\(?\d{1,2}[.)]|[a-z][.)])\s+")
    for raw in text.split("\n"):
        line = raw.strip()
        head = line.startswith("#")
        line = line.lstrip("# ").strip()
        if not line or (head and len(line) < 80):               # a heading stands alone; it becomes the label of what follows
            if cur:
                out.append(cur)
            cur = ""
            if line and len(line.split()) > 1 and not re.match(r"(?i)(slide|page|chapter|unit|section) \d+$", line):
                out.append(line.rstrip(":") + HEAD)
            continue
        item = bool(bullet.match(line))
        line = bullet.sub("", line)
        wraps = cur and not item and (not re.search(r"[.!?:]$", cur) or line[:1].islower())
        if wraps and (line[:1].islower() or len(cur) > 45):
            cur = cur[:-1] + line if re.search(r"[a-z]-$", cur) and line[:1].islower() else cur + " " + line
        elif cur and not item and re.search(r"[.!?]$", cur):
            cur += " " + line
        else:
            if cur:
                out.append(cur)
            cur = line
    if cur:
        out.append(cur)
    return out


def _cut(s, n=LINE):
    """Cut a very long sentence into readable pieces without losing a word."""
    out = []
    while len(s) > n:
        k = max(s.rfind("; ", 60, n), s.rfind(", ", 60, n))
        k = k + 1 if k > n * 0.4 else s.rfind(" ", 1, n)
        k = k if k > 0 else n
        out.append(s[:k].strip())
        s = s[k:].strip()
    return out + ([s] if s else [])


HEAD = "\x01"                                             # marks a heading, so it can be shown as a label but kept out of the questions


def _sentences(text):
    return [u.replace(HEAD, ":") for u in _units(text)]


def _units(text):
    out, carry = [], ""
    for block in _blocks(text):
        if block.endswith(HEAD):
            carry = block
            continue
        for s in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(])", block):
            s = (carry + " " + s.strip()).strip()
            carry = ""
            if len(s) < 30:                                    # a label or tiny fragment belongs to what follows it
                carry = s if re.search(r"[.!?:]$", s) or HEAD in s else s + ":"
                continue
            out += _cut(s)
    if carry:
        carry = carry.rstrip(HEAD)
        if out and len(out[-1]) + len(carry) < LINE:
            out[-1] += " " + carry
        else:
            out.append(carry)
    return out


# ------------------------------------------------------------------ key terms and definitions
DEF = re.compile(r"^(?:The |A |An )?([A-Za-z][\w\-']*(?: [\w\-']+){0,3}?) (is|are|means|refers to|is defined as|is called|are called|describes) (.{18,})$")
PRON = {"it", "this", "that", "these", "those", "they", "there", "he", "she", "we", "you", "here", "which", "what", "one", "some", "most", "many", "all"}


def _definition(s):
    m = DEF.match(s.strip())
    if not m:
        return None
    term, body = m.group(1).strip(), m.group(3).strip().rstrip(".")
    w = term.lower().split()
    if w[0] in PRON or w[-1] in STOP or len(term) < 4 or all(x in STOP for x in w):
        return None
    return term, m.group(2), body


def _terms(sentences):
    caps, words, defs = Counter(), Counter(), Counter()
    for s in sentences:
        d = _definition(s)
        if d and len(d[0].split()) <= 3:
            defs[d[0].lower()] += 1
        for i, t in enumerate(re.findall(r"[A-Za-z][A-Za-z\-']+", s)):
            lo = t.lower()
            if lo in STOP or len(t) < 5:
                continue
            words[lo] += 1
            if i and t[0].isupper():
                caps[lo] += 1
    score = {w: c + (2 if caps[w] else 0) + min(len(w), 12) / 12 for w, c in words.items() if w not in WEAK and not re.search(r"(ly|ing)$", w) and (len(w) > 5 or caps[w] or c > 2)}
    for w in [w for w in score if w.endswith("s") and w[:-1] in score]:      # one of singular / plural
        score[w[:-1]] += score.pop(w) / 2
    for w, c in defs.items():
        score[w] = score.get(w, 0) + 3 + c
    return [w for w, _ in sorted(score.items(), key=lambda kv: (-kv[1], kv[0]))]


def _shown(term, sentences):
    """The term as the notes write it (ATP, Calvin cycle), not in lower case."""
    seen = Counter(m.group(0) for s in sentences for m in re.finditer(r"(?<=[a-z,] )" + re.escape(term) + r"\b", s, re.I))
    return seen.most_common(1)[0][0] if seen else term


def _short(s, n=200):
    if len(s) <= n:
        return s
    cut = max(s.rfind(",", 0, n), s.rfind(";", 0, n))
    return (s[:cut] if cut > n * 0.5 else s[:n].rsplit(" ", 1)[0]) + "..."


def _has(sentence, term):
    return re.search(r"\b" + re.escape(term) + r"\b", sentence, re.I)


def _even(items, n):
    """n items spread evenly from the first to the last."""
    if n >= len(items):
        return list(items)
    if n <= 1:
        return [items[len(items) // 2]] if n else []
    return [items[round(k * (len(items) - 1) / (n - 1))] for k in range(n)]


# ------------------------------------------------------------------ questions
def _pack(prompt, right, wrong, why, rnd, diff, skill):
    seen, opts = {right.lower()}, [right]
    for w in wrong:
        if w and w.lower() not in seen:
            seen.add(w.lower())
            opts.append(w)
        if len(opts) == 4:
            break
    if len(opts) < 4:
        return None
    rnd.shuffle(opts)
    return {"prompt": prompt, "options": opts, "correct_index": opts.index(right), "explanation": _short(why, 280), "evidence": _short(why, 230).rstrip("."), "concept_id": "", "difficulty": diff, "skill": skill}


def _swap(s, old, new):
    m = _has(s, old)
    return s[:m.start()] + (new[:1].upper() + new[1:] if s[m.start()].isupper() else new) + s[m.end():]


def _questions(s, term, pool, defs, rnd):
    """Every kind of question this sentence supports, best kind first."""
    out, others = [], [t for t in pool if not _has(s, t) and t.lower() not in term.lower() and term.lower() not in t.lower()]
    near = sorted(others[:40], key=lambda t: (abs(len(t.split()) - len(term.split())), abs(len(t) - len(term))))[:12]
    d = _definition(s)
    if d:
        rest = [x for x in defs if x[0].lower() != d[0].lower()]
        rnd.shuffle(rest)
        same = [x for x in rest if x[1] == d[1]] + [x for x in rest if x[1] != d[1]]
        q = _pack(f"Which of these describes \"{d[0]}\"?", _short(d[2], 125), [_short(x[2], 125) for x in same], s, rnd, 2, "understand")
        if q:
            out.append(q)
        q = _pack(f"Which term fits this description: \"{_short(d[2], 170)}\"?", d[0], [x[0] for x in rest] + [t.capitalize() for t in near], s, rnd, 1, "recall")
        if q and not _has(d[2], d[0]):
            out.append(q)
    m = re.match(r"^(.{20,150}?),? (because|so that|in order to) (.{12,120}?)\.?$", s)
    if m and not re.match(r"(?i)(this|it|they|these)\b", m.group(1)):
        alt = [x[2] for x in defs if not _has(x[2], term)]
        swaps = [_swap(m.group(3), term, t) for t in near if _has(m.group(3), term)]
        q = _pack(f"Your notes say: \"{m.group(1)}\". What is the reason?", f"{m.group(2).capitalize()} {m.group(3)}", [f"{m.group(2).capitalize()} {_short(x, 110)}" for x in swaps + alt], s, rnd, 3, "analyze")
        if q:
            out.append(q)
    n = re.search(r"(?<![\w.])(\d{1,4}(?:\.\d+)?)(?![\w.]*\d)(?!-)", s)
    if n and len(s) < 230:
        v = float(n.group(1))
        step = 1 if v < 12 else 5 if v < 100 else 10
        fmt = lambda x: str(int(x)) if x == int(x) and "." not in n.group(1) else f"{x:.{len(n.group(1).split('.')[-1])}f}"
        wrong = [fmt(x) for x in (v + step, v - step, v + 2 * step, v - 2 * step, v + 3 * step) if x > 0]
        q = _pack("Which number completes this fact? " + s[:n.start()] + "_____" + s[n.end():], n.group(1), wrong, s, rnd, 2, "recall")
        if q:
            out.append(q)
    if len(s) <= 130 and len(near) >= 3 and _has(s, term) and s.split()[0].lower() not in PRON:
        q = _pack(f"Which statement about {term} matches your notes?", s, [_swap(s, term, t) for t in rnd.sample(near, min(6, len(near)))], s, rnd, 2, "understand")
        if q:
            q["prompt"] = "Only one of these statements matches your notes. Which one?"
            out.append(q)
    hit = _has(s, term)
    if hit and len(near) >= 3:
        shown = s[hit.start():hit.end()]
        blank = s[:hit.start()] + "_____" + s[hit.end():]
        q = _pack("Complete the statement: " + _short(blank, 250), shown, [t.capitalize() if shown[0].isupper() else t for t in rnd.sample(near, len(near))], s, rnd, 1, "recall")
        if q and "_____" in q["prompt"]:
            out.append(q)
    return out


def _question_pool(g, concepts, pool, defs, rnd, want):
    """Questions spread over the whole chapter. Pass 1 takes one from each sentence, later passes add a second kind."""
    per, used = [], Counter()
    for k, s in enumerate(g):
        mine = [c for c in concepts if _has(s, c["name"])]
        term = max(mine, key=lambda c: len(c["name"]))["name"] if mine else next((t for t in pool if _has(s, t)), "")
        if not term:
            continue
        cid = mine[0]["id"] if mine else concepts[min(len(concepts) - 1, k * len(concepts) // max(1, len(g)))]["id"]
        qs = _questions(s, term, pool, defs, rnd)
        for q in qs:
            q["concept_id"] = cid
        if qs:
            per.append(qs)
    picked = []
    while len(picked) < want and any(per):
        row = _even([p for p in per if p], want - len(picked))
        for p in row:
            p.sort(key=lambda q: used[q["skill"] + q["prompt"][:12]])         # keep the kinds of question varied
            q = p.pop(0)
            used[q["skill"] + q["prompt"][:12]] += 1
            picked.append(q)
    return picked


# ------------------------------------------------------------------ the whole game
def _lines(units):
    """Mentor lines: short neighbouring sentences share a line."""
    out = []
    for u in units:
        if out and len(out[-1]) + len(u) < 190:
            out[-1] += " " + u
        else:
            out.append(u)
    return out


def _chapter(raw, ci, concepts, pool, defs, rnd):
    said, g = [u.replace(HEAD, ":") for u in raw], [u.split(HEAD)[-1].strip() for u in raw]
    names = [NAMES[(ci * 3 + k) % len(NAMES)] for k in range(len(NAMES))]
    ids = [c["id"] for c in concepts]
    lines = _lines(said)
    n = max(3, -(-len(lines) // 7))                             # as many mentors as the material needs, 7 lines each at most
    n = min(n, len(lines))
    chunks = [lines[k * len(lines) // n:(k + 1) * len(lines) // n] for k in range(n)]

    def mentor(k, role, ls, note):
        near = [c["id"] for c in concepts if any(_has(l, c["name"]) for l in ls)] or ids[:2]
        key = max(ls, key=lambda l: (bool(_definition(l)), sum(bool(_has(l, c["name"])) for c in concepts)))
        return {"npc_name": names[k % len(names)], "role": role, "concept_ids": near, "key_idea": _short(key, 190),
                "lines": [{"text": l, "highlight": [c["name"] for c in concepts if _has(l, c["name"])][:3]} for l in ls], "teacher_note": note}
    notes = ["Say each key term out loud and explain it in your own words.", "Ask yourself why each step happens, not only what happens.", "Link this to something you have seen in real life."]
    teach = [mentor(k, ["intro", "core", "deep"][k] if k < 3 else "more", c, notes[k % 3]) for k, c in enumerate(chunks)]
    recap = [_short(x, 240) for x in dict.fromkeys(c["summary"] for c in concepts)] + [_short(x, 240) for x in _even([s for s in g if s not in {c["summary"] for c in concepts}], 2)] or [_short(x, 260) for x in _even(g, 4)]
    last = mentor(len(chunks), "recap", recap[:7], "Try to say these points without looking.")
    while len(teach) < 3:
        teach.append(None)
    npcs = [t for t in teach[:3]] + [last] + teach[3:]           # the engine plays 0,1,2, then the extra lessons, then the recap at place 3
    npcs = [x or {"npc_name": "", "role": "more", "concept_ids": ids[:1], "key_idea": "", "lines": [], "teacher_note": ""} for x in npcs]
    tablets, half = [], max(1, (len(g) + 1) // 2)
    for part in (g[:half], g[half:] or g[:half]):
        cs = [c for c in concepts if any(_has(s, c["name"]) for s in part)] or concepts[:1]
        ranked = sorted(range(len(part)), key=lambda k: -(3 * bool(_definition(part[k])) + sum(bool(_has(part[k], c["name"])) for c in concepts)))
        pts = [part[k] for k in sorted(ranked[:4])]
        ex = next((s for s in part if re.search(r"\b(for example|such as|for instance|e\.g\.)", s, re.I) and s not in pts), "")
        tablets.append({"title": "Key points: " + ", ".join(c["name"] for c in cs[:2]), "concept_ids": [c["id"] for c in cs], "points": [_short(p, 236) for p in pts], "example": _short(ex, 340), "mistake": "",
                        "terms": [{"term": c["name"], "meaning": _short(c["summary"], 115)} for c in cs[:4]]})
    qs = _question_pool(g, concepts, pool, defs, rnd, 18)
    need = {"obstacles": 2, "match": 3, "arcade": 6, "test": 4, "spare": 3}
    if len(qs) < 18:
        f = len(qs) / 18
        need = {k: max(1, int(v * f)) for k, v in need.items()}
        need["test"] = max(min(3, len(qs)), need["test"])
    rnd.shuffle(qs)
    take = lambda m: [qs.pop() for _ in range(min(m, len(qs)))]
    test = take(need["test"])
    obstacles = [{"question": q, "hint": "Think about what the mentor said about this idea."} for q in take(need["obstacles"])]
    match, arcade = take(need["match"]), take(need["arcade"])
    spare = take(6)
    steps = [s for s in g if re.match(r"(?i)(first|second|third|fourth|next|then|after|finally|lastly|step \d|the (first|second|third|final|last))\b", s)]
    dd = [x for x in (_definition(s) for s in g) if x]
    pairs, seen = [], set()
    for t, _, body in dd:
        if t.lower() not in seen:
            seen.add(t.lower())
            pairs.append({"term": t[:1].upper() + t[1:], "definition": _short(body, 86)})
    if len(steps) >= 3:
        mission = {"kind": "order", "instruction": "Put these steps in the right order.", "items": [_short(s, 115) for s in steps[:5]], "pairs": []}
    elif len(pairs) >= 3:
        mission = {"kind": "match_pairs", "instruction": "Connect each term to what it means.", "items": [], "pairs": _even(pairs, 4)}
    else:
        mission = {"kind": "order", "instruction": "Put these ideas in the order your notes explain them.", "items": [_short(s, 115) for s in _even(g, 4)], "pairs": []}
    return {"npcs": npcs, "tablets": tablets, "obstacles": obstacles, "match": match, "mission": mission, "arcade": arcade, "test": test, "spare": spare, "_coverage": 1.0}


def build(text, filename="notes", single=False):
    """single=True puts the whole text in ONE chapter (used to fill one chapter of an AI game)."""
    rnd = random.Random(len(text))
    units = _units(text)
    sents = [u.split(HEAD)[-1].strip() for u in units]
    if len(sents) < (2 if single else 6):
        raise ValueError("Not enough material: add more text (at least about 10 full sentences).")
    heads = [l.lstrip("# ").strip() for l in text.split("\n") if l.startswith("#") and 3 < len(l) < 80]
    title = heads[0] if heads else re.sub(r"[_\-]+", " ", filename.rsplit(".", 1)[0]).strip().title() or "Study Material"
    k = 1 if single else max(1, min(MAX_CHAPTERS, round(len(sents) / UNITS_PER_CHAPTER)))
    raws = [g for g in (units[i * len(units) // k:(i + 1) * len(units) // k] for i in range(k)) if g]
    groups = [[u.split(HEAD)[-1].strip() for u in g] for g in raws]
    pool = [_shown(t, sents) for t in _terms(sents)[:120]]
    defs = [d for d in (_definition(s) for s in sents) if d]
    plan_chapters, gens, concepts, seen, cid = [], [], [], set(), 0
    for ci, g in enumerate(groups):
        mine, half = [], max(1, len(g) // 2)
        firsts, seconds = _terms(g[:half]), _terms(g[half:])
        for t in [x for pair in zip(firsts[:8], (seconds + firsts)[:8]) for x in pair]:      # key ideas from both halves of the chapter
            if len(mine) == 4:
                break
            if t in seen or any(t in m["name"].lower() or m["name"].lower() in t for m in mine):
                continue
            src = next((s for s in g if (_definition(s) or ("",))[0].lower() == t), None) or next((s for s in g if _has(s, t)), g[0])
            cid += 1
            seen.add(t)
            mine.append({"id": f"c{cid}", "name": t[:1].upper() + t[1:], "summary": _short(src, 220), "importance": 3, "complexity": 2, "needs_research": False, "research_query": ""})
        if not mine:
            cid += 1
            mine = [{"id": f"c{cid}", "name": f"Part {ci + 1}", "summary": _short(g[0], 220), "importance": 3, "complexity": 2, "needs_research": False, "research_query": ""}]
        concepts += mine
        plan_chapters.append({"title": f"Part {ci + 1}: {mine[0]['name']}", "goal": "Understand " + ", ".join(c["name"] for c in mine[:3]), "concept_ids": [c["id"] for c in mine],
                              "mood": MOODS[ci % 5], "fight": "martial", "boss_name": BOSS[ci % len(BOSS)], "npc_names": NAMES[:4]})
        gens.append(_chapter(raws[ci], ci, mine, pool, defs, rnd))
    plan = {"title": title, "subject": "", "level": "general", "summary": _short(sents[0], 240), "concepts": concepts, "chapters": plan_chapters, "final_boss_name": "The Sorcerer"}
    return plan, gens
