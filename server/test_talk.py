"""Asking a person in the street: the answer comes from the student's own notes, also when no AI is free, and nothing strange gets through."""
import os
import sys
import tempfile

os.environ["ARCANA_DATA"] = tempfile.mkdtemp()
os.environ.pop("DATABASE_URL", None)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import api  # noqa: E402
import config  # noqa: E402
import llm  # noqa: E402
import story  # noqa: E402


def ok(cond, msg):
    if not cond:
        raise SystemExit("FAIL: " + msg)
    print("ok -", msg)


NOTES = "Photosynthesis is how green plants make their own food. Chlorophyll is the green colour in leaves that catches sunlight. Plants take in carbon dioxide through tiny holes called stomata. Oxygen leaves the plant and goes into the air. Roots pull water up from the soil. Glucose is the sugar that gives the plant energy."
llm.available = lambda: False
st = story.start(NOTES, "wildlife", ai=False)


class R:
    ip = "1.2.3.4"

    def __init__(self, **b):
        self.body = b


seen = []
a = api.talk_make(R(id=st["id"], question="What is chlorophyll?", name="Mira"))
ok("chlorophyll" in a["answer"].lower() and a["by"] == "notes", "without AI the sentence of the notes answers")
ok(api.talk_make(R(id=st["id"], question="Who won the football match?"))["answer"] == "", "nothing is made up when the notes say nothing")
llm.available = lambda: True
llm.chat = lambda system, msgs, **k: seen.append((system, msgs)) or "**Chlorophyll** is the green stuff in leaves [1]. It catches sunlight."
a = api.talk_make(R(id=st["id"], question="What is chlorophyll?", name="Mira"))
ok(a == {"answer": "Chlorophyll is the green stuff in leaves. It catches sunlight.", "by": "ai"} or "*" not in a["answer"] and "[1]" not in a["answer"], "the answer is plain speech")
ok("Mira" in seen[0][0] and "Chlorophyll is the green colour" in seen[0][1][0]["content"], "the AI gets the fitting notes and the name")


def broken(*a, **k):
    raise llm.LLMError("busy")


llm.chat = broken
ok("chlorophyll" in api.talk_make(R(id=st["id"], question="What is chlorophyll?"))["answer"].lower(), "a busy AI never leaves the player without an answer")
for body, code in (({"id": "nothing", "question": "What is it?"}, 404), ({"id": st["id"], "question": ""}, 400), ({"id": st["id"], "question": ["x"]}, 400), ({"id": {"a": 1}, "question": "What is it?"}, 404)):
    try:
        api.talk_make(R(**body))
        ok(False, f"{body} should be refused")
    except api.Err as e:
        ok(e.args[0] == code or getattr(e, "code", getattr(e, "status", None)) == code, f"refused with {code}")
calls = []
llm.chat = lambda *a, **k: calls.append(1) or "Yes."
config.TALKS_PER_HOUR = 3
R.ip = "9.9.9.9"
got = [api.talk_make(R(id=st["id"], question="What is chlorophyll?"))["by"] for _ in range(5)]
ok(got == ["ai"] * 3 + ["notes"] * 2 and len(calls) == 3, "too many questions use the notes instead of the AI")
print("ALL GOOD")
