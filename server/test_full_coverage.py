"""The whole upload reaches the game: every sentence, first page to last, in every way a game can be built. (A player reported that only the first half was used.)"""
import io, os, re, sys, tempfile
os.environ["ARCANA_DATA"] = tempfile.mkdtemp()
os.environ["ARCANA_WEB"] = "0"
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ingest, llm, mockgen, pipeline  # noqa: E402

TOP = ["glacier", "volcano", "estuary", "monsoon", "tundra", "savanna", "lagoon", "canyon", "plateau", "aquifer", "archipelago", "peninsula"]


def ok(c, m):
    print(("ok - " if c else "FAIL ") + m)
    assert c, m


def fact(i):                                                   # every sentence carries its own marker, so a lost or repeated one is seen
    t, u, n = TOP[i % 12], TOP[(i * 5 + 3) % 12], f"zq{i:04d}"
    return [f"A {t} is a landform studied by survey team {n} during the northern field season.", f"The {t} changes slowly because water and wind move sediment past marker {n}.",
            f"Survey {n} recorded {i + 12} separate layers inside the {t} near the coast.", f"Unlike the {u}, the {t} keeps its shape for centuries, as station {n} has shown."][i % 4]


def wrapped(n, width=70):                                      # like PDF text: lines broken in the middle of sentences
    out = []
    for k in range(0, n, 5):
        line = ""
        for w in " ".join(fact(i) for i in range(k, min(n, k + 5))).split():
            if len(line) + len(w) > width:
                out.append(line)
                line = ""
            line = (line + " " + w).strip()
        out += [line, ""]
        if k % 20 == 0:
            out += [f"# Field report heading {k}"] + ([""] if k % 40 else [])          # headings, with and without a blank line after them
    return "\n".join(out)


def taught(chapters):
    return " ".join(l["text"] for c in chapters for s in c["scenes"] if s["type"] == "npc" and s["role"] != "recap" for l in s["dialogue"])


def asked(chapters):
    return " ".join(q["explanation"] for c in chapters for s in c["scenes"] for q in ([s["question"]] if "question" in s else s.get("questions", [])))


def check(chapters, n, label):
    got = re.findall(r"zq\d{4}", taught(chapters))
    missing = sorted({f"zq{i:04d}" for i in range(n)} - set(got))
    ok(not missing, f"{label}: all {n} facts are taught" + (f" (missing {len(missing)}, e.g. {missing[:4]})" if missing else ""))
    ok(len(got) <= n * 1.1, f"{label}: no part is taught twice ({len(got)} mentions of {n} facts)")
    ok([g for g in dict.fromkeys(got)] == sorted(set(got)), f"{label}: taught in the order of the notes")
    q = [int(x[2:]) for x in re.findall(r"zq\d{4}", asked(chapters))]
    thirds = [sum(1 for x in q if n * k / 3 <= x < n * (k + 1) / 3) for k in range(3)]
    ok(min(thirds) >= 0.6 * len(q) / 3, f"{label}: questions come from the start, middle and end {thirds}")


for n in (12, 40, 90, 400, 1200):
    job = pipeline.Job("notes.txt", text=wrapped(n), opts={"offline": True, "fresh": True})
    pipeline._offline(job, job.text)
    job.publish()
    ok(not pipeline.check_script(job.script), f"offline {n}: the game is valid ({job.total} chapters)")
    check(job.script["chapters"], n, f"offline {n}")

# the AI is busy: quick chapters inside an AI plan
text = wrapped(300)
job = pipeline.Job("notes.txt", text=text, opts={"fresh": True})
job.parts = pipeline.split_parts(text)
N = len(job.parts)
job.total = N
job.plan = {"level": "school", "concepts": [{"id": f"c{i}", "name": TOP[i % 12], "summary": "x"} for i in range(N)],
            "chapters": [{"title": f"Ch {i}", "goal": "g", "concept_ids": [f"c{i}"], "npc_names": ["A", "B", "C", "D"]} for i in range(N)]}
job.script = {"title": "t", "chapters": []}
pipeline._fill_quick(job, text)
check(job.script["chapters"], 300, "AI busy")

# the AI only teaches the first half of each chapter: the rest must still arrive
seen = {}
def lazy(system, user, schema, doc=None, **kw):
    if "chapters" in schema["properties"]:
        seen["plan"] = doc
        return {"title": "T", "subject": "s", "level": "school", "summary": "s", "final_boss_name": "B", "concepts": job.plan["concepts"], "chapters": []} if False else job_plan()
    part = doc.split("<study_material>\n", 1)[1].rsplit("\n</study_material>", 1)[0]
    if part.startswith("(Previously"):
        part = part.split("\n\n", 1)[1]
    units = mockgen._sentences(part)
    if "Not yet taught" in user:
        return {"npcs": []}
    if "npcs" in schema["properties"]:
        half = units[:len(units) // 2]
        m = lambda ls, r: {"npc_name": "A", "role": r, "concept_ids": [], "key_idea": "k", "teacher_note": "", "lines": [{"text": x, "highlight": []} for x in ls]}
        return {"npcs": [m(half[k::3] if False else half[k * len(half) // 3:(k + 1) * len(half) // 3], r) for k, r in enumerate(["intro", "core", "deep"])] + [m(["Recap."], "recap")],
                "tablets": [], "mission": {"kind": "order", "instruction": "", "items": [], "pairs": []}}
    seen["focus"] = user
    g = mockgen.build(part, "x", single=True)[1][0]
    return {k: g[k] for k in ("obstacles", "match", "arcade", "test", "spare")}
def job_plan():
    n = len(pipeline.split_parts(text))
    return {"title": "T", "subject": "s", "level": "school", "summary": "s", "final_boss_name": "B",
            "concepts": [{"id": f"c{i}", "name": TOP[i % 12], "summary": "x", "importance": 3, "complexity": 2, "needs_research": False, "research_query": ""} for i in range(n)],
            "chapters": [{"title": f"Ch {i}", "goal": "g", "concept_ids": [f"c{i}"], "mood": "science", "fight": "magic", "boss_name": "B", "npc_names": ["A", "B", "C", "D"]} for i in range(n)]}
real = llm.call_json
llm.call_json = lazy
j = pipeline.Job("notes.txt", text=text, opts={"fresh": True})
j.mode = "ai"
pipeline._ai(j, text)
j.publish()
got = set(re.findall(r"zq\d{4}", taught(j.script["chapters"])))
ok(len(got) >= 0.97 * 300, f"AI that skips the second half of every chapter: gaps are filled ({len(got)} of 300 facts taught)")
ok("zq0299" in taught(j.script["chapters"]), "the very last sentence of the upload is taught")
llm.call_json = real

big = pipeline.split_parts(wrapped(4000))
view = pipeline.plan_view(big)
ok(len(view) == len(big) and sum(map(len, view)) < 60_000 and "zq3999" in view[-1], "the planner sees every part of a very long file, including its last lines")

try:
    from pypdf import PdfWriter
    w = PdfWriter(); [w.add_blank_page(200, 200) for _ in range(14)]
    b = io.BytesIO(); w.write(b)
    calls = []
    llm._route, keep = (lambda f, *a, **k: f(type("P", (), {"transcribe": lambda self, d, m, t: calls.append(d) or f"scan {len(calls)}"})())), llm._route
    llm.PROVIDERS.append(type("P", (), {"pdf": True, "vision": True, "dead": None})())
    ok(llm.transcribe(b.getvalue(), "application/pdf") == "scan 1\n\nscan 2\n\nscan 3", "a 14-page scan is read in three pieces, so its end is not cut off")
except ImportError:
    print("skip - pypdf not installed")
print("\nFULL COVERAGE OK")
