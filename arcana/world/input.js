// Keyboard and mouse, touch, or a game controller: whichever the player used last decides which hints and buttons are shown.
const $ = (s) => document.querySelector(s), COARSE = matchMedia("(pointer:coarse)").matches;
const LABEL = { xbox: { ok: "A", back: "B", hit: "X", journal: "Y", block: "LT", dodge: "B", map: "View" }, sony: { ok: "✕", back: "○", hit: "□", journal: "△", block: "L2", dodge: "○", map: "Share" } };
export function makeInput() {
  const I = { kind: "", names: LABEL.xbox, stick: { x: 0, y: 0 }, look: { x: 0, y: 0 }, on: {}, pad: null, menu: () => null, changed: () => {} }, was = []; let rep = 0, last = 0;
  const use = (k) => { if (I.kind === k) return; I.kind = k; document.body.dataset.in = k; I.changed(k); };
  // what to press to talk, look or go on
  I.ok = () => (I.kind === "touch" ? "tap" : I.kind === "pad" ? I.names.ok : "E");
  I.buzz = (k, ms) => { if (I.kind === "pad") try { I.pad?.vibrationActuator?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: k, weakMagnitude: k * 0.7 })?.catch?.(() => {}); } catch {} else if (I.kind === "touch") try { navigator.vibrate?.(ms * 0.35); } catch {} };
  addEventListener("touchstart", () => use("touch"), { passive: true, capture: true }); addEventListener("keydown", (e) => { if (!e.isTrusted || e.key) use("keys"); }, true); addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) use("keys"); }, { passive: true }); addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") use("keys"); }, true);
  const dead = (x, y) => { const l = Math.hypot(x, y); if (l < 0.18) return [0, 0]; const k = Math.min(1, (l - 0.18) / 0.76) / l; return [x * k, y * k]; };
  // ---- moving through buttons and choices with the controller ----
  const items = (box) => [...box.querySelectorAll("button:not(:disabled),input:not([type=file]),textarea,label.file")].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === "fixed"), step = (d) => { const box = I.menu(); if (!box) return; const l = items(box), i = l.indexOf(document.activeElement); const e = l[i < 0 ? (d > 0 ? 0 : l.length - 1) : Math.max(0, Math.min(l.length - 1, i + d))]; if (e) { if (e.tagName === "LABEL") e.tabIndex = 0; e.focus(); e.scrollIntoView({ block: "nearest" }); } };
  const press = (b) => { const box = I.menu(); if (box) { if (b === 0) { const l = items(box), e = l.includes(document.activeElement) ? document.activeElement : box.querySelector("button.main,#go") || l[0]; if (e && !/TEXTAREA|INPUT/.test(e.tagName)) e.click(); return; } if (b === 12 || b === 14) return step(-1); if (b === 13 || b === 15) return step(1); } I.on.down?.(b, !!box); };
  I.poll = (dt) => { let g = null; try { for (const p of navigator.getGamepads?.() || []) if (p?.connected && p.buttons.length > 9 && (!g || p.mapping === "standard")) g = p; } catch {} I.pad = g; if (!g) { if (I.held) I.stick.x = I.stick.y = I.look.x = I.look.y = I.held = 0; return; }
    const [x, y] = dead(g.axes[0] || 0, g.axes[1] || 0), [u, v] = dead(g.axes[2] || 0, g.axes[3] || 0); if (x || y || u || v) use("pad"); if (I.kind === "pad" || I.held) { I.held = 1; I.stick.x = x; I.stick.y = y; I.look.x = u * Math.abs(u); I.look.y = v * Math.abs(v); }
    I.names = /sony|dualshock|dualsense|054c|playstation/i.test(g.id) ? LABEL.sony : LABEL.xbox; g.buttons.forEach((b, i) => { const d = b.pressed || b.value > 0.45; if (d && !was[i]) { use("pad"); was[i] = true; press(i); } else if (!d && was[i]) { was[i] = false; I.on.up?.(i); } });
    const box = I.menu(); if (box) { rep -= dt; const d = Math.abs(y) > 0.55 ? Math.sign(y) : 0; if (d && (d !== last || rep <= 0)) { step(d); rep = d === last ? 0.16 : 0.42; } last = d; if (v) (box.closest(".card,#start,#ask") || box).scrollTop += v * dt * 900; } else last = 0; };
  use(COARSE ? "touch" : "keys"); return I;
}
