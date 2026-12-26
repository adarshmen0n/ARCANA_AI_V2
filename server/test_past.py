"""History: dates must be proven, the order must be certain, and nobody unfit is made to speak."""
import random, sys
import past, story
from retrieval import Index
sys.stdout.reconfigure(encoding="utf-8")
bad = 0
def ok(c, what):
    global bad
    bad += not c
    if not c: print("  FAIL", what)
N = "It began at Meerut on 10 May 1857. On 29 March 1857 Mangal Pandey attacked British officers at Barrackpore. He was hanged on 8 April 1857. Awadh was annexed in 1856. The Act of 1858 ended Company rule. The city was built around 2500 BCE near the river."
ix = Index(N)
E = lambda n, y, m=0, d=0, p="": {"name": n, "year": y, "month": m, "day": d, "proof": p}
ok(past.dated(E("Mangal Pandey attacks officers", 1857, 3, 29, "On 29 March 1857 Mangal Pandey attacked British officers"), ix, N, False), "a proven date")
ok(not past.dated(E("Mangal Pandey attacks officers", 1857, 4, 29, "On 29 March 1857 Mangal Pandey attacked British officers"), ix, N, False), "wrong month")
ok(not past.dated(E("Mangal Pandey attacks officers", 1859, 3, 29, "On 29 March 1857 Mangal Pandey attacked British officers"), ix, N, False), "wrong year")
ok(not past.dated(E("Battle of Plassey", 1757, 0, 0, "The Battle of Plassey was fought in 1757 by Robert Clive"), ix, N, False), "not in the notes")
ok(past.dated(E("The city is built", -2500, 0, 0, "The city was built around 2500 BCE near the river"), ix, N, False), "BCE")
ok(not past.dated(E("The city is built", 2500, 0, 0, "The city was built around 2500 BCE near the river"), ix, N, False), "BCE must be negative")
ev = [E("b meerut rises", 1857, 5, 10), E("a pandey attacks", 1857, 3, 29), E("c something that year", 1857), E("d awadh taken", 1856), E("e company ends", 1858), E("f city built", -2500)]
ok([e["name"][0] for e in past.in_order(ev, 9)][:2] == ["f", "d"], "oldest first")
l = past.in_order([e for e in ev if e["name"][0] != "c"], 9)
ok([e["name"][0] for e in l] == list("fdabe"), "months sort inside a year")
ok(sum(e["year"] == 1857 for e in past.in_order(ev, 9)) == 1, "a date without month is never sorted against one with")
real = {"events": l[:4], "links": [{"cause": f"Cause {k}", "result": f"R{k}", "wrong": ["x", "y"], "why": "w"} for k in range(3)], "people": [{"name": "Rani Lakshmibai", "gender": "woman", "who": "queen", "line": "I led in Jhansi.", "proof": "Rani Lakshmibai led in Jhansi"}]}
for n, sl in story.SLOTS.items():
    k = past.kinds(sl.split(), real)
    ok(k.count("timeline") == 1 and k.count("links") == 1 and k[0] == sl.split()[0] and k[-1] == "repair" and len(k) == n, f"missions {n}: {k}")
p = past.puzzle("timeline", real, random.Random(1))
ok([x["when"] for x in p["items"]] == ["2500 BCE", "1856", "29 March 1857", "10 May 1857"] and p["kind"] == "order", "timeline")
p = past.puzzle("links", real, random.Random(1))
ok(all(sum(o["right"] for o in q["options"]) == 1 for q in p["quiz"]), "one right gate")
ok(all(past.SILENT.search(x) for x in ("Adolf Hitler", "Prophet Muhammad", "Gautama Buddha", "Guru Nanak")) and not past.SILENT.search("Rani Lakshmibai"), "who never speaks")
ok(past.is_past("freedom-struggle") and not past.is_past("algebra") and not past.is_past(""), "which themes are history")
P = lambda say, ask="": {"say": say, "ask": ask}
ok(story.vague(P("He was hanged on 8 April 1857.")) and story.vague(P("Mangal Pandey was hanged.", "When was he hanged?")), "vague facts")
ok(not story.vague(P("Mangal Pandey was hanged on 8 April 1857.", "When was Mangal Pandey hanged?")), "clear facts")
ok(story.whole("He was hanged on 8 April 1857.", N).startswith("On 29 March 1857 Mangal Pandey"), "told with the sentence before")
ok(story.unfair({"unfair": "None."}) == "" and story.unfair({"unfair": "The goal helps the Company keep power."}), "unfair")
print("FAILED:" if bad else "All passed", bad or "")
sys.exit(bool(bad))
