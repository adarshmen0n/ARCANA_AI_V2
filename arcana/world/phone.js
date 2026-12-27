// Phones: the whole screen without browser bars, always sideways, in the menu too.
export const TOUCH = matchMedia("(pointer:coarse)").matches;
const shown = (m) => matchMedia(`(display-mode: ${m})`).matches, soon = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("no answer")), 1200))]), turn = async (w) => { try { await soon(screen.orientation.lock(w)); return true; } catch { return false; } };
// an installed app calls itself full screen, but Android can still keep an empty strip where the status bar was. Only a real request removes it
// The Android app has no bars at all, so there is nothing to ask for
export const APP = /ArcanaApp\//.test(navigator.userAgent);
export const whole = () => APP || !!document.fullscreenElement;
// needs a tap: browsers only give the whole screen when it is asked for by a finger
export const fill = async (way = "landscape") => { if (!TOUCH) return; if (!whole()) try { await soon(document.documentElement.requestFullscreen({ navigationUI: "hide" })); } catch {} await turn(way); };
// picking a file or a swipe can drop the whole screen: the next tap brings it back
export const keep = (way = "landscape") => { if (TOUCH && document.fullscreenEnabled) addEventListener("click", () => { if (!whole()) fill(way); }, true); };
// the installed app may turn at once, without a tap
export const face = (way = "landscape") => { if (TOUCH && (whole() || shown("standalone") || shown("fullscreen"))) turn(way); };
const upright = () => matchMedia("(orientation: portrait)").matches;
// where the screen can't be turned from here (iPhone), ask the player to turn the phone
export const sideways = async () => { if (!TOUCH) return; await new Promise((r) => setTimeout(r, 350)); if (!upright()) return; const box = document.querySelector("#turn"); box.hidden = false; await new Promise((ok) => { const m = matchMedia("(orientation: portrait)"), f = () => { if (!m.matches) { m.removeEventListener("change", f); ok(); } }; m.addEventListener("change", f); box.querySelector("button").onclick = () => { m.removeEventListener("change", f); ok(); }; }); box.hidden = true; };
// the phone's own back button: one press, one step, the same as the Back button on the screen.
// Each tap keeps a few spare steps in the browser's history. A press uses one up and runs act() instead of leaving the page.
// In full screen Android spends the press on leaving full screen, so that counts as a press too
export const back = (act) => { if (!TOUCH) return; const SPARE = 10; let last = 0, file = false, gone = false;
  const go = () => { if (gone || performance.now() - last < 450) return; last = performance.now(); act(); }; if (APP) { window.arcanaBack = go; return; }
  const at = () => history.state?.step ?? 0, fillUp = () => { for (let i = at(); i < SPARE; i++) history.pushState({ step: i + 1 }, ""); };
  addEventListener("click", (e) => { file = !!e.target.closest?.("label.file,input[type=file]"); if (!gone) fillUp(); }, true);
  addEventListener("popstate", go); addEventListener("pagehide", () => { gone = true; }); addEventListener("pageshow", () => { gone = false; });
  let was = false; document.addEventListener("fullscreenchange", () => { const now = !!document.fullscreenElement; if (was && !now) setTimeout(() => { if (!file && !document.hidden && !document.fullscreenElement) go(); }, 250); was = now; }); };
