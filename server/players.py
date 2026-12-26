"""Arcana V2: what each player has done in the open world. One row in `runs` for every chapter a player starts, one saved story per player in `saves`.
Stars are the game's own stars (0 to 3 for each mission). Playing a chapter again can only raise its stars, never add them twice."""
import base64
import json
import re
import time
import zlib

import db
import story
import themes
import worlds

NOW = 5 * 60                      # somebody who played in the last five minutes counts as playing now
BIGGEST = 1_500_000               # letters in a saved story


def _int(x, lo, hi):
    return max(lo, min(hi, x)) if isinstance(x, int) and not isinstance(x, bool) else lo


def written(sid):
    return story.get(sid) or story._load(sid)


def record(user_id, d):
    """The game reports a chapter after every mission. Counts come from the server's own copy of the story when it still has it."""
    sid = d.get("story")
    if not isinstance(sid, str) or not re.fullmatch(r"[a-f0-9]{24}", sid):
        raise ValueError("story")
    old = db.q("SELECT * FROM runs WHERE user_id=? AND story=?", (user_id, sid), one=True)
    st = written(sid)
    if st:
        missions, title, theme, world, part = st["count"], st["title"], st.get("theme") or "", st["world"], st.get("part") or 0
    elif old:                     # the server was moved or cleaned since: go by what was written down when the chapter began
        missions, title, theme, world, part = old["missions"], old["title"], old["theme"], old["world"], old["part"]
    else:                         # nobody can win stars in a chapter this game never wrote
        return {"ok": False, "stars": 0, "total": totals(user_id)["stars"]}
    title, theme = " ".join(str(title or "A story").split())[:90], theme if theme in themes.THEMES else ""
    solved = _int(d.get("solved"), 0, missions)
    stars = [_int(x, 0, 3) for x in (d.get("stars") if isinstance(d.get("stars"), list) else [])[:solved]]
    first = min(solved, sum(1 for x in (d.get("first") if isinstance(d.get("first"), list) else [])[:solved] if x is True))
    now = int(time.time())
    with db._hold():
        old = db.q("SELECT * FROM runs WHERE user_id=? AND story=?", (user_id, sid), one=True)
        if old:
            was = json.loads(old["best"] or "[]")
            n = max(len(was), len(stars))
            stars = [max(was[i] if i < len(was) else 0, stars[i] if i < len(stars) else 0) for i in range(n)]
            solved, first = max(solved, old["solved"]), max(first, old["first"])
        db.run("INSERT INTO runs(user_id,story,course,part,title,theme,world,solved,missions,stars,first,best,done,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) "
               "ON CONFLICT(user_id,story) DO UPDATE SET solved=excluded.solved, missions=excluded.missions, stars=excluded.stars, first=excluded.first, best=excluded.best, done=excluded.done, updated=excluded.updated",
               (user_id, sid, "", part, title, theme, world, solved, missions, sum(stars), first, json.dumps(stars), 1 if solved >= missions else 0, now, now))
    return {"ok": True, "stars": sum(stars), "total": totals(user_id)["stars"]}


def keep(user_id, save):
    """The whole saved story, packed small, so that a player can go on from another computer."""
    if not isinstance(save, dict) or save.get("v") != 1 or not isinstance(save.get("story"), dict) or not isinstance(save.get("notes"), str):
        raise ValueError("save")
    raw = json.dumps(save, ensure_ascii=False, separators=(",", ":"))
    if len(raw) > BIGGEST:
        return False
    body = base64.b85encode(zlib.compress(raw.encode("utf-8"), 6)).decode("ascii")
    db.run("INSERT INTO saves(user_id,body,updated) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET body=excluded.body, updated=excluded.updated", (user_id, body, int(time.time())))
    return True


def load(user_id):
    row = db.q("SELECT body,updated FROM saves WHERE user_id=?", (user_id,), one=True)
    if not row:
        return None
    try:
        return {"save": json.loads(zlib.decompress(base64.b85decode(row["body"]))), "updated": row["updated"]}
    except (ValueError, zlib.error):
        return None


def totals(user_id):
    r = db.q("SELECT COUNT(*) AS chapters, COALESCE(SUM(stars),0) AS stars, COALESCE(SUM(solved),0) AS missions, COALESCE(SUM(done),0) AS done, COALESCE(SUM(first),0) AS first FROM runs WHERE user_id=?", (user_id,), one=True)
    return {k: int(r[k]) for k in ("chapters", "stars", "missions", "done", "first")}


def place(theme, world):
    t = themes.THEMES.get(theme)
    return {"name": t["name"], "icon": t["icon"]} if t else {"name": worlds.WORLDS[world]["name"] if world in worlds.WORLDS else "Open world", "icon": "\U0001F333" if world == "wildlife" else "\U0001F3D9\uFE0F"}


def mine(user_id):
    rows = db.q("SELECT * FROM runs WHERE user_id=? ORDER BY updated DESC LIMIT 60", (user_id,))
    return {"totals": totals(user_id), "chapters": [{"title": r["title"], "place": place(r["theme"], r["world"]), "part": r["part"] + 1, "solved": r["solved"], "missions": r["missions"], "stars": r["stars"], "done": bool(r["done"]), "updated": r["updated"]} for r in rows]}


SCORES = "SELECT u.id AS id, u.username AS name, SUM(r.stars) AS stars, SUM(r.solved) AS missions, SUM(r.done) AS done FROM runs r JOIN users u ON u.id=r.user_id WHERE u.on_board=1 {when} GROUP BY u.id, u.username HAVING SUM(r.stars) > 0"


def _hide(name):
    return name[:2] + "\u2022\u2022\u2022"


def board(user, week=False, top=10):
    """Top players by stars. Visitors without an account see only the first two letters of a name; players who said no are never listed."""
    when, args = ("AND r.updated > ?", (int(time.time()) - 7 * 86400,)) if week else ("", ())
    sql = SCORES.format(when=when)
    rows = db.q(f"SELECT * FROM ({sql}) t ORDER BY t.stars DESC, t.missions DESC, t.id LIMIT ?", (*args, top))
    me = None
    if user:
        r = db.q(f"SELECT COALESCE(SUM(r.stars),0) AS stars FROM runs r WHERE r.user_id=? {when}", (user["id"], *args), one=True)
        if int(r["stars"]):
            me = {"stars": int(r["stars"]), "listed": bool(user["on_board"]), "rank": int(db.q(f"SELECT COUNT(*) AS c FROM ({sql}) t WHERE t.stars > ?", (*args, int(r["stars"])), one=True)["c"]) + 1}
    return {"top": [{"rank": i + 1, "name": r["name"] if user else _hide(r["name"]), "stars": int(r["stars"]), "missions": int(r["missions"]), "done": int(r["done"]), "me": bool(user and r["id"] == user["id"])} for i, r in enumerate(rows)], "me": me}


def home(user):
    now = int(time.time())
    t = db.q("SELECT COUNT(DISTINCT user_id) AS players, COALESCE(SUM(solved),0) AS missions, COALESCE(SUM(done),0) AS chapters, COALESCE(SUM(stars),0) AS stars FROM runs", (), one=True)
    live = db.q("SELECT COUNT(DISTINCT user_id) AS c FROM runs WHERE updated > ?", (now - NOW,), one=True)
    recent = db.q("SELECT u.id AS id, u.username AS name, r.theme AS theme, r.world AS world, r.part AS part, r.solved AS solved, r.missions AS missions, r.done AS done, r.updated AS updated FROM runs r JOIN users u ON u.id=r.user_id WHERE u.on_board=1 ORDER BY r.updated DESC LIMIT 8")
    worlds_ = db.q("SELECT theme, world, COUNT(DISTINCT user_id) AS players, COUNT(*) AS plays FROM runs GROUP BY theme, world ORDER BY COUNT(*) DESC, theme LIMIT 6")
    return {"totals": {k: int(t[k]) for k in ("players", "missions", "chapters", "stars")}, "now": int(live["c"]),
            # what somebody plays is shown by the name of the world only: the title of a story can give away private notes
            "recent": [{"name": r["name"] if user else _hide(r["name"]), "me": bool(user and r["id"] == user["id"]), "place": place(r["theme"], r["world"]), "part": r["part"] + 1, "solved": r["solved"], "missions": r["missions"], "done": bool(r["done"]), "ago": max(0, now - r["updated"])} for r in recent],
            "popular": [{"place": place(r["theme"], r["world"]), "players": int(r["players"]), "plays": int(r["plays"])} for r in worlds_],
            "all": board(user), "week": board(user, week=True)}
