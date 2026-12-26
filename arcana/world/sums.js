// Sums inside the missions: one solved step by step, one done together, one alone with a typed answer.
// Every sum, line and answer was worked out by the server (server/maths.py), so this page only compares numbers.
const el = (t, s, c) => { const e = document.createElement(t); if (s !== undefined) e.textContent = s; if (c) e.className = c; return e; };
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";

// "x = 3 or x = 1/2", "3, 0.5", "2√3", "−4 m/s", "1 1/2" -> numbers. null when it is not an answer
export function readAnswer(text, many) {
  let s = text.trim().toLowerCase().replace(/[−–—]/g, "-").replace(/×/g, "*").replace(/÷/g, "/").replace(/sqrt|root/g, "√").replace(/,(?=\d{3}(\D|$))/g, many ? "," : "").replace(/\b(and|or|und)\b|[;&]/g, ",");
  if (!many) s = s.replace(/(\d),(\d)/g, "$1.$2");
  const out = [];
  for (let p of s.split(",")) {
    p = p.replace(/^.*[=≈]/, "").trim(); if (!p) continue;
    const both = /^(±|\+\/?-)/.test(p); if (both) p = p.replace(/^(±|\+\/?-)/, "").trim();
    p = p.replace(/^[₹$€£]\s*/, "").replace(/\s*(%|°|[a-zµω²³⁻¹°][a-zµω/²³⁻¹·. ]*)$/, "").trim();
    const m = p.match(/^([-+]?)\s*\(?\s*(?:(\d+)\s+(\d+)\s*\/\s*(\d+)|([-+]?)(\d*\.?\d*)\s*\*?\s*(?:√\s*\(?(\d+(?:\.\d+)?)\)?)?\s*(?:\/\s*\(?\s*([-+]?\d+(?:\.\d+)?)\s*\)?)?)\s*\)?$/);
    if (!m) return null;
    let v; if (m[2]) v = +m[2] + m[3] / m[4]; else { if (m[6] === "" && !m[7]) return null; v = (m[6] === "" ? 1 : +m[6]) * (m[7] ? Math.sqrt(+m[7]) : 1) / (m[8] ? +m[8] : 1) * (m[5] === "-" ? -1 : 1); }
    if (m[1] === "-") v = -v; if (!Number.isFinite(v)) return null; out.push(v); if (both) out.push(-v);
  }
  return out.length ? out : null;
}
const near = (a, b) => Math.abs(a - b) <= (Number.isInteger(a) ? 1e-9 * Math.max(1, Math.abs(a)) : Math.max(1e-9, Math.min(0.0051, 0.012 * Math.abs(a)), 1e-6 * Math.abs(a)));
// "right", "part" (one of two answers), "slip" (the mistake many students make), "wrong"
export function judge(q, v) {
  const f = q.values, all = (a, b) => a.every((x) => b.some((y) => near(x, y)));
  if (q.kind === "system") return v.length === 2 && f.every((x, i) => near(x, v[i])) ? "right" : v.length === 1 && near(f[0], v[0]) ? "part" : "wrong";
  if (f.length === v.filter((x, i) => v.findIndex((y) => y === x) === i).length && all(f, v) && all(v.map((x) => f.find((y) => near(y, x)) ?? NaN), f)) return "right";
  if (v.length && f.length > 1 && v.length < f.length && v.every((x) => f.some((y) => near(y, x)))) return "part";
  if (q.slip && q.slip.values.length === v.length && all(q.slip.values, v)) return "slip";
  return "wrong";
}

// open(box element) shows a card, close() takes it away. The story hands them in
export function makeSums({ open, close, sound }) {
  const line = (l, n) => { const d = el("li"); d.append(el("b", l.line), el("span", l.why)); d.dataset.n = n; return d; };
  const go = (t, f, cls = "main") => { const b = el("button", t, cls); b.type = "button"; b.onclick = f; return b; };
  const base = (small, q) => { const box = el("div", undefined, "box sum"); box.append(el("small", small), el("h2", q.ask)); return box; };
  const answer = (q) => `${q.answer}${q.unit && !q.answer.includes(q.unit) ? " " + q.unit : ""}`;
  const table = (q, n = 99) => { const o = el("ol", undefined, "steps"); q.lines.slice(0, n).forEach((l, i) => o.append(line(l, i + 1))); return o; };

  // 1. watch: one line at a time, each with its reason
  const show = (q, done, from = 0, head = "Watch how it works") => { const box = base(head, q), o = table(q, from), b = go("", () => step()); let n = from; const step = () => { if (n >= q.lines.length) { close(); return done(); } o.append(line(q.lines[n], n + 1)); o.lastChild.classList.add("new"); n++; sound.tock?.(0.6); if (n >= q.lines.length) { o.after(el("p", "Answer: " + answer(q), "ans")); } b.textContent = n >= q.lines.length ? "Got it" : "Next step"; b.scrollIntoView({ block: "nearest" }); }; box.append(o, b); open(box); step(); b.focus({ preventScroll: true }); };

  // 2. together: the next line has to be chosen
  const together = (q, done, miss) => { const at = q.next.after, box = base("Solve it together", q), o = table(q, at), say = el("p", at ? "Which line comes next?" : "Which line comes first?", "tell"), opts = [{ line: q.lines[at].line, ok: true }, ...q.next.wrong].sort(() => Math.random() - 0.5), row = el("div", undefined, "sumopts");
    for (const x of opts) { const b = go(x.line, () => { if (x.ok) { sound.ting?.(); show(q, done, at + 1, "Right. Here is the rest"); } else { b.disabled = true; say.textContent = "Not this one. " + x.why; say.classList.add("no"); sound.no?.(); miss?.(); row.querySelector("button:not(:disabled)")?.focus(); } }, "second"); row.append(b); }
    box.append(o, say, row); open(box); if (at + 1 >= q.lines.length) { /* the chosen line is the last one: show() only adds the answer */ } row.firstChild.focus({ preventScroll: true }); };

  // 3. alone: type the answer. Help grows with every mistake, so nobody gets stuck
  const alone = (q, done, miss, head = "Your turn") => { const box = base(head, q), many = q.kind === "system" || q.kind === "solve", o = el("ol", undefined, "steps"), say = el("p", q.kind === "system" ? `Write ${q.unknown.replace(/\s*,\s*/, " first, then ")}, with a comma between them.` : q.kind === "solve" ? "If there are two answers, put a comma between them." : "Work it out on paper, then type the answer.", "tell"), form = el("form", undefined, "type"), inp = el("input"), unit = el("span", q.unit || ""), ok = el("button", "Check", "main"), pad = el("div", undefined, "sumpad"); let tries = 0, over = false;
    inp.type = "text"; inp.inputMode = "none"; inp.autocomplete = "off"; inp.setAttribute("aria-label", "Your answer"); inp.placeholder = "Your answer"; ok.type = "submit"; for (const k of ["keydown", "keyup"]) inp.addEventListener(k, (e) => { if (e.key !== "Escape") e.stopPropagation(); });
    const put = (t) => { const a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? a; if (t === "⌫") { const s = a === b ? Math.max(0, a - 1) : a; inp.value = inp.value.slice(0, s) + inp.value.slice(b); inp.setSelectionRange(s, s); } else { inp.value = inp.value.slice(0, a) + t + inp.value.slice(b); inp.setSelectionRange(a + t.length, a + t.length); } };
    for (const k of [..."1234567890", "−", ".", "/", "√", ",", "⌫"]) { const b = go(k, () => put(k), "key"); b.onpointerdown = (e) => e.preventDefault(); b.setAttribute("aria-label", k === "⌫" ? "Delete" : k); pad.append(b); }
    const end = (won) => { over = true; form.remove(); pad.remove(); none?.remove(); o.replaceChildren(...table(q).children); say.className = "tell " + (won ? "yes" : ""); say.textContent = won ? `Right! The answer is ${answer(q)}.` : `The answer is ${answer(q)}. Read the steps once. A sum like this will come back later.`; box.append(go("Go on", () => { close(); done(won && !tries); })); box.lastChild.focus({ preventScroll: true }); box.lastChild.scrollIntoView({ block: "nearest" }); };
    const bad = (t, count = true) => { say.className = "tell no"; say.textContent = t; if (!count) return; tries++; miss?.(); sound.no?.(); if (tries >= 4) return end(false); if (tries >= 2 && o.children.length < q.lines.length - 1) { o.append(line(q.lines[o.children.length], o.children.length + 1)); say.textContent = t + " Here is one more step to help you."; } };
    const mark = (v) => { if (over) return; const r = v ? judge(q, v) : ""; if (!v) return bad("Type a number, for example 12, −3, 0.5 or 1/2.", false); if (r === "right") { sound.found?.(); return end(true); } if (r === "part") return bad(q.kind === "system" ? "The first one is right. Now the second one too." : "That is one of them. There is another answer.", false); bad(r === "slip" ? q.slip.hint : tries ? "Not yet. Check each step again." : "Not quite. " + (q.slip?.hint || q.lines[0].why)); inp.select(); };
    form.append(inp, ...(q.unit ? [unit] : []), ok); form.onsubmit = (e) => { e.preventDefault(); mark(readAnswer(inp.value, many)); };
    const none = q.kind === "solve" ? go("There is no real answer", () => (q.values.length ? bad("There is an answer. Try again.") : (sound.found?.(), end(true))), "second") : null;
    box.append(o, say, form, pad, ...(none ? [none] : [])); open(box); inp.focus({ preventScroll: true }); };
  return { show, together, alone, table, answer };
}
