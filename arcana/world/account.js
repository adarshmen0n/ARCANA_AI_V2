// The player's account inside the open world. Without an account everything stays on this device; with one, stars and the saved story go to the server too.
const KEEP = "arcana-story", OLD = "arcana-story-guest", get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, put = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); return true; } catch { return false; } };
export const api = async (url, body, method = body ? "POST" : "GET") => { const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000) }); let d = {}; try { d = await r.json(); } catch {} if (!r.ok) throw Object.assign(new Error(d.error || "The game server isn't answering. Try again in a moment."), { status: r.status }); return d; };
export const A = { user: null, ready: null };
// who is playing. Never throws: without a server the game goes on as a guest
export const whoami = () => (A.ready ||= api("/api/me").then((r) => (A.user = r.user || null), () => null));
export const local = () => { const s = get(KEEP); return s?.v === 1 && s.story?.missions?.length ? s : null; };
// a story that still has something to play: a mission, or another chapter
export const playable = (s) => (s && (s.at < s.story.count || (s.story.course && s.story.course.part + 1 < s.story.course.most)) ? s : null);
const chapter = (s) => ({ story: s.story.id, solved: Math.min(s.at || 0, s.story.count), stars: (s.stars || []).map((x) => x || 0), first: (s.first || []).map(Boolean) });

// ---- sending: at most one message at a time, always the newest state ----
let next = null, busy = false, told = "", lastSent = 0, failed = 0;
const send = async () => {
  if (busy || !next) return; busy = true;
  while (next) { const s = next; next = null; try { if (/^[a-f0-9]{24}$/.test(s.story.id || "")) await api("/api/v2/run", chapter(s)); await api("/api/v2/save", { save: s }); lastSent = Date.now(); failed = 0; } catch (e) { if (e.status === 401) { A.user = null; break; } if (e.status && e.status < 500 && e.status !== 429) break; next ||= s; if (++failed > 5) break; await new Promise((r) => setTimeout(r, 4000 * failed)); } }
  busy = false;
};
// the game calls this each time it saves
export const report = (s) => { if (!A.user || !s?.story?.id) return; failed = 0; const key = s.story.id + s.at + JSON.stringify(s.stars) + (s.part ?? "") + (s.heard?.length || 0); if (key === told) return; told = key; next = s; send(); };
export const owner = () => A.user?.username || null;

// ---- one story per player: this device and the server agree on which one is newest ----
// a guest's story is taken over by the account that logs in. If the account has another story already, `ask(mine, theirs)` lets the player choose.
export async function sync(ask) {
  if (!(await whoami())) return local();
  const here = local(), mine = here && (!here.owner || here.owner === A.user.username) ? here : null; let there = null;
  try { there = (await api("/api/v2/save")).save; } catch { return mine; }
  let use = mine || there;
  if (mine && there) { const same = mine.story.id === there.story.id; if (mine.owner || same) use = (mine.at_ || 0) >= (there.at_ || 0) ? mine : there; else { try { await api("/api/v2/run", chapter(mine)); } catch {} use = ask ? await ask(mine, there) : there; if (use === there) put(OLD, mine); } }
  if (use) { use = { ...use, owner: A.user.username }; put(KEEP, use); if (use.story.id === mine?.story.id) { told = ""; report(use); } } else if (here && here.owner) put(KEEP, null);
  return use;
}
// logging out on a shared computer takes the player's story with it; it is safe on the server
export async function leave(all) { const s = local(); if (s && s.owner === owner()) { try { await api("/api/v2/save", { save: s }); put(KEEP, null); } catch { throw new Error("Your last steps couldn't be saved yet. Check the connection, then log out again."); } } await api(all ? "/api/logout-all" : "/api/logout", {}); A.user = null; A.ready = null; }
export const wipe = () => { put(KEEP, null); put(OLD, null); A.user = null; A.ready = null; };

// while somebody is really playing, tell the server every few minutes, for "playing now"
export const pulse = () => { let touched = Date.now(); for (const e of ["keydown", "pointerdown", "pointermove", "touchstart"]) addEventListener(e, () => { touched = Date.now(); }, { passive: true }); setInterval(() => { const s = local(); if (!A.user || document.hidden || Date.now() - touched > 120000 || Date.now() - lastSent < 200000 || !s || !/^[a-f0-9]{24}$/.test(s.story.id || "")) return; lastSent = Date.now(); api("/api/v2/run", chapter(s)).catch(() => {}); }, 30000); };
