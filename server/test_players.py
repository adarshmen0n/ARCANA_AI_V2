"""Arcana V2 on a throwaway database: chapters, stars, top scores, activity, hidden names, saved stories."""
import functools
import http.client
import json
import os
import sys
import tempfile
import threading

os.environ["ARCANA_DATA"] = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = " "
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import config  # noqa: E402
import db  # noqa: E402
import players  # noqa: E402
import server  # noqa: E402

srv = server.Server(("127.0.0.1", 0), functools.partial(server.Handler, directory=str(config.ROOT / "arcana")))
threading.Thread(target=srv.serve_forever, daemon=True).start()


class Client:
    cookie = None

    def call(self, method, path, body=None):
        c = http.client.HTTPConnection("127.0.0.1", srv.server_address[1])
        c.request(method, path, json.dumps(body) if body is not None else None, {"Content-Type": "application/json", **({"Cookie": self.cookie} if self.cookie else {})})
        r = c.getresponse()
        if r.getheader("Set-Cookie"):
            self.cookie = r.getheader("Set-Cookie").split(";")[0]
        return r.status, json.loads(r.read() or b"{}")


def ok(cond, msg):
    print(("  ok   " if cond else "  FAIL ") + msg)
    assert cond, msg


def new(name):
    c = Client()
    ok(c.call("POST", "/api/register", {"username": name, "email": name + "@example.com", "password": "river-stone-77", "acceptTerms": True})[0] == 200, "account " + name)
    return c


def run(sid, solved, stars, **k):
    return {"story": sid, "world": "city", "theme": "human-body", "title": "The Heart Thief", "missions": 5, "solved": solved, "stars": stars, "first": [True] * solved, **k}


guest, A, B, C = Client(), new("asha_1"), new("bilal_2"), new("chen_3")
S1, S2 = "a1" * 12, "b2" * 12
BOOK = {S1: {"count": 5, "title": "The Heart Thief", "theme": "human-body", "world": "city", "part": 0}, S2: {"count": 5, "title": "Second", "theme": None, "world": "city", "part": 1}}
players.written = BOOK.get
print("chapters and stars")
ok(guest.call("POST", "/api/v2/run", run(S1, 1, [3]))[0] == 401, "a guest cannot write scores")
ok(A.call("POST", "/api/v2/run", run(S1, 2, [3, 2]))[1]["stars"] == 5, "stars are counted")
ok(A.call("POST", "/api/v2/run", run(S1, 2, [1, 3]))[1]["stars"] == 6, "playing again keeps the best of each mission")
ok(A.call("POST", "/api/v2/run", run(S1, 1, [3]))[1]["stars"] == 6, "an older message takes nothing away")
ok(A.call("POST", "/api/v2/run", run(S1, 5, [3, 3, 3, 3, 3]))[1]["stars"] == 15, "a finished chapter")
ok(B.call("POST", "/api/v2/run", run(S1, 99, [9, 9, 9, 9, 9, 9, 9, 9, 9], missions=500))[1]["stars"] == 15, "made-up numbers are cut down")
ok(B.call("POST", "/api/v2/run", run("../x", 1, [3]))[0] == 400 and B.call("POST", "/api/v2/run", {})[0] == 400, "nonsense is refused")
r = B.call("POST", "/api/v2/run", run("c3" * 12, 5, [3] * 5))[1]
ok(r["ok"] is False and not db.q("SELECT 1 FROM runs WHERE story=?", ("c3" * 12,)), "no stars for a chapter the game never wrote")
del BOOK[S1]
ok(A.call("POST", "/api/v2/run", run(S1, 5, [3] * 5))[1]["stars"] == 15, "a begun chapter still counts after the server was moved")
db.run("DELETE FROM runs WHERE user_id=(SELECT id FROM users WHERE username='bilal_2')")
B.call("POST", "/api/v2/run", run(S2, 3, [2, 2, 2], theme="no-such-theme", part=1))
m = A.call("GET", "/api/v2/mine")[1]
ok(m["totals"] == {"chapters": 1, "stars": 15, "missions": 5, "done": 1, "first": 5} and m["chapters"][0]["done"], "my own page adds up")
ok(B.call("GET", "/api/v2/mine")[1]["chapters"][0]["part"] == 2, "each player sees only their own chapters")
print("home page")
h = A.call("GET", "/api/v2/home")[1]
ok([x["name"] for x in h["all"]["top"]] == ["asha_1", "bilal_2"] and h["all"]["me"]["rank"] == 1, "best player first")
ok(h["totals"] == {"players": 2, "missions": 8, "chapters": 1, "stars": 21} and h["now"] == 2, "totals and playing now")
ok("Heart Thief" not in json.dumps(h), "story titles stay private")
v = guest.call("GET", "/api/v2/home")[1]
ok("asha_1" not in json.dumps(v) and "bilal_2" not in json.dumps(v) and v["all"]["me"] is None and v["all"]["top"][0]["stars"] == 15, "visitors do not see full names")
A.call("POST", "/api/profile", {"onBoard": False})
h = B.call("GET", "/api/v2/home")[1]
ok("asha_1" not in json.dumps(h) and h["all"]["me"]["rank"] == 1, "a player who hides is nowhere to be seen")
ok(A.call("GET", "/api/v2/home")[1]["all"]["me"]["listed"] is False, "and is told so")
db.run("UPDATE runs SET updated=updated-? WHERE story=?", (8 * 86400, S2))
h = B.call("GET", "/api/v2/home")[1]
ok(h["week"]["top"] == [] and len(h["all"]["top"]) == 1 and h["now"] == 1, "this week leaves out older play")
ok(C.call("GET", "/api/v2/home")[1]["all"]["me"] is None, "no rank before the first star")
print("saved stories")
save = {"v": 1, "notes": "The heart \u2764 pumps blood. " * 2000, "at": 2, "story": {"id": S1, "count": 5}}
ok(guest.call("POST", "/api/v2/save", {"save": save})[0] == 401 and guest.call("GET", "/api/v2/save")[0] == 401, "only with an account")
ok(A.call("GET", "/api/v2/save")[1]["save"] is None, "empty at first")
ok(A.call("POST", "/api/v2/save", {"save": save})[1]["ok"] and A.call("GET", "/api/v2/save")[1]["save"] == save, "comes back exactly")
ok(len(db.q("SELECT body FROM saves", (), one=True)["body"]) < 4000, "packed small")
ok(B.call("GET", "/api/v2/save")[1]["save"] is None, "nobody else can open it")
ok(A.call("POST", "/api/v2/save", {"save": {"v": 1, "notes": "x" * 2_000_000, "story": {}}})[1]["ok"] is False and A.call("GET", "/api/v2/save")[1]["save"] == save, "a giant one is left out, the old one stays")
ok(A.call("POST", "/api/v2/save", {"save": "hello"})[0] == 400, "nonsense is refused")
x = A.call("GET", "/api/export")[1]
ok(len(x["chapters"]) == 1 and x["savedStory"] == save, "part of 'download my data'")
ok(A.call("DELETE", "/api/account")[0] == 200 and not db.q("SELECT 1 FROM runs WHERE story=?", (S1,)) and not db.q("SELECT 1 FROM saves"), "deleting the account deletes all of it")
print("video and sound files")


def piece(rng, path="/v2/media/kingdom.mp4"):
    c = http.client.HTTPConnection("127.0.0.1", srv.server_address[1])
    c.request("GET", path, headers={"Range": rng} if rng else {})
    r = c.getresponse()
    return r.status, r.getheader("Content-Range"), r.read()


whole = piece(None)[2]
n = len(whole)
ok(piece("bytes=0-1") == (206, f"bytes 0-1/{n}", whole[:2]) and piece("bytes=100-")[2] == whole[100:] and piece("bytes=-50")[2] == whole[-50:], "phones can fetch a film in pieces")
ok(piece(f"bytes={n}-")[0] == 416 and piece("bytes=x")[0] == 200, "strange pieces are answered properly")
ok(piece("bytes=0-1", "/v2/index.html")[0] == 200, "pages are always sent whole")
ok("voice" in guest.call("GET", "/api/v2/home")[1], "the home page is told whether there is a voice file")
print("All passed")
