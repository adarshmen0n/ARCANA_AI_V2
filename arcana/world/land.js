// Makes one wildlife world from a seed: mountains, valley, river, lake, trail, woods. Runs in a worker; no drawing here.
export const SIZE = 2048, G = 1024, CELL = SIZE / G, SUN = norm([-0.74, 0.44, 0.4]);
function norm(v) { const l = Math.hypot(...v); return v.map((x) => x / l); }
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
export function hashText(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 1000000 + 1; }
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function makeNoise(seed) {
  const r = rng(seed), P = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256); for (let i = 0; i < 256; i++) { P[i] = i; const a = r() * 6.2832; GX[i] = Math.cos(a); GY[i] = Math.sin(a); } for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = P[i]; P[i] = P[j]; P[j] = t; } for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const n = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), xi = X & 255, yi = Y & 255, g = (a, b, dx, dy) => { const h = P[P[(xi + a) & 255] + ((yi + b) & 255)]; return GX[h] * dx + GY[h] * dy; }, a = g(0, 0, fx, fy), b = g(1, 0, fx - 1, fy), c = g(0, 1, fx, fy - 1), d = g(1, 1, fx - 1, fy - 1); return (a + (b - a) * u + (c - a + (a - b - c + d) * u) * v) * 1.5; };
  const fbm = (x, y, o = 5, g = 0.5) => { let s = 0, a = 1, t = 0; for (let i = 0; i < o; i++) { s += n(x, y) * a; t += a; a *= g; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / t; };
  const ridge = (x, y, o = 6) => { let s = 0, a = 1, t = 0, w = 1; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(n(x, y)); v *= v * w; w = clamp(v * 1.8, 0, 1); s += v * a; t += a; a *= 0.5; x = x * 2.07 + 3.1; y = y * 2.07 + 7.7; } return s / t; };
  return { n, fbm, ridge };
}
export function spline(pts, step) { const out = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)], L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(2, Math.round(L / step)); for (let k = 0; k < n; k++) { const t = k / n, f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]); } } out.push(pts[pts.length - 1]); return out; }
// distance (in metres) to a line of points and how far along it, for every cell near it
export function lineField(line, reach) {
  const D = new Float32Array(G * G).fill(1e6), S = new Float32Array(G * G), R = Math.ceil(reach / CELL);
  line.forEach(([x, z], i) => { if (i % 2 && i < line.length - 1) return; const cx = Math.round((x + SIZE / 2) / CELL), cz = Math.round((z + SIZE / 2) / CELL); for (let b = Math.max(0, cz - R); b <= Math.min(G - 1, cz + R); b++) for (let a = Math.max(0, cx - R); a <= Math.min(G - 1, cx + R); a++) { const d = Math.hypot(a * CELL - SIZE / 2 - x, b * CELL - SIZE / 2 - z), k = b * G + a; if (d < D[k]) { D[k] = d; S[k] = i; } } });
  return [D, S];
}
export function erode(h, n, seed, drops) {                            // rain drops run downhill, cutting gullies and dropping soil: this is what makes mountains look real
  const r = rng(seed + 5), wet = new Float32Array(n * n);
  for (let d = 0; d < drops; d++) {
    let x = r() * (n - 3) + 1, y = r() * (n - 3) + 1, dx = 0, dy = 0, v = 1, w = 1, s = 0;
    for (let i = 0; i < 48; i++) {
      const X = x | 0, Y = y | 0, u = x - X, t = y - Y, k = Y * n + X, a = h[k], b = h[k + 1], c = h[k + n], e = h[k + n + 1], gx = (b - a) * (1 - t) + (e - c) * t, gy = (c - a) * (1 - u) + (e - b) * u, H = a * (1 - u) * (1 - t) + b * u * (1 - t) + c * (1 - u) * t + e * u * t;
      dx = dx * 0.08 - gx * 0.92; dy = dy * 0.08 - gy * 0.92; const l = Math.hypot(dx, dy); if (l < 1e-5) break; dx /= l; dy /= l; x += dx; y += dy; if (x < 1 || y < 1 || x > n - 3 || y > n - 3) break;
      const X2 = x | 0, Y2 = y | 0, u2 = x - X2, t2 = y - Y2, k2 = Y2 * n + X2, H2 = h[k2] * (1 - u2) * (1 - t2) + h[k2 + 1] * u2 * (1 - t2) + h[k2 + n] * (1 - u2) * t2 + h[k2 + n + 1] * u2 * t2, dh = H2 - H, cap = Math.max(-dh, 0.03) * v * w * 2.6;
      let q; if (s > cap || dh > 0) q = dh > 0 ? Math.min(dh, s) : (s - cap) * 0.25; else q = -Math.min((cap - s) * 0.28, -dh * 0.9);
      s -= q; h[k] += q * (1 - u) * (1 - t); h[k + 1] += q * u * (1 - t); h[k + n] += q * (1 - u) * t; h[k + n + 1] += q * u * t; wet[k] += w; v = Math.sqrt(Math.max(0.1, v * v - dh * 0.35)); w *= 0.975;
    }
  }
  return wet;
}
const NAMES = { mt: ["Eagle", "Silver", "Thunder", "Old Bear", "Storm", "Hawk"], mt2: ["Peak", "Ridge", "Horn"], wood: ["Whispering", "Fern", "Amber", "Hollow", "Moss", "Deer"], wood2: ["Woods", "Forest", "Grove"], wat: ["Otter", "Mirror", "Heron", "Blue Stone", "Willow"], mead: ["Sunrise", "Clover", "Golden", "Lark"] };
export function makeLand(seed, say = () => {}) {
  const r = rng(seed), N = makeNoise(seed), flip = r() < 0.5 ? -1 : 1, half = SIZE / 2; say(0.05, "Raising the mountains");
  // ---- where the big things go ----
  const src = [flip * (280 + r() * 260), -830], lake = [flip * (-200 - r() * 330), 560 + r() * 130], lakeR = 190 + r() * 80, bend = 120 + r() * 130, ph = r() * 6.28, ctl = [];
  for (let i = 0; i <= 9; i++) { const t = i / 9; ctl.push([mix(src[0], lake[0], t) + Math.sin(t * 9 + ph) * bend * Math.sin(Math.PI * t) + (r() - 0.5) * 70 * Math.sin(Math.PI * t), mix(src[1], lake[1], t)]); }
  const river = spline(ctl, 4), nR = river.length, lakeY = 24, level = (i) => lakeY + 46 * Math.pow(1 - i / (nR - 1), 1.35), [RD, RS] = lineField(river, 150), width = (i) => 6.5 + 6 * (i / nR) + 1.6 * Math.sin(i * 0.06);
  const mt = [flip * (420 + r() * 200), -620], mt2 = [-flip * (560 + r() * 200), -500 - r() * 200], edge = 0.3 + r() * 0.4;
  // ---- heights, first coarse with rain wear, then fine ----
  const n = 512, H0 = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * SIZE - half, z = (j / (n - 1)) * SIZE - half, wx = x + N.fbm(x * 0.0024, z * 0.0024, 4) * 150, wz = z + N.fbm(x * 0.0024 + 40, z * 0.0024, 4) * 150;
    const m1 = Math.exp(-((wx - mt[0]) ** 2 + (wz - mt[1]) ** 2) / (2 * 300 ** 2)), m2 = Math.exp(-((wx - mt2[0]) ** 2 + (wz - mt2[1]) ** 2) / (2 * 270 ** 2)), back = ss(-520, -960, wz), sideE = ss(560, 1010, Math.abs(wx)) * (0.25 + edge * ss(300, -700, z)), south = ss(900, 1010, z) * 0.12, M = clamp(m1 + m2 * 0.85 + back * 0.95 + sideE + south, 0, 1.35);
    const rg = N.ridge(wx * 0.0019, wz * 0.0019, 6), hill = N.fbm(x * 0.0034, z * 0.0034, 5) * 20 + N.fbm(x * 0.011, z * 0.011, 3) * 4.5; H0[j * n + i] = 34 + ((half - z) / SIZE) * 30 + hill * (1 - 0.4 * clamp(M, 0, 1)) + Math.pow(clamp(M, 0, 1.35), 1.5) * (70 + rg * 400);
  }
  say(0.18, "Rain is shaping the valleys"); const wet0 = erode(H0, n, seed, 95000); say(0.42, "Letting the river run");
  const H = new Float32Array(G * G), at0 = (a, x, y) => { x = clamp(x, 0, n - 1.001); y = clamp(y, 0, n - 1.001); const X = x | 0, Y = y | 0, u = x - X, v = y - Y, k = Y * n + X, k2 = Math.min(k + n, n * n - 2); return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k2] * (1 - u) + a[k2 + 1] * u) * v; }, W = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const k = j * G + i, x = i * CELL - half, z = j * CELL - half, q = (n - 1) / G; let h = at0(H0, i * q, j * q); const steep = Math.abs(at0(H0, i * q + 1, j * q) - at0(H0, i * q - 1, j * q)) + Math.abs(at0(H0, i * q, j * q + 1) - at0(H0, i * q, j * q - 1)); h += N.fbm(x * 0.03, z * 0.03, 4, 0.55) * (0.7 + clamp(steep * 0.35, 0, 7));
    const d = RD[k]; if (d < 150) { const s = RS[k], y = level(s), w = width(s), deep = 0.8 + 1.0 * ss(-0.1, 0.5, Math.sin(s * 0.045)), bed = y - deep + (deep - 0.55) * ss(0.35, 1, d / w), bank = y + 0.55 + Math.pow(Math.max(0, d - w) / 34, 1.45) * 11 + N.n(x * 0.05, z * 0.05) * 0.5; if (d < w) h = bed + N.n(x * 0.12, z * 0.12) * 0.35; else h = mix(mix(bed + 0.4, bank, ss(w, w + 5, d)), h, ss(w + 14, 150, d)); }
    const dl = Math.hypot(x - lake[0], (z - lake[1]) * 1.15) + N.fbm(x * 0.006 + 9, z * 0.006, 3) * 75; if (dl < lakeR + 170) { const sh = ss(lakeR + 170, lakeR + 6, dl), bowl = dl < lakeR ? lakeY - 0.3 - 9 * ss(lakeR, lakeR * 0.45, dl) : lakeY + 0.05 + (dl - lakeR) * 0.055 + N.n(x * 0.04, z * 0.04) * 0.5; h = mix(h, bowl, d < 26 && dl > lakeR ? sh * ss(8, 26, d) : sh); }
    H[k] = h; W[k] = at0(wet0, i * q, j * q);
  }
  // ---- the ranger's trail: camp - riverside - meadow - lookout ----
  const heightAt = (x, z) => { x = clamp((x + half) / CELL, 0, G - 1.001); z = clamp((z + half) / CELL, 0, G - 1.001); const X = x | 0, Z = z | 0, u = x - X, v = z - Z, k = Z * G + X; const k2 = Math.min(k + G, G * G - 2); return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k2] * (1 - u) + H[k2 + 1] * u) * v; };
  const rp = (t, off) => { const i = Math.round(t * (nR - 1)), a = river[Math.max(0, i - 3)], b = river[Math.min(nR - 1, i + 3)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [river[i][0] + ((b[1] - a[1]) / l) * off, river[i][1] - ((b[0] - a[0]) / l) * off]; }, sd = flip;
  const camp = rp(0.6, sd * 48), way = (end) => spline([rp(0.93, sd * 40), rp(0.8, sd * 62), rp(0.7, sd * 44), camp, rp(0.5, sd * 70), rp(0.4, sd * 46), rp(0.32, sd * 90), end], 4), dry = (t) => t.every(([x, z]) => river.every((q, i) => Math.hypot(x - q[0], z - q[1]) > width(i) + 9));
  let look = [mt[0] * 0.55, mt[1] + 330], trail = way(look); for (const o of [[0.3, 190], [0.29, 150], [0.28, 120], [0.3, 100]]) { if (dry(trail)) break; look = rp(o[0], sd * o[1]); trail = way(look); }
  const fine = spline(trail, 1), [TD, TS] = lineField(fine, 14), th = fine.map(([x, z]) => heightAt(x, z)), nT = th.length;
  // a trail people can walk: never steeper than about 25 degrees
  for (let k = 0; k < 40; k++) for (let i = 1; i < nT - 1; i++) th[i] = (th[i - 1] + th[i] * 2 + th[i + 1]) / 4; const gap = fine.map((p, i) => (i ? Math.hypot(p[0] - fine[i - 1][0], p[1] - fine[i - 1][1]) : 0)); for (let i = 1; i < nT; i++) th[i] = Math.min(th[i], th[i - 1] + gap[i] * 0.42); for (let i = nT - 2; i >= 0; i--) th[i] = Math.min(th[i], th[i + 1] + gap[i + 1] * 0.42);
  for (let k = 0; k < G * G; k++) if (TD[k] < 14) H[k] = mix(H[k], mix(th[TS[k] | 0], H[k], ss(2.5, 14, TD[k])), ss(9, 16, RD[k]));
  { const S = H.slice(); for (let j = 2; j < G - 2; j++) for (let i = 2; i < G - 2; i++) { const k = j * G + i; if (TD[k] < 7 && RD[k] > 13) { let a = 0; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) a += S[k + y * G + x]; H[k] = mix(a / 25 - 0.12, S[k], ss(2, 7, TD[k])); } } }
  { const a = heightAt(camp[0], camp[1]); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const d = Math.hypot(i * CELL - half - camp[0], j * CELL - half - camp[1]); if (d < 22) H[j * G + i] = mix(a, H[j * G + i], ss(8, 22, d)); } }
  // ---- slope, shade, sunlight reaching the ground, and what grows where ----
  say(0.6, "Planting the forest"); const nrm = new Uint8Array(G * G * 4), splat = new Uint8Array(G * G * 4), B = H.slice(), pass = (st) => { const T = B.slice(); for (let j = st; j < G - st; j++) for (let i = st; i < G - st; i++) { const k = j * G + i; B[k] = (T[k] * 2 + T[k - st] + T[k + st] + T[k - st * G] + T[k + st * G]) / 6; } }; [2, 4, 8, 12].forEach(pass);
  const shade = new Float32Array(G * G).fill(1), stepX = SUN[0] / Math.hypot(SUN[0], SUN[2]), stepZ = SUN[2] / Math.hypot(SUN[0], SUN[2]), rise = SUN[1] / Math.hypot(SUN[0], SUN[2]);
  for (let j = 0; j < G; j += 2) for (let i = 0; i < G; i += 2) { const k = j * G + i, h = H[k] + 1; let s = 1; for (let t = 3; t < 380; t *= 1.13) { const x = Math.round(i + stepX * t), z = Math.round(j + stepZ * t); if (x < 0 || z < 0 || x >= G || z >= G) break; const o = H[z * G + x] - (h + rise * t * CELL); if (o > 0) { s = Math.max(0, 1 - o / (2 + t * 0.1)); if (s <= 0) break; } } shade[k] = s; } for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) if (i & 1 || j & 1) { const a = i & ~1, b = j & ~1, a2 = Math.min(a + (i & 1) * 2, G - 2), b2 = Math.min(b + (j & 1) * 2, G - 2); shade[j * G + i] = (shade[b * G + a] + shade[b * G + a2] + shade[b2 * G + a] + shade[b2 * G + a2]) / 4; }
  const wood = new Float32Array(G * G), slopeA = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const k = j * G + i, x = i * CELL - half, z = j * CELL - half, l = k - (i > 0), q = k + (i < G - 1), u = k - (j > 0 ? G : 0), d = k + (j < G - 1 ? G : 0), dx = (H[l] - H[q]) / (2 * CELL), dz = (H[u] - H[d]) / (2 * CELL), len = Math.hypot(dx, 1, dz), sl = 1 - 1 / len; slopeA[k] = sl;
    const ao = clamp(1 - (B[k] - H[k]) * 0.055, 0.45, 1); nrm[k * 4] = (dx / len) * 127 + 128; nrm[k * 4 + 1] = (dz / len) * 127 + 128; nrm[k * 4 + 2] = shade[k] * 255; nrm[k * 4 + 3] = ao * 255;
    const h = H[k], rd = RD[k], dl = Math.hypot(x - lake[0], (z - lake[1]) * 1.15), wet = h - (rd < 60 ? level(RS[k]) : dl < lakeR + 160 ? lakeY : -99), nn = N.fbm(x * 0.0075 + 5, z * 0.0075, 4), n2 = N.fbm(x * 0.05, z * 0.05, 3);
    const rock = clamp(ss(0.2, 0.36, sl + n2 * 0.09) + ss(260, 330, h + nn * 60) * 0.5, 0, 1), snow = ss(235, 300, h + nn * 55) * ss(0.5, 0.3, sl), grv = clamp(ss(1.5, 0.35, wet + n2 * 0.7) + ss(2.7, 1.0, TD[k] + n2 * 0.9) * 0.62, 0, 1);
    let f = ss(-0.16, 0.12, nn + 0.02) * ss(0.33, 0.18, sl) * ss(225, 165, h + nn * 40) * ss(9, 24, rd - width(RS[k] || 0)) * ss(4, 9, TD[k]) * ss(1.2, 3, wet) * ss(15, 30, Math.hypot(x - camp[0], z - camp[1])); wood[k] = f;
    splat[k * 4] = f * 255; splat[k * 4 + 1] = rock * 255; splat[k * 4 + 2] = grv * 255; splat[k * 4 + 3] = snow * 255;
  }
  // ---- trees, bushes, rocks ----
  const T = [], Rk = [], near = (x, z) => { const i = clamp(Math.round((x + half) / CELL), 0, G - 1), j = clamp(Math.round((z + half) / CELL), 0, G - 1); return j * G + i; }, C0 = 6.4;
  for (let z = -half + 8; z < half - 8; z += C0) for (let x = -half + 8; x < half - 8; x += C0) {
    const X = x + (r() - 0.5) * C0 * 0.9, Z = z + (r() - 0.5) * C0 * 0.9, k = near(X, Z), f = wood[k], h = heightAt(X, Z), lone = splat[k * 4 + 1] < 60 && splat[k * 4 + 2] < 40 && h < 215 && h > lakeY + 1.4 && TD[k] > 5 && RD[k] > 15 && Math.hypot(X - camp[0], Z - camp[1]) > 17 ? 0.014 : 0;
    if (r() < f * 0.7 + lone) { const pine = ss(62, 128, h + N.n(X * 0.012, Z * 0.012) * 55); let t = r() < pine ? (r() < 0.5 ? 2 : 3) : r() < 0.45 ? 0 : r() < 0.62 ? 1 : 4; T.push(X, h - 0.12, Z, r() * 6.283, (0.72 + r() * 0.55) * (h > 180 ? 0.7 : 1), t); }
    const st = splat[k * 4 + 1] / 255, gv = RD[k] < 24 && RD[k] > 3; if (r() < 0.012 + st * 0.05 + (gv ? 0.16 : 0)) { const s = gv ? 0.25 + r() ** 3 * 1.3 : 0.35 + r() ** 4 * (st > 0.3 ? 4.5 : 2); Rk.push(X, h - s * 0.22, Z, r() * 6.283, s, (r() * 3) | 0); }
  }
  // ---- picture for the guide map ----
  say(0.85, "Drawing the map"); const MP = 512, pic = new Uint8ClampedArray(MP * MP * 4);
  for (let j = 0; j < MP; j++) for (let i = 0; i < MP; i++) {
    const k = j * 2 * G + i * 2, h = H[k], s = clamp(0.62 + ((nrm[k * 4] - 128) * -0.6 + (nrm[k * 4 + 1] - 128) * -0.55) / 127 * 0.95, 0.25, 1.25), rd = RD[k], c = [mix(132, 62, wood[k]), mix(142, 88, wood[k]), mix(84, 50, wood[k])], q = splat[k * 4 + 1] / 255, sn = splat[k * 4 + 3] / 255; for (let a = 0; a < 3; a++) { c[a] = mix(c[a], [124, 116, 106][a], q); c[a] = mix(c[a], [238, 242, 246][a], sn); c[a] *= s; }
    const x = i * 2 * CELL - half, z = j * 2 * CELL - half, wl = rd < width(RS[k]) + 1 ? level(RS[k]) : Math.hypot(x - lake[0], z - lake[1]) < lakeR + 130 ? lakeY : -99; if (h < wl) { c[0] = 52; c[1] = 104; c[2] = 134; } else if (TD[k] < 3.6) { c[0] = 214; c[1] = 190; c[2] = 140; } const o = (j * MP + i) * 4; pic[o] = c[0]; pic[o + 1] = c[1]; pic[o + 2] = c[2]; pic[o + 3] = 255;
  }
  const pick = (a) => a[(r() * a.length) | 0], rc = river.map((p, i) => [p[0], level(i), p[1], width(i)]); let top = [0, 0, 0]; for (let j = 40; j < G - 40; j += 2) for (let i = 40; i < G - 40; i += 2) if (H[j * G + i] > top[1]) top = [i * CELL - half, H[j * G + i], j * CELL - half];
  let mead = [0, 0], bw = -1; for (let q = 0; q < 500; q++) { const x = (r() - 0.5) * 1300, z = (r() - 0.35) * 1000, k = near(x, z); if (RD[k] < 60 || heightAt(x, z) < lakeY + 3) continue; let s = 0; for (let a = 0; a < 12; a++) { const p = near(x + Math.cos(a) * 60, z + Math.sin(a) * 60); s += 255 - splat[p * 4] - splat[p * 4 + 1]; } if (s > bw) { bw = s; mead = [x, z]; } } let wd = [0, 0]; bw = -1; for (let q = 0; q < 500; q++) { const x = (r() - 0.5) * 1500, z = (r() - 0.5) * 1300; let s = 0; for (let a = 0; a < 12; a++) s += splat[near(x + Math.cos(a) * 80, z + Math.sin(a) * 80) * 4]; if (s > bw) { bw = s; wd = [x, z]; } }
  const wat = pick(NAMES.wat), places = [{ name: "Ranger Camp", x: camp[0], z: camp[1], kind: "camp" }, { name: "The Lookout", x: look[0], z: look[1], kind: "look" }, { name: `${pick(NAMES.mt)} ${pick(NAMES.mt2)}`, x: top[0], z: top[2], kind: "peak" }, { name: `${wat} Lake`, x: lake[0], z: lake[1], kind: "water" }, { name: `${wat} River`, x: river[(nR * 0.8) | 0][0], z: river[(nR * 0.8) | 0][1], kind: "water" }, { name: `${pick(NAMES.wood)} ${pick(NAMES.wood2)}`, x: wd[0], z: wd[1], kind: "wood" }, { name: `${pick(NAMES.mead)} Meadow`, x: mead[0], z: mead[1], kind: "meadow" }];
  return { seed, H, nrm, splat, trees: new Float32Array(T), rocks: new Float32Array(Rk), river: rc, trail, lake: { x: lake[0], z: lake[1], r: lakeR, y: lakeY }, camp, look, top, places, pic, picSize: MP };
}
if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) self.onmessage = (e) => { const L = makeLand(e.data, (p, t) => self.postMessage({ p, t })); self.postMessage({ land: L }, [L.H.buffer, L.nrm.buffer, L.splat.buffer, L.trees.buffer, L.rocks.buffer, L.pic.buffer]); };
