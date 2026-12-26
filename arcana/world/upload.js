// Files on the start screen: PDF, Word, PowerPoint, text or photos. The server turns each one into plain notes (server/reader.py).
const LIMIT = 25 * 1024 * 1024, ROOM = 1000000, MOST = 5, nap = (ms) => new Promise((r) => setTimeout(r, ms)), num = (n) => n.toLocaleString("en");
const el = (t, s, c) => { const e = document.createElement(t); if (s !== undefined) e.textContent = s; if (c) e.className = c; return e; };

export function makeUpload({ box, start, area, onchange }) {
  const list = box.querySelector("ul"), input = box.querySelector("input"), tell = box.querySelector(".tell"), files = []; let full = false;
  // the words of the chosen pages; pages are separated by a form feed
  const words = (f) => !f.text ? "" : f.choose ? f.text.split("\f").slice(f.from - 1, f.to).filter(Boolean).join("\n") : f.text.split("\f").filter(Boolean).join("\n");
  const U = { get reading() { return files.some((f) => f.state === "reading"); }, get any() { return files.some((f) => f.state === "ready"); }, notes: () => (files.some((f) => f.state === "ready") ? files.filter((f) => f.state === "ready").map(words) : [area.value.trim()]).filter(Boolean).join("\n\n") /* with a file, the file is the whole story: nothing else is needed or mixed in */,
    lock: (on) => { box.inert = on; }, stop: () => { for (const f of files) f.gone = true; } };

  const changed = () => { box.querySelector(".file b").textContent = files.length ? "Add another file" : "Choose a file"; const n = U.notes().length; tell.textContent = n > ROOM ? `That is more than one story can hold, so the last ${Math.max(1, Math.round((1 - ROOM / n) * 100))}% will be left out. Play the rest as a second story.` : full ? `You can add up to ${MOST} files.` : ""; onchange(); };
  function draw(f) {
    const li = f.li; li.className = f.state; f.name_.textContent = f.name; f.bar.hidden = f.state !== "reading"; f.bar.firstChild.style.width = `${Math.round((f.done || 0) * 100)}%`;
    f.info.textContent = f.state === "reading" ? f.say : f.state === "failed" ? f.error : `${f.pages ? `${num(f.pages)} ${f.pages === 1 ? "page" : "pages"}, ` : ""}${num(f.words)} words. ${f.note || ""}`;
    f.pick.hidden = !(f.state === "ready" && f.choose);
  }
  function add(file) {
    if (files.some((f) => f.name === file.name && f.size === file.size && f.state !== "failed")) return;
    for (const f of files.filter((f) => f.state === "failed")) drop(f);
    if (files.length >= MOST) { full = true; return changed(); }
    const f = { name: file.name, size: file.size, state: "reading", say: "Sending your file", done: 0.02, li: el("li"), name_: el("b"), info: el("span"), bar: el("div", undefined, "bar"), pick: el("div", undefined, "pages") };
    f.bar.append(el("i")); f.info.setAttribute("role", "status"); const x = el("button", "Remove", "x"); x.type = "button"; x.setAttribute("aria-label", `Remove ${file.name}`); x.onclick = () => { drop(f); changed(); (input.closest("label") || input).focus?.(); };
    const side = (t, key) => { const l = el("label", t + " "), i = el("input"); i.type = "number"; i.min = 1; i.inputMode = "numeric"; i.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); i.blur(); } }; i.onchange = () => { let v = Math.min(f.pages, Math.max(1, Math.round(+i.value) || (key === "from" ? 1 : f.pages))); f[key] = v; if (f.from > f.to) f[key === "from" ? "to" : "from"] = v; f.a.value = f.from; f.b.value = f.to; changed(); }; l.append(i); f.pick.append(l); return i; };
    f.a = side("Use pages", "from"); f.b = side("to", "to"); f.li.append(f.name_, x, f.info, f.bar, f.pick); list.append(f.li); files.push(f); draw(f); changed(); read(f, file);
  }
  const drop = (f) => { full = false; f.gone = true; f.li.remove(); const i = files.indexOf(f); if (i >= 0) files.splice(i, 1); };
  const fail = (f, error) => { Object.assign(f, { state: "failed", error }); };
  // a phone photo is far bigger than anyone needs to read it
  const shrink = async (file) => { const p = await createImageBitmap(file, { imageOrientation: "from-image" }), k = Math.min(1, 2200 / Math.max(p.width, p.height)), c = document.createElement("canvas"); c.width = p.width * k; c.height = p.height * k; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(p, 0, 0, c.width, c.height); p.close(); return new Promise((r) => c.toBlob(r, "image/jpeg", 0.86)); };
  const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = no; r.readAsDataURL(blob); });
  async function read(f, file) {
    try {
      let blob = file; const photo = file.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(file.name);
      if (!file.size) throw "This file is empty.";
      if (photo) { try { blob = await shrink(file); } catch { throw "I can't open this kind of picture. Save it as JPG or PNG and try again."; } }
      if (blob.size > LIMIT) throw "This file is bigger than 25 MB. Try a smaller one.";
      let data; try { data = await base64(blob); } catch { throw "This file couldn't be opened. Save it on this device first, then choose it again."; } if (f.gone) return;
      const ask = async (url, o) => { const a = await fetch(url, o), j = await a.json().catch(() => ({})); if (!a.ok) throw a.status < 500 && j.error ? j.error : new Error(a.status); return j; };
      let j; try { j = await ask("/api/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, data }) }); } catch (e) { throw typeof e === "string" ? e : "The file couldn't be sent. Check your connection and try again."; } data = null;
      for (let miss = 0; !f.gone && j.state === "reading";) { Object.assign(f, { say: j.say, done: j.done }); draw(f); await nap(350); try { j = await ask("/api/read/" + j.id); miss = 0; } catch (e) { if (typeof e === "string") throw e; if (++miss > 8) throw "I lost touch with the game server. Please choose the file again."; await nap(1500); } }
      if (f.gone) return; if (j.state === "failed") throw j.error; Object.assign(f, j);
      if (f.choose) { f.from = 1; f.to = f.pages; f.a.max = f.b.max = f.pages; f.a.value = 1; f.b.value = f.to; }
    } catch (e) { if (typeof e !== "string") console.error(e); fail(f, typeof e === "string" ? e : "This file couldn't be read. Try another copy, or paste the text instead."); }
    if (f.gone) return; draw(f); changed();
  }
  input.onchange = () => { for (const f of [...input.files]) add(f); input.value = ""; };
  // files can be dropped anywhere on the start screen; a missed drop must never replace the game with the file
  let deep = 0; const has = (e) => e.dataTransfer?.types.includes("Files"), open = () => !start.hidden && !box.inert;
  addEventListener("dragenter", (e) => { if (has(e) && open()) { deep++; start.classList.add("drop"); } }); addEventListener("dragleave", (e) => { if (has(e) && --deep <= 0) { deep = 0; start.classList.remove("drop"); } });
  addEventListener("dragover", (e) => { if (has(e)) e.preventDefault(); }); addEventListener("drop", (e) => { if (!has(e)) return; e.preventDefault(); deep = 0; start.classList.remove("drop"); if (open()) for (const f of [...e.dataTransfer.files]) add(f); });
  area.addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length && !e.clipboardData.getData("text")) { e.preventDefault(); f.forEach(add); } });   // a copied photo or file
  area.addEventListener("input", changed);
  return U;
}
