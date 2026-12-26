"""Story maker tests. Runs without AI by default; --ai writes real stories (uses a little free quota) and prints them."""
import pathlib
import tempfile
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import api  # noqa: E402
import llm  # noqa: E402
import course
import story  # noqa: E402

bad = []


def ok(c, msg):
    print(("  ok   " if c else "  FAIL ") + msg, flush=True)
    if not c:
        bad.append(msg)


NOTES = {
    "photosynthesis": ("wildlife", "Photosynthesis is the process by which green plants make their own food. It takes place in the chloroplasts of leaf cells, which contain the green pigment chlorophyll. Chlorophyll absorbs light energy from the sun. Plants take in carbon dioxide through tiny pores called stomata and absorb water through their roots. Using light energy, carbon dioxide and water are turned into glucose and oxygen. Oxygen is released into the air through the stomata. Some glucose is used at once for energy and the rest is stored as starch. The rate of photosynthesis depends on light intensity, carbon dioxide concentration and temperature. When forests are cut down, less carbon dioxide is removed from the air, which adds to global warming."),
    "quantum": ("city", "Quantum physics describes nature at the scale of atoms and particles. Energy comes in small packets called quanta. Light behaves both as a wave and as a stream of particles called photons; this is wave-particle duality. Superposition means a quantum system can be in several states at once until it is measured. Heisenberg's uncertainty principle says the position and momentum of a particle cannot both be known exactly at the same time. Entanglement links two particles so that measuring one tells you about the other, however far apart they are. In tunnelling, a particle can pass through a barrier it does not have enough energy to climb. Lasers work by stimulated emission. Transistors, MRI scanners and quantum computers all depend on quantum effects."),
    "french": ("city", "The French Revolution began in 1789. France was deeply in debt after costly wars, and bread prices had risen after poor harvests. Society was divided into three estates: the clergy, the nobility and everyone else. The Third Estate paid most of the taxes but had little power. In June 1789 the Third Estate declared itself the National Assembly and swore the Tennis Court Oath, promising not to separate until France had a constitution. On 14 July 1789 a crowd stormed the Bastille, a royal prison. In August the Assembly adopted the Declaration of the Rights of Man and of the Citizen. The monarchy was abolished in September 1792 and France became a republic. Louis XVI was executed in January 1793. The Reign of Terror followed under Robespierre until his fall in July 1794. Napoleon Bonaparte took power in 1799."),
    "dbms": ("city", "A database management system stores data in tables made of rows and columns. A primary key identifies each row uniquely and cannot be null. A foreign key refers to the primary key of another table and links the two. Normalisation organises tables to remove duplicate data. First normal form means every cell holds a single value. Second normal form removes partial dependency on part of a composite key. Third normal form removes transitive dependency. A transaction is a group of operations that must all succeed or all fail. The ACID properties are atomicity, consistency, isolation and durability. An index speeds up searching but slows down inserts, because the index must be updated too."),
}


FILM = {"film": {"calm": "The city is calm this morning.", "strike": "Red lights flash all over the square.", "threat": "Nobody leaves until we say so.", "fear": "People do not know what to do.", "plea": "Please help us before it is too late.", "object": "jar", "trace": "Somebody dropped this in a hurry.", "secret": "I saw them near the library.", "deadline": "The doors lock at sunset.", "call": "Now it is up to you."}}


def film_ok(v):
    """The camera can show every shot, and it lasts about two minutes."""
    f, names, errs = v["film"] or [], {c["name"] for c in v["cast"]}, []
    e = lambda c, t: c or errs.append(t)
    e(8 <= len(f) <= 13, f"{len(f)} shots")
    if f:
        e(f[0]["view"] == "land" and f[-1]["view"] == "hero", "must open on the land and end on the hero")
    for i, x in enumerate(f):
        e(x["view"] in story.VIEWS and x["place"] in story.PLACES[v["world"]] and x["mood"] in story.MOODS and x["thing"] in story.THINGS, f"shot {i + 1} cannot be shown")
        e(set(x["who"]) <= names and len(x["who"]) in {"talk": (1,), "walk": (1,), "people": (2, 3)}.get(x["view"], (0,)), f"shot {i + 1} people")
        e(3 <= len(x["text"].split()) and len(x["text"]) <= 193, f"shot {i + 1} words")
    e(any(x["view"] == "danger" for x in f), "no danger in the film")
    return errs


def whole(v):
    """Everything the game needs to play this story is there."""
    names, errs = {c["name"] for c in v["cast"]}, []
    rv = v["rivals"] or {"people": [], "crew": ""}
    if len({x["name"] for x in rv["people"]} - names) != 3 or rv["crew"] not in story.CREWS[v["world"]] or not rv["want"]:
        errs.append(f"rivals {rv}")
    for i in range(v["count"]):
        f = (v["missions"][i] or {}).get("fight")
        if bool(f) != (i in story.fights(v["count"])):
            errs.append(f"mission {i + 1}: a fight is missing or not wanted")
        if f and not (f["before"] and f["after"] and f["question"] and len(f["options"]) == 3 and sum(o["right"] for o in f["options"]) == 1 and all(o["reply"] and o["text"] for o in f["options"]) and all(x["who"] in ("leader", "you", "giver") for x in f["before"] + f["after"])):
            errs.append(f"mission {i + 1}: fight words")
    for i, m in enumerate(v["missions"]):
        e = lambda c, t: c or errs.append(f"mission {i + 1}: {t}")
        if not m:
            errs.append(f"mission {i + 1} missing")
            continue
        e(m["giver"] in names, "giver is not in the cast")
        e(m["place"] in story.PLACES[v["world"]], "unknown place")
        e(m["intro"] and m["outro"] and m["goal"] and m["lesson"] and m["question"], "empty text")
        quiz = m["kind"] in story.QUIZ
        e(quiz or 1 <= len(m["items"]) <= 6, "things to find")
        if quiz:
            e(len(m["quiz"]) == story.QUIZ[m["kind"]] and len({q["name"] for q in m["quiz"]}) == len(m["quiz"]) and all(len(q["options"]) == 3 and sum(o["right"] for o in q["options"]) == 1 and all(o["reply"] and o["text"] for o in q["options"]) for q in m["quiz"]), "quiz")
            continue
        if m["kind"] == "collect":
            e(len(m["items"]) == 6 and sum(x["fits"] for x in m["items"]) == 3 and all(x["why"] for x in m["items"]), "collect")
            continue
        if m["kind"] == "clues":
            e(len(m["options"]) == 3 and sum(o["right"] for o in m["options"]) == 1 and m["options"][m["answer"]]["right"], "options")
        elif m["kind"] != "order":
            e(0 <= m["answer"] < 3 and all(x["why"] for x in m["items"]), "answer")
    if len(v["points"]) != v["count"] or not all(v["points"]):
        errs.append("no facts for some mission")
    for p in (p for l in v["points"] for p in l or []):
        if not p["say"] or (p["ask"] and not (p["right"] and len(p["wrong"]) == 2 and len({p["right"], *p["wrong"]}) == 3)):
            errs.append(f"fact {p}")
    return errs


def call(method, path, body=None, ip="1.1.1.1"):
    return api.dispatch(api.Req(method, path, {}, body or {}, {}, ip))


def wait(sid, s=100):
    t = time.time()
    while time.time() - t < s:
        v = call("GET", "/api/story/" + sid)[1]
        if v["state"] == "ready":
            return v
        time.sleep(0.2)
    return v


def plain():
    real, real_ok = llm.call_json, llm.available
    print("without AI")
    llm.available = lambda: False
    folder = tempfile.mkdtemp()                                 # tests never touch the saved chapters
    story.FOLDER = course.FOLDER = pathlib.Path(folder)
    for name, (world, text) in NOTES.items():
        v = story.view(story.start(text, world))
        ok(v["state"] == "ready" and v["by"] == "words" and not whole(v), f"{name}: {v['count']} missions {whole(v)}")
        ok(all(x["text"].rstrip(".") in text or x["text"].endswith("...") for m in v["missions"] for x in m["items"]), f"{name}: every page is a real sentence of the notes")
        ok(all(o["text"] not in m["quote"].lower() for m in v["missions"] for o in m["options"] if not o["right"]), f"{name}: wrong words are not in the sentence")
    for t in ("x " * 3000, "புலிகள் காடுகளில் வாழ்கின்றன. அவை மான்களை வேட்டையாடுகின்றன. " * 4, "a\n" * 900):
        ok(not whole(story.view(story.start(t, "city"))), f"odd notes still make a story: {t[:18]!r}")
    for t in ("AI and ML", "tiger", "1 2 3 4 5", "supercalifragilistic" * 4000):
        v = story.view(story.start(t, "city"))
        ok(v["state"] == "busy" and not v["title"], f"a bare topic without AI says so instead of inventing a lesson: {t[:18]!r}")
    ok(story.bare("AI and ML") and story.bare("Newton's laws of motion for class 9") and not any(story.bare(t) for _, t in NOTES.values()), "a topic is told apart from notes")
    print("film")
    for name, (world, text) in NOTES.items():
        v = story.view(story.start(text, world))
        ok(not film_ok(v), f"{name}: the plain film can be shown {film_ok(v)}")
    x = {"view": "place", "place": "park", "who": ["Asha the ranger"], "thing": "jar", "mood": "trouble", "text": "Something here is not right."}
    f = story.shape_film([{**x, "view": q} for q in ("place", "talk", "land", "land", "people", "talk", "clue", "walk", "talk", "place", "hero", "hero")], ["Asha", "Tom"])
    ok(not film_ok({"film": f, "cast": [{"name": "Asha"}, {"name": "Tom"}], "world": "city"}), "a clumsy script is repaired")
    try:
        story.shape_film([{**x, "view": "talk", "who": ["Nobody"]}] * 12, ["Asha"])
        ok(False, "a stranger in the film is refused")
    except story.Bad:
        ok(True, "a stranger in the film is refused")
    print("crews")
    for name, want in (("photosynthesis", "loggers"), ("quantum", "scientists"), ("french", "relics"), ("dbms", "hackers")):
        ok(story.crew_for(*NOTES[name]) == want, f"{name}: {story.crew_for(*NOTES[name])}")
    ok(story.fights(4) == {1, 3} and all(0 not in story.fights(n) and n - 1 in story.fights(n) and len(story.SLOTS[n].split()) == n and not any(story.SLOTS[n].split()[i] == "chase" for i in story.fights(n) if n < 8) for n in range(4, 9)), "fights are spread over the story, never in the first mission, always in the last")
    rv = story.rivals({"crew": "pirates", "want": "", "people": [{"name": "Asha", "gender": "woman"}]}, "city", [{"name": "Asha"}], "a king")
    ok(rv["crew"] == "relics" and len(rv["people"]) == 3 and "Asha" not in [x["name"] for x in rv["people"]], "a clumsy crew is repaired")
    print("long notes")
    long = " ".join(f"Topic {i} explains the marker{i} process in detail for students." for i in range(3000))
    parts = story.split_notes(long)
    ok(len(parts) == 8 and "marker0 " in parts[0] and "marker2999 " in parts[-1] and sum(len(p.split()) for p in parts) == len(long.split()), "8 parts cover every word, from the first page to the last")
    for name, (_, text) in NOTES.items():
        cut = story.split_notes(text, True)
        ok(sum(len(p.split()) for p in cut) == len(text.split()) and all(sum(s in p for p in cut) == 1 for s in story.sentences(text)), f"{name}: every sentence belongs to exactly one mission")
        v = story.view(story.start(text, "city", ai=False))
        ok(sum(len(l) for l in v["points"]) >= 0.8 * len([s for s in story.sentences(text) if 5 <= len(s.split()) <= 34]), f"{name}: without AI the facts are the sentences of the notes")
    good = {"say": "Water moves up through tubes called xylem.", "ask": "Which tubes?", "right": "Xylem", "wrong": ["Phloem", "Roots"]}
    ok(len(story.shape_points([good, good, {**good, "say": "Another fact with the same wrong answers.", "wrong": ["xylem", "Roots"]}, {**good, "say": "Short"}, {**good, "say": "A question with nothing to choose from.", "wrong": []}])) == 1, "repeated facts and broken questions are dropped")
    print("the whole course")
    two = lambda p: len(story.split_notes(p))
    for name, t in (("short", NOTES["dbms"][1]), ("long", long), ("very long", long * 6), ("one line", "word " * 5000)):
        p = course.split(t)
        ok(" ".join(p).split() == t.split() and len(p) <= course.MOST and (name == "short" or len(p) > 1), f"{name}: {len(p)} chapters hold every word in order")
    ok(course.split("AI and ML") == ["AI and ML"] * 3, "a bare topic becomes three chapters")
    v = story.view(story.start(long, "city", part=2))
    w = story.view(story.start(long, "city", part=999))
    ok(v["course"]["part"] == 2 and v["state"] == "ready" and not whole(v) and v["id"] != story.view(story.start(long, "city"))["id"], "part 3 of long notes is its own chapter")
    ok(w["course"]["part"] == w["course"]["most"] - 1 and w["state"] == "busy", "there is a last chapter, and going further than the notes needs AI")
    m = course.shape({"title": "T", "chapters": [{"title": "A", "ideas": [{"id": "c1", "name": "One", "say": "s", "needs": ["c2"]}, {"id": "c2", "name": "Two", "say": "s", "needs": ["c1", "zz"]}]}]}, ["part a", "part b text"], [4, 4])
    ok(len(m["chapters"]) == 2 and m["chapters"][0]["ideas"][0]["needs"] == [] and m["chapters"][0]["ideas"][1]["needs"] == ["c1"], "an idea never needs a later or unknown idea, and no chapter is missing")
    text = "Chlorophyll is the green pigment that absorbs light in 1779 experiments by Ingenhousz. Stomata are tiny pores that let carbon dioxide enter the leaf. Glucose is stored as starch inside the roots."
    pt = lambda say, right, proof: {"say": say, "ask": "What?", "right": right, "wrong": ["a", "b"], "proof": proof}
    got = story.complete([pt("Stomata are tiny pores that let carbon dioxide in.", "Stomata", "Stomata are tiny pores that let carbon dioxide enter the leaf"), pt("Dragons sleep under volcanoes all winter.", "Dragons", "Dragons sleep under volcanoes")], text, "", lambda t, n: [])
    ok(not any("Dragons" in p["say"] for p in got) and any("Chlorophyll" in p["say"] for p in got) and any("starch" in p["say"] for p in got) and not any("proof" in p for p in got), "invented facts are thrown out, and passages the AI forgot are taught in the notes' own words")
    st = story.start(NOTES["dbms"][1] + " kept", "city")
    st.update(by="ai", lesson={"ideas": []}, film=st["film"] or [])
    story._keep(st)
    with story._lock:
        story._all.pop(st["id"])
    again = story.start(NOTES["dbms"][1] + " kept", "city")
    ok(again["by"] == "ai" and story.view(again)["missions"] == story.view(st)["missions"] and "notes" not in again, "a finished chapter survives a server restart")
    print("lessons")
    idea = lambda k: {"name": f"Idea {k}", "say": f"Computers learn number {k} from examples.", "example": "Like a phone that knows your face.", "picture": [{"icon": "📷", "label": "Photos"}, {"icon": "➡️", "label": "arrow"}, {"icon": "🧠 ok", "label": "Learn"}], "word": "data", "means": "facts", "mistake": f"Computers are born knowing {k}.", "steps": k == 2}
    les = story.shape_lesson({"topic": "AI", "level": "hard", "ideas": [idea(k) for k in range(1, 5)]}, 4, True)
    ok(les["level"] == "easy" and [q["icon"] for q in les["ideas"][0]["picture"]] == ["📷", "🧠"], "a bare topic is always taught at the easy level, and pictures are clean")
    ok("Idea 3" not in story.facts(les, 1) and "Idea 1" in story.facts(les, 1), "a mission only knows its own idea and the ones before it")
    ok(story.kinds(les) == ["collect", "order", "chase", "repair"] and story.kinds({"ideas": [{**x, "steps": False} for x in les["ideas"]]})[1] == "trail", "a real sequence is played in order")
    for bad_ in ([idea(1)] * 4, [idea(1)] * 2, [{**idea(k), "say": "word " * 40} for k in range(4)]):
        try:
            story.shape_lesson({"topic": "AI", "level": "easy", "ideas": bad_}, 4, True)
            ok(False, "a poor lesson is refused")
        except story.Bad:
            ok(True, "a poor lesson is refused")
    ok(story.simple({"too_hard": ["neural weights"]}, "easy", False) and not story.simple({"too_hard": ["neural weights"]}, "hard", False), "words nobody explained send a mission back")
    st = {"id": "x", "lesson": les, "count": 4, "outline": [{"title": "T", "giver": "Tom", "place": "park"}] * 4}
    v = {"missions": [{**story.spare(st, i), "fight": story.spare_fight(st, i)} if i in story.fights(4) else story.spare(st, i) for i in range(4)], "points": [[good]] * 4, "count": 4, "world": "city", "cast": [{"name": "Tom"}], "rivals": story.rivals(None, "city", [], "a king")}
    ok(not whole(v) and [m["kind"] for m in v["missions"]] == ["clues", "clues", "chase", "repair"], f"missions made from the lesson alone are complete {whole(v)}")
    st["lesson"] = {**les, "ideas": [{**x, "steps": False} for x in les["ideas"]]}
    t = story.spare(st, 1)
    ok(t["kind"] == "trail" and len(t["quiz"]) == 4 and all(len(q["options"]) == 3 and sum(o["right"] for o in q["options"]) == 1 for q in t["quiz"]), "a trail of signs can be made from the lesson alone")
    ok({story.role_for(t, w) for w, t in NOTES.values()} == {"ranger", "scientist", "detective", "tech"}, "the hero's job fits the notes")
    print("walks")
    llm.call_json = lambda *x, **k: {"title": "T", "premise": "P", "you": "a coder", "ending": "E", "cast": [{"name": "Asha", "gender": "woman", "role": "r"}, {"name": "Tom", "gender": "man", "role": "r"}], **FILM, "missions": [{"title": "M", "giver": "Tom", "place": q, "beat": "b"} for q in ["lake", "lookout", "lake", "lookout"]]}
    ok([m["place"] for m in story.make_plan("wildlife", les)["missions"]] == ["camp", "lookout", "forest", "lookout"], "starts next to the player, and no walk across the whole valley between two missions")
    llm.call_json = real
    print("API")
    ok(call("POST", "/api/story", {"notes": "", "world": "city"})[0] == 400 and call("POST", "/api/story", {"notes": "hello there", "world": "moon"})[0] == 400 and call("POST", "/api/story", {"notes": ["x"], "world": "city"})[0] == 400, "refuses empty notes and unknown worlds")
    ok(call("GET", "/api/story/" + "0" * 24)[0] == 404, "an unknown story is a clear 404")
    c, v = call("POST", "/api/story", {"notes": NOTES["dbms"][1] + " api", "world": "city"})
    ok(c == 200 and "parts" not in v and json.dumps(v), "answers with the story and not with the private notes")
    print("when the AI misbehaves")
    llm.available = lambda: True

    def boom(*a, **k):
        raise llm.LLMError("quota")
    llm.call_json = boom
    v = wait(call("POST", "/api/story", {"notes": NOTES["dbms"][1] + " quota", "world": "city"}, "2.2.2.2")[1]["id"], 5)
    ok(v["by"] == "words" and not whole(v), "AI out of quota: the plain story is used")
    asked = []

    def fake(system, user, schema, **k):
        asked.append(schema)
        if "ideas" in schema["properties"]:
            return {"topic": "Databases", "level": "medium", "ideas": [idea(k) for k in range(8)]}
        if "missing" in schema["properties"]:
            return {"bad": [2], "missing": [{**good, "say": "Volcanoes erupt because dragons sneeze in winter.", "right": "Dragons", "proof": "dragons sneeze in winter"}]}
        if "chapters" in schema["properties"]:
            return {"title": "Databases", "chapters": [{"title": "Tables", "ideas": []}]}
        if "bad" in schema["properties"]:
            return {"bad": []}
        if "points" in schema["properties"]:
            line = user.split("<text>\n")[1].split("\n")[0]
            return {"points": [{**good, "say": line, "right": line.split()[0] + " it", "proof": line}, {**good, "say": "This one is wrong and must be taken out."}]}
        if "missions" in schema["properties"]:
            return {"title": "T", "premise": "P", "you": "a coder", "ending": "E", **FILM, "cast": [{"name": "Asha", "gender": "woman", "role": "r"}, {"name": "Tom", "gender": "man", "role": "r"}], "missions": [{"title": f"M{i}", "giver": "Nobody", "place": "park", "beat": "b"} for i in range(5)]}
        if "false_facts" in schema["properties"]:
            return {"answer": [9], "false_facts": [], "problem": "wrong"}
        return {"intro": [{"who": "giver", "text": "Hi."}], "goal": "Do it", "items": [{"name": f"n{i}", "thing": "man", "text": "t", "why": "w", "fits": True} for i in range(3)], "answer": 1, "question": "q?", "options": [{"text": f"o{i}", "right": i == 0, "reply": "r"} for i in range(3)], "quiz": [], "hint": "", "outro": [{"who": "you", "text": "Bye."}]}
    llm.call_json = fake
    v = wait(call("POST", "/api/story", {"notes": NOTES["dbms"][1] + " fake", "world": "city"}, "2.2.2.2")[1]["id"], 10)
    ok(v["state"] == "ready" and v["by"] == "ai" and not whole(v) and all(m["by"] == "words" for m in v["missions"]), "a mission the checker cannot solve is never shown; missions made from the checked lesson are used")
    ok(not film_ok(v) and any("Red lights" in x["text"] for x in v["film"]), f"the film comes with the plan, without waiting for anything else {film_ok(v)}")
    said = " ".join(p["say"] for l in v["points"] for p in l)
    ok("wrong and must" not in said and "dragons" not in said and course.missed(NOTES["dbms"][1], [said])[0] > 0.9, "wrong and invented facts are taken out, and the whole chapter is still taught")
    n = len(asked)
    call("POST", "/api/story", {"notes": NOTES["dbms"][1] + " fake", "world": "city"}, "2.2.2.2")
    time.sleep(0.3)
    ok(len(asked) == n, "the same notes do not ask the AI twice")
    llm.call_json = boom
    for i in range(12):
        call("POST", "/api/story", {"notes": f"notes about the number {i} and more", "world": "city"}, "3.3.3.3")
    llm.call_json, llm.available = real, real_ok


def real():
    pick = [a for a in sys.argv[1:] if a in NOTES] or list(NOTES)[:1]
    for name in pick:
        world, text = NOTES[name]
        t = time.time()
        st = story.start(text + " ", world)
        first = None
        while st["state"] != "ready" and time.time() - t < 170:
            if first is None and 0 in st["done"]:
                first = time.time() - t
            time.sleep(0.2)
        v = story.view(st)
        print(f"\n===== {name}: {v['title']} ({time.time() - t:.0f}s, first mission {first or 0:.0f}s) =====\n{v['premise']}\nCast: " + ", ".join(f"{c['name']} ({c['gender']}, {c['role']})" for c in v["cast"]))
        for i, m in enumerate(v["missions"]):
            if not m:
                continue
            print(f"\n--- {i + 1}. {m['title']} [{m['kind']}, {m['place']}, {m['giver']}, {m['by']}] GOAL {m['goal']}")
            print("\n".join(f"   {x['who']}: {x['text']}" for x in m["intro"]))
            print("\n".join(f"   * {x['name']} <{x['thing']}> {x['text']} || {x['why']}" for x in m["items"]))
            print("   Q:", m["question"], "| answer", m["answer"], "| hint", m["hint"])
            print("\n".join(f"     {'>' if o['right'] else ' '} {o['text']} || {o['reply']}" for o in m["options"] + [y for q in m.get("quiz", []) for y in q["options"]]))
            print("\n".join(f"   end {x['who']}: {x['text']}" for x in m["outro"]))
            print("   LESSON", m["lesson"], "\n   QUOTE", m["quote"])
            if m.get("fight"):
                f = m["fight"]
                print(f"   FIGHT [{f['by']}]", " / ".join(f"{x['who']}: {x['text']}" for x in f["before"]), "\n     Q:", f["question"], *[f"\n     {'>' if o['right'] else ' '} {o['text']} || {o['reply']}" for o in f["options"]], "\n     after:", " / ".join(x["text"] for x in f["after"]))
        print("\nRivals:", v["rivals"], "\nEnding:", v["ending"], "\n\nFILM")
        for x in v["film"]:
            print(f"   [{x['view']}, {x['place']}, {x['mood']}{', ' + ' & '.join(x['who']) if x['who'] else ''}{', ' + x['thing'] if x['view'] == 'clue' else ''}] {x['text']}")
        ok(not film_ok(v), f"the film can be shown {film_ok(v)}")
        ok(not whole(v), f"{name} is complete {whole(v)}")
        ok(v["by"] == "ai" and sum(m["by"] == "ai" for m in v["missions"]) >= v["count"] - 1, f"{name}: AI wrote {sum(m['by'] == 'ai' for m in v['missions'])} of {v['count']} missions")


if __name__ == "__main__":
    real() if "--ai" in sys.argv else plain()
    print("\nFAILED: %d" % len(bad) if bad else "\nAll passed")
    sys.stdout.flush()
    os._exit(bool(bad))
