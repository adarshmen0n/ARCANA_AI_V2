// Old-time clothes for the history worlds. Each history topic has an era; everybody in that world, the player too, is dressed for it.
// A robe, skirt or coat is a real shape made to fit each body and moved by its legs; the cloth is painted; hats and veils sit on the head.
import * as THREE from "three";
import { solid } from "./city.js";
// 1 Egypt, 2 Indus Valley, 3 Greece, 4 Rome, 5 Middle Ages, 6 Indian kingdoms, 7 India's freedom struggle, 8 Industrial Revolution, 9 the World Wars
const ERAS = { "egyptian-civilization": 1, "indus-valley": 2, "greek-civilization": 3, "ancient-civilizations": 3, "roman-empire": 4, "medieval-period": 5, "indian-kingdoms": 6, "freedom-struggle": 7, "industrial-revolution": 8, "world-wars": 9 };
export const eraOf = (theme) => ERAS[theme?.id] || 0;
// which ready-made player the clothes are put on: the plain one, the suit or the long coat
export const eraBody = (era, role) => (!era ? role : era === 9 ? "detective" : era === 8 ? "business" : null);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// hem: where the cloth ends (0 = ground, 1 = top of the head), wide: how much wider it gets, folds and how deep, gap: open at the front
const CUT = { 1: [{ hem: 0.25, wide: 0.02, folds: 14, deep: 0.03 }, { hem: 0.06, wide: 0.012, folds: 12, deep: 0.025 }], 2: [{ hem: 0.2, wide: 0.015, folds: 11, deep: 0.05 }, { hem: 0.1, wide: 0.03, folds: 13, deep: 0.05 }], 3: [{ hem: 0.25, wide: 0.03, folds: 16, deep: 0.07 }, { hem: 0.05, wide: 0.035, folds: 18, deep: 0.07 }], 4: [{ hem: 0.27, wide: 0.03, folds: 13, deep: 0.05 }, { hem: 0.05, wide: 0.035, folds: 16, deep: 0.06 }], 5: [{ hem: 0.33, wide: 0.035, folds: 10, deep: 0.05 }, { hem: 0.04, wide: 0.075, folds: 13, deep: 0.06 }], 6: [{ hem: 0.2, wide: 0.075, folds: 17, deep: 0.06 }, { hem: 0.04, wide: 0.085, folds: 19, deep: 0.06 }], 7: [{ hem: 0.1, wide: 0.02, folds: 12, deep: 0.07 }, { hem: 0.045, wide: 0.03, folds: 15, deep: 0.06 }], 8: [{ hem: 0.4, wide: 0.02, folds: 5, deep: 0.02, gap: 0.55 }, { hem: 0.035, wide: 0.1, folds: 15, deep: 0.05 }], 9: [null, { hem: 0.26, wide: 0.035, folds: 9, deep: 0.05 }] };
const TOP = 0.605;
// ---- the shape: rings round the body from the waist to the hem ----
// pts: [x,y,z,...] of the body and its clothes at rest, J: name -> place of each joint, h: height. Gives position, normal, [bone names], [weights]
function skirt(pts, J, h, c, seg, rows) {
  const cx = J.Hips.x, cz = J.Hips.z, prof = []; let A = 0, F = 0, B = 0;
  for (let j = 0; j <= rows; j++) { const t = j / rows, y = h * (TOP + (c.hem - TOP) * t); let a = 0, f = 0, b = 0; for (let i = 0; i < pts.length; i += 3) { if (Math.abs(pts[i + 1] - y) > h * 0.022 || Math.abs(pts[i] - cx) > h * (y < h * 0.42 ? 0.24 : 0.118) || pts[i + 1] < h * 0.07) continue; a = Math.max(a, Math.abs(pts[i] - cx)); f = Math.max(f, pts[i + 2] - cz); b = Math.max(b, cz - pts[i + 2]); } A = Math.max(A, a); F = Math.max(F, f); B = Math.max(B, b); const m = h * (0.006 + 0.012 * ss(0, 0.25, t) + c.wide * t); prof.push([y, A + m, F + m, B + m]); }
  const at = (u, j) => { const t = j / rows, g = c.gap || 0, th = Math.PI / 2 + g + u * (Math.PI * 2 - 2 * g), [y, a, f, b] = prof[j], s = Math.sin(th), k = 1 + c.deep * ss(0.05, 0.6, t) * (Math.sin(th * c.folds + Math.sin(th * 3) * 1.3) + 0.35 * Math.sin(th * c.folds * 2.3 + 2)), q = 0.86, sg = (v) => Math.sign(v) * Math.abs(v) ** q; return V(cx + a * sg(Math.cos(th)) * k, y + (j === rows ? h * 0.006 * Math.sin(th * 5) : 0), cz + (s > 0 ? f : b) * sg(s) * k); };
  const P = [], N = [], K = [], W = [], yH = J.LeftUpLeg.y, yK = J.LeftLeg.y, I = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) { const u = i / seg, p = at(u, j), e = 0.4 / seg, du = at(Math.min(1, u + e), j).sub(at(Math.max(0, u - e), j)), dv = at(u, Math.min(rows, j + 1)).sub(at(u, Math.max(0, j - 1))), n = dv.cross(du).normalize(); if (n.x * (p.x - cx) + n.z * (p.z - cz) < 0) n.negate(); P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z);
    const L = ss(TOP * h, yH - 0.09 * h, p.y), low = (c.hem > 0.15 ? 0.4 : 0.92) * ss(yK + 0.05 * h, yK - 0.1 * h, p.y), s = ss(-0.06 * h, 0.06 * h, p.x - cx); if (low > 0) { K.push(["LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg"]); W.push([s * (1 - low), (1 - s) * (1 - low), s * low, (1 - s) * low]); } else { K.push(["LeftUpLeg", "RightUpLeg", "Hips", "Hips"]); W.push([s * L, (1 - s) * L, 1 - L, 0]); }
    if (i && j) { const a = j * (seg + 1) + i, b = a - seg - 1; I.push(a, b, a - 1, b, b - 1, a - 1); } }
  return { P, N, K, W, I };
}
// ---- hats, turbans, veils. 0,0,0 is the top of the neck, the head is about 23 cm above it. DYE and DYE2 take the colours of the clothes ----
const DYE = 0xff00ff, DYE2 = 0x00ffff, Z = 0.012;
const sheet = (f, nu, nv) => { const g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(uv.getX(i), 1 - uv.getY(i))); g.computeVertexNormals(); return g; };
const cap = (s, c, r = 0.114, cut = 1.5, y = 0.126, sy = 1, sz = 1.12) => s.add(new THREE.SphereGeometry(r, 22, 10, 0, 6.2832, 0, cut).scale(0.92, sy, sz), c, 0, y, Z);
const brim = (s, r0, r1, c, y, th = 0.012, tilt = 0) => s.add(new THREE.CylinderGeometry(r0, r1, th, 28, 1).scale(0.94, 1, 1.1), c, 0, y, Z, tilt);
const band = (s, c, y = 0.158, r = 0.104, t = 0.009) => s.add(new THREE.TorusGeometry(r, t, 6, 28).scale(0.92, 1.1, 1), c, 0, y, Z, 1.5708 + 0.1);
// cloth hanging from the head to the shoulders, open for the face
const drape = (s, c, { open = 0.95, to = -0.13, out = 0.05, from = 0.17 } = {}) => s.add(sheet((u, v) => { const a = Math.PI / 2 + open + u * (Math.PI * 2 - 2 * open), y = from + (to - from) * v, k = 1 + 0.035 * v * Math.sin(a * 9), rx = (0.103 + out * v * v) * k, rz = (0.121 + out * 0.7 * v * v) * k; return [Math.cos(a) * rx, y, Z + Math.sin(a) * rz - 0.02 * v]; }, 30, 7), c);
const veil = (s, c, o) => { cap(s, c, 0.115, 1.25, 0.128, 1.0, 1.12); drape(s, c, { from: 0.166, ...o }); };
const turban = (s, c, big = 1, jewel = 0) => { cap(s, c, 0.104, 1.4, 0.15, 0.9); for (let i = 0; i < 5; i++) { const q = i - 2; s.add(new THREE.TorusGeometry(0.092 * big - Math.abs(q) * 0.004, 0.026 * big, 8, 28).scale(0.95, 1.12, 1), c, 0, 0.165 + i * 0.012 * big, Z - 0.004, 1.5708 + q * 0.13, 0, 0); s.add(new THREE.TorusGeometry(0.093 * big, 0.023 * big, 8, 28).scale(0.95, 1.12, 1), c, 0, 0.172 + i * 0.009 * big, Z, 1.5708 - 0.1, q * 0.2, 0); } if (jewel) { s.add(new THREE.OctahedronGeometry(0.018), 0xd9a441, 0, 0.2, 0.142); s.box(0.007, 0.075, 0.01, 0xf0e6d0, 0, 0.255, 0.13, 0.25); } };
const wig = (s, long) => { cap(s, 0x0d0b0a, 0.119, 1.35, 0.124, 1.02, 1.12); s.add(sheet((u, v) => { const a = Math.PI / 2 + 0.98 + u * (Math.PI * 2 - 1.96), k = 1 + 0.02 * Math.sin(a * 34); return [Math.cos(a) * (0.108 + 0.016 * v) * k, 0.165 - long * v, Z + Math.sin(a) * (0.124 + 0.004 * v) * k]; }, 60, 4), 0x0d0b0a); };
// a band or a wreath leaves the hair free; all the others cover it
const free = (f) => Object.assign(f, { free: true });
// a hat with a brim: the hair under it stays
const over = (f) => Object.assign(f, { over: true });
const HATS = {
  1: [[(s) => { cap(s, 0xece2c6, 0.116, 1.4); drape(s, 0xece2c6, { open: 0.85, to: -0.05, out: 0.055 }); for (const x of [-1, 1]) s.add(sheet((u, v) => { const a = Math.PI / 2 + x * (0.72 + 0.4 * u), r = 1 + 0.02 * Math.sin(u * 15) + 0.05 * v; return [Math.cos(a) * 0.112 * r, 0.06 - 0.2 * v, Z + Math.sin(a) * 0.118 * r + 0.012 * v]; }, 12, 6), 0xece2c6); band(s, 0x1f6d78, 0.17, 0.107); }, (s) => { wig(s, 0.13); band(s, 0xc9963a, 0.172, 0.109, 0.006); }], [(s) => { wig(s, 0.26); band(s, 0xc9963a, 0.172, 0.11, 0.007); s.ball(0.012, 0x1f7d86, 0, 0.166, 0.139); }, (s) => { wig(s, 0.21); band(s, 0xa8322a, 0.172, 0.11, 0.007); }]],
  2: [[free((s) => { band(s, 0xb98a3a, 0.165, 0.106, 0.007); s.cyl(0.017, 0.017, 0.008, 0xd9b25a, 0, 0.16, 0.13, 1.5708); }), (s) => turban(s, DYE2, 0.94)], [(s) => veil(s, DYE2, { open: 1.0, to: -0.16 }), free((s) => { band(s, 0xb98a3a, 0.165, 0.108, 0.007); })]],
  3: [[over((s) => { cap(s, 0xb48a52, 0.112, 1.45, 0.14, 0.8); brim(s, 0.11, 0.215, 0xc29a60, 0.152, 0.018); }), free((s) => { band(s, 0x5d7a34, 0.166, 0.107, 0.007); for (let i = 0; i < 18; i++) { const a = 0.35 + (i / 17) * 5.6 + 1.57 - 0.17; s.add(new THREE.SphereGeometry(0.018, 6, 4).scale(1, 0.45, 0.5), i % 2 ? 0x5d7a34 : 0x76924a, Math.cos(a) * 0.104, 0.168 + (i % 2) * 0.012, Z + Math.sin(a) * 0.123, 0, -a, 0.6); } }), null], [free((s) => { band(s, DYE2, 0.172, 0.109); band(s, DYE2, 0.19, 0.105); }), (s) => veil(s, 0xd8ccb0, { to: -0.18, out: 0.07 })]],
  4: [[free((s) => { band(s, 0x5d7a34, 0.166, 0.107, 0.006); for (let i = 0; i < 18; i++) { const a = 1.9 + (i / 17) * 5.6; s.add(new THREE.SphereGeometry(0.019, 6, 4).scale(1, 0.45, 0.5), i % 2 ? 0x6f7f34 : 0x8d9a4a, Math.cos(a) * 0.104, 0.168 + (i % 2) * 0.012, Z + Math.sin(a) * 0.123, 0, -a, 0.6); } }), null, null], [(s) => veil(s, DYE2, { to: -0.2, out: 0.07 }), free((s) => { band(s, 0xc9963a, 0.172, 0.109, 0.007); })]],
  5: [[(s) => { cap(s, DYE2, 0.117, 1.45); drape(s, DYE2, { open: 0.8, to: -0.12, out: 0.075 }); s.add(new THREE.ConeGeometry(0.05, 0.16, 12), DYE2, 0, 0.2, -0.13, -1.9); }, over((s) => { cap(s, 0x5b3a22, 0.117, 1.35, 0.15, 0.85); s.add(new THREE.TorusGeometry(0.106, 0.018, 8, 26).scale(0.92, 1.1, 1), 0x4a2e1a, 0, 0.158, Z, 1.6); s.box(0.012, 0.11, 0.004, 0xe9e2cf, 0.1, 0.215, 0.0, -0.5, 0, -0.25); }), (s) => { cap(s, 0xe4dcc8, 0.113, 1.75, 0.122, 1.02); for (const x of [-1, 1]) s.box(0.01, 0.1, 0.03, 0xe4dcc8, x * 0.09, 0.06, 0.03); }], [(s) => { veil(s, 0xece5d4, { open: 0.72, to: -0.12 }); band(s, DYE, 0.182, 0.109, 0.006); }, (s) => { veil(s, DYE2, { open: 0.85, to: -0.15 }); }]],
  6: [[(s) => turban(s, DYE2, 1.05, 1), (s) => turban(s, DYE, 1.0, 0), (s) => turban(s, DYE2, 0.96, 0)], [(s) => { veil(s, DYE2, { open: 1.0, to: -0.2, out: 0.075, from: 0.17 }); s.ball(0.009, 0xe0b04a, 0, 0.176, 0.136); }]],
  7: [[(s) => turban(s, 0xe9e0c8, 1.0), (s) => turban(s, DYE2, 0.98), null], [(s) => veil(s, DYE, { open: 1.0, to: -0.17, out: 0.07 }), null]],
  8: [[over((s) => { s.add(new THREE.SphereGeometry(0.132, 24, 12).scale(0.95, 0.44, 1.15), 0x3a352c, 0, 0.196, Z - 0.004, 0.1); cap(s, 0x3a352c, 0.125, 0.9, 0.128, 0.75, 1.16); s.add(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 22, 1, false, -1.3, 2.6).scale(0.9, 1, 1), 0x2b2720, 0, 0.17, 0.062, 0.16); }), over((s) => { s.add(new THREE.CylinderGeometry(0.108, 0.103, 0.16, 28).scale(0.94, 1, 1.12), 0x16130f, 0, 0.245, Z); brim(s, 0.152, 0.158, 0x16130f, 0.168, 0.012); s.add(new THREE.CylinderGeometry(0.106, 0.106, 0.03, 28).scale(0.94, 1, 1.12), 0x322a22, 0, 0.188, Z); }), over((s) => { cap(s, 0x1b1612, 0.112, 1.5, 0.166, 0.95); brim(s, 0.15, 0.142, 0x1b1612, 0.168, 0.014); s.add(new THREE.CylinderGeometry(0.108, 0.108, 0.02, 28).scale(0.94, 1, 1.12), 0x322a22, 0, 0.184, Z); })], [(s) => { cap(s, DYE2, 0.119, 1.5, 0.126, 1.02); s.add(sheet((u, v) => { const a = -0.5 + u * (Math.PI + 1), k = 1 + 0.2 * v * v; return [Math.cos(a) * 0.108 * k, 0.108 + Math.sin(a) * 0.12 * k, -0.02 + 0.15 * v]; }, 24, 3), DYE2); band(s, 0xd8cbb0, 0.15, 0.116, 0.006); }, (s) => veil(s, DYE2, { open: 0.95, to: -0.08 }), null]],
  9: [[over((s) => { s.add(new THREE.SphereGeometry(0.13, 24, 12).scale(0.95, 0.44, 1.15), DYE, 0, 0.196, Z - 0.004, 0.1); cap(s, DYE, 0.121, 0.9, 0.128, 0.75, 1.16); s.add(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 22, 1, false, -1.3, 2.6).scale(0.9, 1, 1), DYE, 0, 0.17, 0.062, 0.16); }), over((s) => { s.add(new THREE.CylinderGeometry(0.09, 0.106, 0.1, 26).scale(0.9, 1, 1.12), 0x4a4034, 0, 0.218, Z); brim(s, 0.16, 0.168, 0x4a4034, 0.17, 0.01, 0.04); s.add(new THREE.CylinderGeometry(0.108, 0.108, 0.024, 26).scale(0.93, 1, 1.12), 0x1c1712, 0, 0.184, Z); }), null], [(s) => { cap(s, DYE2, 0.117, 1.5, 0.126, 1.02); drape(s, DYE2, { open: 1.0, to: -0.05, out: 0.02 }); s.box(0.05, 0.03, 0.03, DYE2, 0, -0.005, 0.1); }, over((s) => { cap(s, DYE, 0.117, 1.5, 0.138, 0.9); brim(s, 0.118, 0.148, DYE, 0.15, 0.03, 0.08); band(s, DYE2, 0.166, 0.112, 0.01); }), null]],
};
const mask = (s) => s.add(sheet((u, v) => { const a = -0.25 + u * (Math.PI + 0.5), f = Math.max(0, Math.sin(a)), k = 1 - 0.1 * v; return [Math.cos(a) * 0.1 * k, 0.05 + 0.022 * f * f - (0.075 + 0.015 * f) * v, Z + Math.sin(a) * (0.13 + 0.008 * f) * k]; }, 26, 5), 0x2a211a);
// ---- everything one body wears, ready to be joined to its mesh. gc = colour and what it is: 1 robe, 2.. = hat number, 50 = scarf over the face ----
export function wear(era, fem, pts, J, h, far = 0, me = false) {
  const only = me ? ME[era][fem].hat : -1, o = { P: [], N: [], K: [], W: [], G: [], I: [] }, c = CUT[era][fem], add = (q, g) => { const n = o.P.length / 3; o.P.push(...q.P); o.N.push(...q.N); o.K.push(...q.K); o.W.push(...q.W); o.I.push(...q.I.map((i) => i + n)); for (let i = 0; i < q.P.length / 3; i++) o.G.push(...g(i)); };
  if (c) add(skirt(pts, J, h, c, far ? 22 : 64, far ? 5 : 12), () => [1, 1, 1, 1]);
  const k = (h - J.Head.y) / 0.23; let brow = 0; for (let i = 0; i < pts.length; i += 3) { const y = (pts[i + 1] - J.Head.y) / k; if (y > 0.145 && y < 0.18 && Math.abs(pts[i] - J.Head.x) < 0.03) brow = Math.max(brow, (pts[i + 2] - J.Head.z) / k); } const fit = Math.min(1.25, Math.max(1, (brow + 0.009) / 0.125)); /* a high forehead gets a longer hat */
  const hat = (f, code) => { const s = solid(); f(s); const g = s.geo(), p = g.attributes.position.array, t = g.attributes.tint.array, n = p.length / 3, w = f.free ? 1.09 : 1, P = new Array(n * 3); for (let i = 0; i < n; i++) { P[i * 3] = J.Head.x + p[i * 3] * k * w; P[i * 3 + 1] = J.Head.y + p[i * 3 + 1] * k; P[i * 3 + 2] = J.Head.z + p[i * 3 + 2] * k * w * (p[i * 3 + 2] > 0 ? fit : 1); } add({ P, N: Array.from(g.attributes.normal.array), K: Array.from({ length: n }, () => ["Head", "Head", "Head", "Head"]), W: Array.from({ length: n }, () => [1, 0, 0, 0]), I: Array.from({ length: n }, (_, i) => i) }, (i) => [t[i * 4], t[i * 4 + 1], t[i * 4 + 2], code]); };
  HATS[era][fem].forEach((f, i) => f && (only < 0 || only === i) && hat(f, 2 + i)); if (only < 0) hat(mask, 50); return o;
}
// ---- the paint. q = place on the body, 1 = as tall as the person. part: 0 skin, 1 and 2 clothes, 3 hair, 4 shoes ----
// the sun-brown skin of Egypt and India: how much a pale face has to change
const TONE = new THREE.Color(0xb27f58).toArray(), tan = (era, s) => ([1, 2, 6, 7].includes(era) && s[1] > 0.2 ? TONE.map((x, i) => (x / s[i]) * (0.92 + 0.5 * (s[2] - 0.2))) : [1, 1, 1]);
// ---- the player: the same clothes on the detailed model ----
export function dressHero(g, who, era) {
  const fem = who === "woman" ? 1 : 0, all = []; g.traverse((o) => o.isMesh && all.push(o)); const id = (o) => o.material.name + " " + o.name, body = all.find((o) => o.isSkinnedMesh && /body/i.test(o.material.name)), suit = all.find((o) => o.isSkinnedMesh && /suit/i.test(id(o))); if (!body || !suit) return;
  for (const o of all) if (/^(canvas|roll|strap|brass|coat|belt|card|cardhead|lanyard|plastic|ringlight|helmet|lamp|rubber|steel)$|fedora/i.test(o.material.name)) o.visible = false;
  const J = {}, m4 = new THREE.Matrix4(); body.skeleton.bones.forEach((b, i) => (J[b.name.replace("mixamorig", "").replace(":", "")] = V().setFromMatrixPosition(m4.copy(body.skeleton.boneInverses[i]).invert()).applyMatrix4(m4.copy(body.bindMatrix).invert())));
  const pts = [], read = (o, f) => { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) f(p.getX(i), p.getY(i), p.getZ(i), i); }; let h = 0; for (const o of [body, suit]) read(o, (x, y, z) => { pts.push(x, y, z); h = Math.max(h, y); });
  // the colour of the skin of the arms
  let skin = [0.4, 0.24, 0.17]; try { const im = body.material.map.image, c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d"); x.drawImage(im, 0, 0, 512, 512); const D = x.getImageData(0, 0, 512, 512).data, uv = body.geometry.attributes.uv, a = []; read(body, (X, Y, Z_, i) => { if (Y < h * 0.82 && Math.abs(X) > h * 0.12) { const o = (Math.min(511, (uv.getY(i) * 512) | 0) * 512 + Math.min(511, (uv.getX(i) * 512) | 0)) * 4; a.push([D[o], D[o + 1], D[o + 2]]); } }); a.sort((p, q) => p[1] - q[1]); const q = a[a.length >> 1]; if (q) skin = new THREE.Color().setRGB(q[0] / 255, q[1] / 255, q[2] / 255, THREE.SRGBColorSpace).toArray(); } catch {}
  body.material.color.setRGB(...tan(era, skin));
  const defs = eraDefs(era, fem, J, h, skin, true), paint = (m, part, extra) => { const old = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + "era" + era + who + part + extra; m.onBeforeCompile = (s) => { old?.(s); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + defs + ERA_BODY + "varying vec3 vQ; varying vec4 vG;" + (extra ? "attribute vec4 gc;" : "")).replace("#include <begin_vertex>", `vec3 transformed=slim(position,${part}.); vQ=position/ERAH; vG=${extra ? "gc" : "vec4(0.)"};`); s.fragmentShader = s.fragmentShader.replace("void main() {", defs + "varying vec3 vQ; varying vec4 vG;" + ERA_PAINT + "\nvoid main() {").replace("#include <map_fragment>", `#include <map_fragment>\ndiffuseColor.rgb=dress(1.,${part}.,vQ,diffuseColor.rgb,vG,(hatOn(1.)?1.:0.)+(robe(1.)?2.:0.)+(brimOn(1.)?4.:0.));`); }; m.needsUpdate = true; };
  for (const o of all) { const n = id(o); if (!o.visible) continue; if (/short0|ponytail|bob0|braid|long0/i.test(n)) paint(o.material, 3, ""); else if (/shoes|boots/i.test(n)) paint(o.material, 4, ""); else if (/suit/i.test(n)) paint(o.material, 1, ""); }
  const w = wear(era, fem, pts, J, h, 0, true), n = w.P.length / 3, geo = new THREE.BufferGeometry(), at = suit.skeleton.bones.map((b) => b.name.replace("mixamorig", "").replace(":", "")); geo.setAttribute("position", new THREE.Float32BufferAttribute(w.P, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(w.N, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2)); geo.setAttribute("gc", new THREE.Float32BufferAttribute(w.G, 4)); geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(w.K.flatMap((q) => q.map((k) => at.indexOf(k))), 4)); geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(w.W.flat(), 4)); geo.setIndex(w.I);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.88, side: THREE.DoubleSide }); m.name = "eracloth"; const base = suit.material; m.onBeforeCompile = base.eraBase; m.customProgramCacheKey = () => "eracloth"; paint(m, 9, "x"); const o = new THREE.SkinnedMesh(geo, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; suit.parent.add(o); o.position.copy(suit.position); o.quaternion.copy(suit.quaternion); o.scale.copy(suit.scale); o.bind(suit.skeleton, suit.bindMatrix);
}
const f4 = (x) => Number(x).toFixed(4), v3 = (a) => `vec3(${a.map(f4)})`;
// the player: a fixed hat and fixed colours (numbers of the list in dye, then a switch for extras such as a sash)
const ME = { 1: [{ hat: 0, a: 0.75, b: 0.1, x: 0.2 }, { hat: 0, a: 0.95, b: 0.1, x: 0.2 }], 2: [{ hat: 0, a: 0.1, b: 0.4, x: 0.6 }, { hat: 0, a: 0.4, b: 0.1, x: 0.6 }], 3: [{ hat: 1, a: 0.1, b: 0.6, x: 0.8 }, { hat: 0, a: 0.1, b: 0.6, x: 0.8 }], 4: [{ hat: 0, a: 0.4, b: 0.1, x: 0.3 }, { hat: 1, a: 0.1, b: 0.4, x: 0.8 }], 5: [{ hat: 1, a: 0.05, b: 0.25, x: 0.5 }, { hat: 0, a: 0.4, b: 0.1, x: 0.5 }], 6: [{ hat: 0, a: 0.4, b: 0.05, x: 0.5 }, { hat: 0, a: 0.05, b: 0.25, x: 0.5 }], 7: [{ hat: 0, a: 0.1, b: 0.1, x: 0.8 }, { hat: 0, a: 0.4, b: 0.25, x: 0.5 }], 8: [{ hat: 0, a: 0.25, b: 0.75, x: 0.7 }, { hat: 0, a: 0.4, b: 0.9, x: 0.6 }] };
export const eraDefs = (era, fem, J, h, skin, me = false) => { const c = CUT[era][fem], hat = me ? ME[era][fem].hat : -1, a = [J.LeftUpLeg, J.LeftLeg, J.LeftFoot].map((p) => `vec3(${f4(p.x)},${f4(p.y)},${f4(p.z)})`); return `
#define RA ${me ? f4(ME[era][fem].a) : "eh(ID)"}
#define RB ${me ? f4(ME[era][fem].b) : "eh(ID+3.7)"}
#define RX ${me ? f4(ME[era][fem].x) : "eh(ID+5.1)"}
#define RD ${me && era === 8 && !fem ? "0.62" : "1.0"}
#define ERA ${era}
#define FEM ${fem}
#define HEM ${f4(c ? c.hem : 0)}
#define ERAH ${f4(h)}
const vec3 SKIN=${v3(skin.map((x, i) => x * tan(era, skin)[i]))}, TAN=${v3(tan(era, skin))}; const vec3 EL0=${a[0]}, EL1=${a[1]}, EL2=${a[2]};
float eh(float n){ return fract(sin(n*12.9898)*43758.5453); }
int hatOf(float k){ ${hat >= 0 ? `return ${hat};` : `return int(eh(abs(k)+2.)*${f4(HATS[era][fem].length)});`} }
bool hatOn(float k){ int i=hatOf(k); return ${HATS[era][fem].map((f, i) => (f && !f.free && !f.over ? `i==${i}` : "")).filter(Boolean).join("||") || "false"}; }
bool brimOn(float k){ int i=hatOf(k); return ${HATS[era][fem].map((f, i) => (f?.over ? `i==${i}` : "")).filter(Boolean).join("||") || "false"}; }
bool robe(float k){ return ${era === 8 && !fem ? (hat >= 0 ? "true" : "eh(abs(k)+3.)>.45") : c ? "true" : "false"}; }
`; };
// in the vertex shader: what is not worn folds away to nothing; trousers under a robe become legs
export const ERA_BODY = /* glsl */`
bool worn(vec4 g,float k){ return g.w<.5||(g.w<1.5?robe(k):g.w>49.?k<-.5:abs(g.w-2.-float(hatOf(k)))<.1); }
vec3 slim(vec3 p,float part){
#if ERA<8 || FEM==1
  if(part>.5&&part<2.5&&p.y<.56*ERAH&&(abs(p.x)<.125*ERAH||p.y<.42*ERAH)){ vec3 a=p.y>EL1.y?mix(EL1,EL0,clamp((p.y-EL1.y)/(EL0.y-EL1.y),0.,1.)):mix(EL2,EL1,clamp((p.y-EL2.y)/(EL1.y-EL2.y),0.,1.)); a.x*=sign(p.x); float k=smoothstep(.56,.47,p.y/ERAH); float w=ERA==5&&FEM==0?.80:mix(.74,.66,smoothstep(.12,.05,p.y/ERAH)); p.xz=mix(p.xz,mix(a.xz,p.xz,w),k); }
#endif
  return p; }`;
export const ERA_PAINT = /* glsl */`
float eo(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); float s=0.; for(int k=0;k<8;k++){ vec3 o=vec3(float(k&1),float((k>>1)&1),float((k>>2)&1)); vec3 w=mix(1.-f,f,o); s+=w.x*w.y*w.z*fract(sin(dot(i+o,vec3(127.1,311.7,74.7)))*43758.5453); } return s; }
vec3 dye(float h){ int i=int(h*5.99);
#if ERA==1
  return i<4?vec3(.62,.56,.43):i<5?vec3(.52,.44,.30):vec3(.66,.61,.50);
#elif ERA==2
  return i<1?vec3(.34,.07,.035):i<2?vec3(.50,.26,.07):i<3?vec3(.55,.47,.33):i<4?vec3(.05,.09,.20):i<5?vec3(.40,.16,.06):vec3(.48,.39,.25);
#elif ERA==3
  return i<2?vec3(.62,.57,.47):i<3?vec3(.50,.28,.08):i<4?vec3(.10,.19,.34):i<5?vec3(.34,.08,.06):vec3(.24,.29,.14);
#elif ERA==4
  return i<2?vec3(.58,.51,.39):i<3?vec3(.36,.055,.04):i<4?vec3(.46,.30,.13):i<5?vec3(.60,.56,.48):vec3(.20,.22,.12);
#elif ERA==5
  return i<1?vec3(.065,.11,.05):i<2?vec3(.17,.09,.045):i<3?vec3(.055,.08,.135):i<4?vec3(.26,.055,.035):i<5?vec3(.27,.20,.10):vec3(.13,.12,.10);
#elif ERA==6
  return i<1?vec3(.33,.035,.04):i<2?vec3(.47,.22,.035):i<3?vec3(.035,.15,.125):i<4?vec3(.17,.035,.11):i<5?vec3(.045,.065,.19):vec3(.55,.47,.34);
#elif ERA==7 && FEM==0
  return i<4?vec3(.62,.58,.48):i<5?vec3(.52,.44,.30):vec3(.44,.25,.10);
#elif ERA==7
  return i<1?vec3(.60,.55,.45):i<2?vec3(.38,.05,.04):i<3?vec3(.52,.28,.03):i<4?vec3(.03,.15,.10):i<5?vec3(.05,.07,.22):vec3(.30,.05,.16);
#elif ERA==8
  return i<1?vec3(.055,.045,.04):i<2?vec3(.10,.055,.03):i<3?vec3(.035,.045,.075):i<4?vec3(.09,.09,.085):i<5?vec3(.10,.03,.03):vec3(.05,.065,.045);
#elif FEM==0
  return i<1?vec3(.10,.085,.07):i<2?vec3(.14,.095,.055):i<3?vec3(.07,.08,.10):i<4?vec3(.12,.12,.115):i<5?vec3(.05,.05,.055):vec3(.16,.13,.09);
#else
  return i<1?vec3(.06,.12,.24):i<2?vec3(.32,.06,.06):i<3?vec3(.08,.20,.12):i<4?vec3(.45,.36,.22):i<5?vec3(.13,.075,.075):vec3(.30,.19,.08);
#endif
}
// k: a number of this person (below zero: one of the crew that wants to stop you), g: what kind of extra piece this is
vec3 dress(float k,float part,vec3 q,vec3 c,vec4 g,float on){ bool HAT=mod(on,2.)>.5, ROBE=mod(on,4.)>1.5, BRIM=on>3.5;
  float ID=abs(k); bool foe=k<-.5, rb=g.w>.5&&g.w<1.5, front=q.z>0.; vec3 A=dye(RA), B=dye(RB); if(dot(abs(A-B),vec3(1.))<.05) B=dye(fract(RB+.42)); float x=abs(q.x), h1=RX; vec3 GOLD=vec3(.50,.29,.055), LEATHER=vec3(.085,.042,.020), LINEN=vec3(.60,.55,.45);
  float n=eo(q*vec3(75.,60.,75.)), wv=.90+.10*sin(q.y*900.)*sin(q.x*900.);
#if ERA==7
  if(FEM==0) B=RB<.5?vec3(.42,.20,.05):RB<.75?vec3(.30,.06,.05):vec3(.09,.12,.20);
#endif
  if(g.w>1.5){ vec3 o=g.r>.99&&g.g<.01&&g.b>.99?A:g.r<.01&&g.g>.99?B:g.rgb; if(foe) o=mix(o,vec3(.05,.042,.035),.6); return o*(.95+.35*n); }
  bool cloth=part>.5&&part<2.5||rb; if(part>2.5&&part<3.5&&BRIM&&q.y>.958) discard; if(part>2.5&&part<3.5&&HAT&&(q.y>.945||(q.z>.030&&q.y>.868))) discard; if(part>3.5&&part<4.5&&!rb){
#if ERA<5 || (ERA==7)
    return mix(LEATHER*1.4,SKIN,step(.5,fract(q.z*26.+q.y*20.))*step(.022,q.y))*(.8+.3*n);
#else
    return LEATHER*(ERA==8?.4:.8)*(.8+.4*n);
#endif
  }
  if(!cloth) return part<.5?c*vec3(.95,.86,.80)*TAN:c;
  float l=dot(c,vec3(.3,.59,.11)), d=rb?RD:clamp(.66+l*1.2,.66,1.2); vec3 o=A; bool bare=false; float up=q.y, arm=smoothstep(.118,.124,x), belt=abs(up-.588), dg=up-q.x*1.25; bool low=!rb&&up<.575&&(x<.125||up<.42);
#if ERA==1
  o=A*mix(1.,.90,step(.5,fract(q.x*60.))*step(up,.57)); if(!rb&&x>.150) bare=true; float r=length(vec2(q.x,(up-.845)*1.05)); if(up>.70&&r<.105){ float b=fract(r*42.); o=b<.36?vec3(.02,.22,.24):b<.68?GOLD:vec3(.30,.04,.03); } if(belt<.016) o=h1<.5?vec3(.03,.20,.23):vec3(.32,.05,.035); if(rb&&front&&x<.020) o=abs(x-.017)<.003?GOLD:(h1<.5?vec3(.03,.20,.23):vec3(.32,.05,.035)); if(rb&&up-HEM<.012) o=GOLD*.8;
#elif ERA==2
  o=B; float sh=up+q.x*1.3; if(!rb&&up>.585){ if(sh<.70+float(FEM)*-.3) bare=true; else { o=A; vec2 p=vec2(q.x+q.z,up)*30.; vec2 e=fract(p)-.5; float t=min(min(length(e-vec2(0.,.12)),length(e-vec2(-.11,-.07))),length(e-vec2(.11,-.07))); if(t<.10) o=mix(A,vec3(.62,.50,.32),.75); if(sh<.725) o=LINEN*.8; } } if(!rb&&(q.x<-.128||x>.170)) bare=true; if(belt<.012) o=GOLD*.7; if(rb){ float e=up-HEM; if(e<.045&&e>.012) o=mix(A,B,step(.5,fract(atan(q.x,q.z)*14.))); } if(up>.76&&up<.80&&x<.07&&front&&fract((q.x+1.)*70.)<.6&&abs(up-.795+(.07-x)*.45)<.006) o=vec3(.35,.07,.03);
#elif ERA==3
  if(h1>.35&&!rb&&up>.585&&up+q.x*1.15>.79) o=B; if(h1>.35&&abs(up+q.x*1.15-.79)<.006&&up>.585&&!rb) o=LINEN; if(!rb&&x>.150) bare=true; if(abs(up-.600)<.006||abs(up-.585)<.005) o=LEATHER*2.; if(rb){ float e=up-HEM, u=fract(atan(q.x,q.z)*9.); if(e<.040&&e>.008){ float w=(e-.008)/.032; bool m=w<.16||w>.84||(u<.18)||(u>.36&&u<.54&&w<.68)||(u<.54&&w>.50&&w<.68)||(u>.72&&u<.86&&w>.3); o=m?(dot(A,vec3(.33))>.35?vec3(.12,.05,.04):LINEN):A; } }
#elif ERA==4
  if(!rb&&x>.155) bare=true; if(abs(x-.047)<.0085) o=dot(A,vec3(.33))>.30?vec3(.22,.02,.05):LINEN; if(h1>.62&&!rb&&up>.585){ float s=up+q.x*1.15; if(s>.78) o=vec3(.62,.59,.52); if(abs(s-.785)<.010) o=vec3(.22,.02,.05); } if(belt<.010) o=LEATHER*1.3; if(rb&&up-HEM<.012) o=dot(A,vec3(.33))>.30?vec3(.22,.02,.05):LINEN*.8;
#elif ERA==5
  if(!rb&&FEM==1&&x>.150) o=B; if(up>.80&&x<.075) o=LINEN*.8; if(belt<.012){ o=LEATHER; if(front&&x<.012) o=GOLD; } if(FEM==1&&front&&up>.62&&up<.79&&x<.014) o=step(.5,fract(up*60.+q.x*22.))>.5?A*.62:A*.45; if(low&&FEM==0) o=B*.8; if(rb&&up-HEM<.014) o=mix(A,B,.7);
#elif ERA==6
  { vec2 p=vec2(atan(q.x,q.z)*6.,up*38.); p.x+=.5*mod(floor(p.y),2.); vec2 e=fract(p)-.5; if(length(e*vec2(1.,1.3))<.17) o=mix(A,GOLD,.75); } if(FEM==1&&!rb){ o=B; if(!rb&&x>.150) bare=true; if(abs(x-.146)<.006) o=GOLD; if(up<.675) o=A; float s=up+q.x*1.2; if(up>.585&&abs(s-.74)<.055){ o=B*1.15; bare=false; if(abs(s-.74)>.045) o=GOLD; } } if(FEM==0){ if(front&&abs(up+q.x*1.1-.755)<.0045&&up>.60) o=GOLD; if(!rb&&abs(x-.205)<.008) o=GOLD; if(up>.565&&up<.612) o=mix(B,GOLD,step(.8,fract(up*110.))); if(up>.745&&up<.80&&x<.075&&front&&abs(up-.80+(.07-x)*.55)<.0055) o=vec3(.62,.58,.50); } if(rb){ float e=up-HEM; if(e<.05) o=e<.008||(e>.036&&e<.044)?GOLD:e<.036?mix(B,GOLD,step(.72,fract(atan(q.x,q.z)*16.))*step(.012,e)):A; } if(low) o=LINEN;
#elif ERA==7
  if(FEM==0){ if(rb){ o=up>.415?A:LINEN*1.02; if(up<.415) o*=.93; if(abs(up-.418)<.004) o*=.6; if(up-HEM<.010) o=B; } else { if(front&&x<.012&&up>.70) o=A*.80; if(front&&x<.004&&up>.70&&fract(up*32.)<.2) o=vec3(.2,.13,.06); if(h1>.45){ float s=up+q.x*1.2; if(up>.585&&s>.80&&s<.92){ o=B; if(s<.808||s>.912) o=LINEN; } } } }
  else { if(!rb){ o=B; if(!rb&&x>.150) bare=true; if(up<.66) o=A; float s=up+q.x*1.2; if(up>.585&&s>.70&&s<.90){ o=A; if(s<.715||s>.885) o=mix(B,GOLD,.6); } } else { float e=up-HEM; if(e<.030) o=e<.007?GOLD:B; } }
#elif ERA==8
  if(FEM==0){ vec3 shirt=vec3(.52,.48,.40); if(!rb&&up>.575){ if(x<.118){ o=B; float v=(up-.70)*.42; if(front&&up>.70&&x<v) o=shirt; if(front&&up>.79&&x<.022) o=vec3(.28,.04,.035); if(front&&x<.004&&up<.70&&fract(up*36.)<.28) o=GOLD; if(ROBE&&(x>.055+(.72-up)*.12||!front)) o=A; } else o=ROBE?A:shirt; } if(low) o=vec3(.055,.050,.045)*(1.+.5*step(.5,fract(q.x*90.))*step(.5,h1)); if(belt<.006&&!ROBE) o=LEATHER*.5; }
  else { o=A; if(up>.805&&x<.07) o=LINEN; if(front&&x<.0045&&up>.62&&fract(up*40.)<.35) o=GOLD; if(h1>.4&&rb&&front&&q.x*q.x<.0034+.01*(TOPW-up)&&up>HEM+.07) o=LINEN*1.05; if(h1>.4&&belt<.010) o=LINEN; if(h1<=.4&&!rb&&up>.70){ if(up-.70>.02+.35*x*float(front)) o=B; } }
#else
  if(FEM==0){ vec3 shirt=vec3(.55,.52,.46); if(front&&up>.665&&x<(up-.665)*.36) o=x<.0095?mix(vec3(.18,.03,.03),vec3(.04,.06,.13),step(.5,h1)):shirt; if(front&&up>.665&&abs(x-(up-.665)*.36-.008)<.006) o=A*.72; if(front&&x<.004&&up>.58&&up<.665&&fract(up*30.)<.25) o=vec3(.02); if(low) o=A*(h1<.5?1.:.72); }
  else { vec2 p=vec2(atan(q.x,q.z)*7.,up*42.); p.x+=.5*mod(floor(p.y),2.); vec2 e=fract(p)-.5; if(h1>.35&&length(e)<.20) o=mix(A,LINEN,.8); if(h1>.35&&length(e)<.08) o=GOLD; if(front&&up>.77&&x<.075) o=LINEN; if(belt<.011) o=A*.35; }
#endif
#if ERA<5 || ERA==6 || ERA==7 || (ERA==9&&FEM==1)
  if(low) bare=ERA==6&&FEM==0?false:true;
#elif FEM==1
  if(low) o=vec3(.03);
#endif
  if(bare) return SKIN*(.92+.12*n)*mix(1.,d,.3); if(foe) o=mix(o*.55,vec3(.045,.038,.032),.45);
#if ERA==6
  return o*d*(1.05+.12*n);
#else
  return o*d*wv*(.98+.30*n);
#endif
}`.replace(/TOPW/g, f4(TOP));
