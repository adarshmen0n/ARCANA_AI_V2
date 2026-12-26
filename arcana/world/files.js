// Every big file of the world comes through here: downloaded once, all at the same time, tried again when the line drops.
const held = new Map(), here = new URL("./", import.meta.url), nap = (ms) => new Promise((r) => setTimeout(r, ms)); let all = 0, done = 0, tell = null;
const take = async (u, low) => { for (let i = 0; ; i++) { try { const r = await fetch(new URL(u, here), low ? { priority: "low" } : {}); if (!r.ok) throw new Error(`Could not load ${u} (${r.status})`); return await r.blob(); } catch (e) { if (i >= 3) throw e; await nap(700 * 2 ** i); } } };
export const blob = (u) => { if (!held.has(u)) { all++; const p = take(u).then((b) => { done++; tell?.(done / all); return b; }); p.catch(() => {}); held.set(u, p); } return held.get(u); };
export const onpart = (f) => { tell = f; };
export const json = async (u) => JSON.parse(await (await blob(u)).text());
// .pak: a zipped file (tools/world/shrink.py)
export const pak = async (u) => new Response((await blob(u)).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
// a person: the numbers were sorted by byte so they zip well, here they go back in order
export const person = async (u) => { const b = await pak(u), d = new DataView(b), n = d.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n))); for (const v of j.bufferViews) { const w = v.extras?.w; if (!w) continue; const x = new Uint8Array(b, 28 + n + (v.byteOffset || 0), v.byteLength), s = x.slice(), c = x.length / w; for (let k = 0; k < w; k++) for (let i = 0, o = k * c; i < c; i++) x[i * w + k] = s[o + i]; } return b; };
export const picture = async (u) => { const a = URL.createObjectURL(await blob(u)); try { const i = new Image(); i.src = a; await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(a), 5000); } };
// ---- which files a world needs ----
const maps = (l) => l.flatMap((n) => ["_c", "_n", "_r"].map((k) => `tex/${n}${k}.webp`)); export const WILD = ["forest", "grass", "gravel", "cliff", "snow"], TOWN = ["asphalt", "paving", "brick", "plaster", "limestone", "roof"];
const LAND = () => [...maps(WILD), ...["bark_c", "bark_n", "leaves_c", "leaves_n", "water_n", "cloud"].map((n) => `tex/${n}.webp`)], FOLK = (LOW) => ["models/people.json", "models/people.pak", "tex/people.webp", "models/motion.json", "models/fight.json", "models/rest.json", "models/people/list.json", ...(LOW ? [0, 3].flatMap((c) => [`models/people/${c}.pak`, `models/people/${c}.webp`]) : [0, 1, 2, 3, 4, 5, 6, 7].flatMap((c) => [`models/people/${c}.pak`, `models/people/${c}.webp`, `models/people/${c}_n.webp`]))];
export const heroFile = (who, role) => role && role !== "ranger" ? `models/${who}_${role}.pak` : who === "woman" ? "models/heroine.pak" : "models/hero.pak";
// at the start of the world: ask for everything at once, the person first
export const begin = ({ city, who, role, LOW }) => { for (const u of [heroFile(who, role), ...LAND(), ...(city ? maps(TOWN) : ["tex/cloth_n.webp"]), ...FOLK(LOW)]) blob(u); };
// in the main menu: quietly fetch the files every world needs into the browser's memory, a few at a time, while the player chooses notes
let list = [], busy = 0, seen = new Set(); const next = () => { while (busy < 4 && list.length) { busy++; take(list.shift(), true).catch(() => {}).finally(() => { busy--; next(); }); } };
export const early = (extra) => { if (navigator.connection?.saveData) return; const LOW = matchMedia("(pointer:coarse)").matches, l = extra ? [heroFile(extra.who, extra.role), ...(extra.city ? maps(TOWN) : ["tex/cloth_n.webp"])] : [...LAND(), ...FOLK(LOW)], fresh = l.filter((u) => !seen.has(u)); fresh.forEach((u) => seen.add(u)); list = extra ? [...fresh, ...list] : [...list, ...fresh]; next(); };
