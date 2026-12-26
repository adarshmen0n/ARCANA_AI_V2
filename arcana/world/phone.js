// Phones: the whole screen without browser bars, always sideways, in the menu too.
export const TOUCH = matchMedia("(pointer:coarse)").matches;
const shown = (m) => matchMedia(`(display-mode: ${m})`).matches, soon = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("no answer")), 1200))]), turn = async (w) => { try { await soon(screen.orientation.lock(w)); return true; } catch { return false; } };
// an installed app calls itself full screen, but Android can still keep an empty strip where the status bar was. Only a real request removes it
export const whole = () => !!document.fullscreenElement;
// needs a tap: browsers only give the whole screen when it is asked for by a finger
export const fill = async (way = "landscape") => { if (!TOUCH) return; if (!whole()) try { await soon(document.documentElement.requestFullscreen({ navigationUI: "hide" })); } catch {} await turn(way); };
// picking a file or a swipe can drop the whole screen: the next tap brings it back
export const keep = (way = "landscape") => { if (TOUCH && document.fullscreenEnabled) addEventListener("click", () => { if (!whole()) fill(way); }, true); };
// the installed app may turn at once, without a tap
export const face = (way = "landscape") => { if (TOUCH && (whole() || shown("standalone") || shown("fullscreen"))) turn(way); };
const upright = () => matchMedia("(orientation: portrait)").matches;
// where the screen can't be turned from here (iPhone), ask the player to turn the phone
export const sideways = async () => { if (!TOUCH) return; await new Promise((r) => setTimeout(r, 350)); if (!upright()) return; const box = document.querySelector("#turn"); box.hidden = false; await new Promise((ok) => { const m = matchMedia("(orientation: portrait)"), f = () => { if (!m.matches) { m.removeEventListener("change", f); ok(); } }; m.addEventListener("change", f); box.querySelector("button").onclick = () => { m.removeEventListener("change", f); ok(); }; }); box.hidden = true; };
