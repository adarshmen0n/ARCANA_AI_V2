// 3D bodies for every character. The joints and their angles come from the 2D skeleton (art-people.js), so all fight moves work unchanged. Sizes are in game pixels.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const geos = {};
const G = (key, make) => { if (!geos[key]) { geos[key] = make(); geos[key].userData.shared = true; } return geos[key]; };
const lathe = (pts, seg = 18) => G("l" + pts.join() + seg, () => { const g = new THREE.LatheGeometry(new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))).getPoints(pts.length * 4), seg); return g; });
const sph = (r, a = 24, b = 18, ...rest) => G("s" + [r, a, b, ...rest].join(), () => new THREE.SphereGeometry(r, a, b, ...rest));
const box = (x, y, z, r = 1.5) => G("b" + [x, y, z, r].join(), () => new RoundedBoxGeometry(x, y, z, 3, r));
const cyl = (a, b, h, s = 16) => G("c" + [a, b, h, s].join(), () => new THREE.CylinderGeometry(a, b, h, s));
const tor = (r, t, arc = 6.2832) => G("t" + [r, t, arc].join(), () => new THREE.TorusGeometry(r, t, 8, 36, arc));
const cone = (r, h, s = 10) => G("k" + [r, h, s].join(), () => new THREE.ConeGeometry(r, h, s));

let cloth;
function weave() {                                             // a fine woven bump so suits do not look like plastic
  if (cloth) return cloth; const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"); x.fillStyle = "#808080"; x.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { x.fillStyle = (i + j) % 2 ? "#989898" : "#686868"; x.fillRect(i * 4, j * 4, 3, 3); } cloth = new THREE.CanvasTexture(c); cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping; cloth.repeat.set(5, 5); return cloth;
}

export function buildHuman(id, S, LOW) {
  const f = S.gender === "f", divine = id === "sorcerer", bulk = S.bulk || 1, mats = [];
  const M = (o) => { const m = new THREE.MeshStandardMaterial(o); m.userData = { c: m.color.clone(), e: m.emissive.clone(), i: m.emissiveIntensity }; mats.push(m); return m; };
  const suit = M({ color: S.suit, roughness: 0.62, metalness: 0.15, bumpMap: LOW ? null : weave(), bumpScale: 0.6 }), dark = M({ color: S.suit2, roughness: 0.7, metalness: 0.2 });
  const plate = M({ color: S.plate, roughness: divine ? 0.3 : 0.3, metalness: divine ? 0.08 : 0.85, emissive: divine ? 0x8fa8e0 : 0, emissiveIntensity: 0.22 }), glow = M({ color: S.glow, emissive: S.glow, emissiveIntensity: divine ? 1.7 : 2.2, roughness: 0.4 }), trim = M({ color: S.trim, emissive: S.trim, emissiveIntensity: divine ? 0.35 : S.npc ? 0.25 : 0.9, metalness: 0.6, roughness: 0.3 });
  const skin = M({ color: S.skin, roughness: 0.55 }), hair = M({ color: S.hair, roughness: 0.48, metalness: 0.1 }), boot = M({ color: S.boots, roughness: 0.45, metalness: 0.35 }), glove = M({ color: S.gloves || S.suit2, roughness: 0.5, metalness: 0.3 });
  const robeM = S.robe || divine ? M({ emissive: divine ? 0x8fa8e0 : 0, emissiveIntensity: 0.2, color: S.robeColor || S.tunic, roughness: 0.75, side: THREE.DoubleSide, bumpMap: LOW ? null : weave(), bumpScale: 0.5 }) : null, black = M({ color: 0x050505, roughness: 0.3 }), white = M({ color: 0xf4f4f4, roughness: 0.25 });
  const mk = (geo, mat, par, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); m.castShadow = !LOW; m.receiveShadow = !LOW; par.add(m); return m; };
  const grp = (par, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; };
  const root = new THREE.Group(), yaw = grp(root), body = grp(yaw, 0, 80), sh = (f ? 16.5 : 21) * bulk, armR = (f ? 0.8 : 1) * (0.55 + 0.45 * bulk);

  // legs
  const leg = (z) => {
    const c = grp(body, 0, 0, z), th = divine ? plate : suit, w = (f ? 0.92 : 1) * bulk;
    mk(lathe([[0, -42], [6, -41], [6.8, -34], [8.6, -20], [10, -6], [9, 3], [0, 7]]), th, c, 0, 0, 0, 0, 0, 0, w, 1, w); mk(box(1.4, 26, 5, 0.6), trim, c, 0, -20, z > 0 ? 9.2 * w : -9.2 * w, 0, 0, 0, 1.2, 1, 0.3);
    const k = grp(c, 0, -38, 0); mk(sph(7), plate, k, 2.6, 0, 0, 0, 0, 0, 0.8, 1, 0.9); mk(lathe([[0, -42], [4.6, -41], [5, -34], [7, -18], [7.2, -10], [6, 0], [0, 4]]), divine ? plate : dark, k, 0, 0, 0, 0, 0, 0, w, 1, w);
    if (!S.robe) { mk(box(6, 24, 10, 2.4), plate, k, 4, -20, 0, 0, 0, 0.04); mk(box(1, 17, 1.6, 0.4), glow, k, 7.3, -20, 0, 0, 0, 0.04); }
    mk(lathe([[0, 0], [6.6, 0], [7.4, 9], [7, 12], [0, 12]]), boot, k, 0, -42, 0); mk(box(23, 9, 10.5, 3.6), boot, k, 5, -39.5, 0); mk(box(24, 2.6, 11.5, 1), glow, k, 5, -43.4, 0, 0, 0, 0, 1, 0.6, 1); return { c, k };
  };
  const legB = leg(-8.5 * bulk), legF = leg(8.5 * bulk);
  mk(sph(13), divine ? robeM : dark, body, 0, 1, 0, 0, 0, 0, 0.82 * bulk, 0.8, 1.1 * bulk);

  // torso
  const torso = grp(body, 0, 4, 0), tw = f ? 0.84 : 1;
  mk(lathe([[0, -6], [11.5, -4], [f ? 9.6 : 11.8, 10], [f ? 13.4 : 14.6, 28], [f ? 14.4 : 17.4, 42], [f ? 13 : 16, 52], [7, 60], [0, 61]]), divine ? robeM : suit, torso, 0, 0, 0, 0, 0, 0, 0.66 * bulk, 1, 1.12 * bulk * tw);
  if (f) mk(sph(9), suit, torso, 5.5, 38, 0, 0, 0, 0, 0.72, 0.72, 1.35);
  mk(tor(11.6), plate, torso, 0, 0, 0, Math.PI / 2, 0, 0, 0.78 * bulk, 1.22 * bulk * tw, 2.2); mk(box(4, 7, 9, 1.4), trim, torso, 9.4 * bulk, 0, 0);
  if (!S.robe) {
    const cw = tw * bulk; for (const z of [-1, 1]) { mk(sph(11, 20, 14), plate, torso, 5.4 * bulk, 40, z * 8 * cw, 0, z * 0.25, 0.12, 0.62 * bulk, 0.86, 0.84 * cw); mk(box(4, 6, 7.4, 1.6), divine ? plate : dark, torso, 7.6 * bulk, 24, z * 4.4 * cw); mk(box(4, 6, 7, 1.6), divine ? plate : dark, torso, 7 * bulk, 15.5, z * 4.1 * cw); mk(box(1, 21, 1.6, 0.4), glow, torso, 7.6 * bulk, 19, z * 9.4 * cw, 0, 0, -0.08); }
    const core = divine ? 5.4 : 3.6; mk(cyl(core, core, 3), plate, torso, 12.4 * bulk, 40, 0, 0, 0, Math.PI / 2); mk(sph(core * 0.72), glow, torso, 13.6 * bulk, 40, 0, 0, 0, 0, 0.5, 1, 1); mk(box(3, 30, 16, 1.4), plate, torso, -9.4 * bulk, 34, 0);
  } else { mk(box(3, 46, 9, 1.4), trim, torso, 10 * bulk, 24, 0, 0, 0, -0.05); mk(tor(9, 2.2), trim, torso, 0, 57, 0, Math.PI / 2 + 0.2, 0, 0, 0.8, 1.05, 1); }
  if (S.pack) { mk(box(11, 27, 22, 4), S.pack === "quiver" ? boot : plate, torso, -15 * bulk, 34, 0); if (S.pack === "quiver") for (let i = 0; i < 4; i++) mk(cyl(0.7, 0.7, 30, 6), trim, torso, -16, 52, -6 + i * 4, 0.15, 0, 0.1); else for (const z of [-7, 7]) mk(cyl(3, 3.6, 8), glow, torso, -16 * bulk, 19, z); }

  // arms
  const arm = (z) => {
    const s = grp(torso, 0, 48, z), w = armR, e0 = divine || S.armored ? plate : suit;
    mk(sph(8.4), e0, s, 0, -0.5, 0, 0, 0, 0, w); mk(lathe([[0, -33], [4.4, -32], [5.2, -24], [6.6, -12], [6.8, -3], [0, 3]]), e0, s, 0, 0, 0, 0, 0, 0, w, 1, w);
    if (!S.robe) { mk(sph(12.4, 22, 12, 0, 6.2832, 0, 1.75), plate, s, 0, 0.5, z > 0 ? 2.5 : -2.5, z > 0 ? 0.45 : -0.45, 0, 0, 0.95 * w, 0.92 * w, 1.02 * w); mk(tor(11.7, 0.8), trim, s, 0, -0.5, z > 0 ? 3 : -3, Math.PI / 2 + (z > 0 ? 0.45 : -0.45), 0, 0, 0.95 * w, 1.02 * w, 1); if (S.spikes) for (const a of [-0.5, 0.1, 0.7]) mk(cone(2.6, 13), plate, s, a * 7, 11, z > 0 ? 6 : -6, z > 0 ? 0.6 : -0.6, 0, -a); }
    const e = grp(s, 0, -30, 0); mk(sph(5.4), e0, e, 0, 0, 0, 0, 0, 0, w); mk(lathe([[0, -30], [3.7, -29], [4.6, -20], [5.8, -8], [5, 0], [0, 3]]), S.robe ? robeM : e0, e, 0, 0, 0, 0, 0, 0, w * (S.robe ? 1.35 : 1), 1, w * (S.robe ? 1.35 : 1));
    if (!S.robe) { mk(lathe([[5.6, -25], [6.9, -23], [7.4, -9], [6.6, -5]]), plate, e, 0, 0, 0, 0, 0, 0, w, 1, w).material.side = THREE.DoubleSide; mk(tor(6.9, 0.8), glow, e, 0, -21, 0, Math.PI / 2, 0, 0, w, w, 1); }
    const h = grp(e, 0, -34, 0); mk(sph(5.8), S.robe ? skin : glove, h, 0.6, 0, 0, 0, 0, 0, 1.02 * w, 1.05 * w, 0.8 * w); for (let i = 0; i < 4; i++) mk(box(6, 2.4, 2.1, 0.9), S.robe ? skin : glove, h, 2.6, -3.6, -3.6 + i * 2.4, 0, 0, -0.5); mk(box(2.4, 5.5, 2.4, 1), S.robe ? skin : glove, h, 3.2, 1, z > 0 ? -4.4 : 4.4, 0, 0, 0.5);
    const fire = mk(sph(1, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(S.glow).multiplyScalar(2), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), h, 2, -3, 0); fire.castShadow = false; fire.visible = false; return { s, e, fire };
  };
  const armB = arm(-sh), armF = arm(sh);

  // head (faces +x)
  const head = grp(torso, 0, 60, 0), hd = grp(head, 1.5, 14.5, 0), hs = 0.86 * (bulk > 1.3 ? 1.1 : 1); hd.scale.setScalar(hs);
  mk(cyl(5, 6.4, 13), S.hairStyle === "helm_full" ? dark : skin, head, 0, 2, 0);
  const style = S.hairStyle, masked = style === "iron_hood" || style === "helm_full";
  mk(sph(12.4, 28, 22), masked ? dark : skin, hd, 0, 3, 0, 0, 0, 0, 0.98, 1.06, 0.84); mk(sph(9, 22, 16), masked ? dark : skin, hd, 2.6, -5.6, 0, 0, 0, 0.12, f ? 0.88 : 0.98, 0.92, f ? 0.74 : 0.86);
  if (!masked) {
    mk(cone(2.4, 7, 8), skin, hd, 12, -0.6, 0, 0, 0, 0.2, 0.9, 1, 0.8); mk(sph(2), skin, hd, 12.8, -3.2, 0, 0, 0, 0, 1, 0.8, 1); mk(box(1.2, f ? 1.3 : 1, 4.4, 0.45), M({ color: new THREE.Color(S.skin).multiply(new THREE.Color(f ? 0xe08a8a : 0xd8a69a)), roughness: 0.5 }), hd, 10.7, -8.2, 0); mk(sph(4), skin, hd, 8, -11, 0, 0, 0, 0, 0.9, 0.8, f ? 0.8 : 1.15);
    const iris = S.eyeGlow ? M({ color: S.eyeGlow, emissive: S.eyeGlow, emissiveIntensity: 3 }) : M({ color: S.eye, roughness: 0.15 });
    for (const z of [-4.6, 4.6]) { mk(sph(2.1), white, hd, 9.8, 1.8, z, 0, 0, 0, 0.75, 0.8, 1); mk(sph(1.25), iris, hd, 11, 1.7, z * 0.99); mk(sph(0.6), black, hd, 11.9, 1.7, z * 0.98); mk(box(1.8, 1.1, 5, 0.5), hair, hd, 10.9, 4.8, z, z > 0 ? 0.12 : -0.12, z > 0 ? 0.18 : -0.18, 0); mk(sph(2.6), skin, hd, -1, 0, z > 0 ? 10.3 : -10.3, 0, 0, 0, 0.9, 1.3, 0.5); }
  }
  let tail = null;
  const cap = (r, th, sy = 1.08) => mk(sph(r, 26, 18, 0, 6.2832, 0, th), hair, hd, -1.4, 3.6, 0, 0, 0, 0.34, 1.02, sy, 0.92);
  if (["undercut", "short", "ponytail", "long", "visor", "mask_horn", "crown"].includes(style)) {
    cap(13, 1.5); mk(sph(12.6, 20, 14), hair, hd, -3.4, 2.6, 0, 0, 0, 0, 0.9, 1, 0.9);
    if (style === "undercut") for (let i = 0; i < 6; i++) mk(cone(3.8, 12, 8), hair, hd, 7 - i * 3.2, 14.6 - Math.abs(i - 2) * 0.6, (i % 2 ? 2.6 : -2.6), 0, 0, -1.0 + i * 0.28, 1, 1, 1.5);
    if (style === "short" || style === "ponytail" || style === "long") for (const z of [-5, 0, 5]) mk(sph(5), hair, hd, 7.4, 11.4, z, 0, 0, -0.4, 1.2, 0.62, 1.1);
    if (style === "long" || style === "crown") { mk(lathe([[8, -30], [11, -22], [12.4, -6], [12, 6]]), hair, hd, -4, 0, 0, 0, 0, 0, 0.86, 1, 0.98).material.side = THREE.DoubleSide; }
    if (S.tail || style === "ponytail") { tail = grp(hd, -11, 7, 0); mk(sph(4), glow, tail, -1, 0, 0, 0, 0, 0, 0.7); mk(lathe([[0, -38], [2.4, -32], [5, -18], [4.6, -6], [2.4, 0]]), hair, tail, -2, 0, 0, 0, 0, -0.25); }
  }
  if (S.headset) { for (const z of [-10.6, 10.6]) { mk(cyl(4.2, 4.2, 3), plate, hd, -0.6, 0.4, z, Math.PI / 2); mk(tor(3, 0.7), glow, hd, -0.6, 0.4, z * 1.16); } }
  if (S.beard) { const b = M({ color: S.beard, roughness: 0.8 }); mk(lathe([[0, -20], [4, -14], [7.6, -5], [8.4, 2], [0, 4]]), b, hd, 4.8, -8, 0, 0, 0, 0.12, 0.8, 1, 1); mk(box(2.2, 2.4, 9, 1), b, hd, 11.6, -5.8, 0); }
  if (S.glasses) for (const z of [-4.8, 4.8]) mk(tor(3.7, 0.55), trim, hd, 12.4, 1.6, z, 0, Math.PI / 2);
  if (style === "visor") mk(sph(13.2, 28, 8, Math.PI - 1.15, 2.3, 1.36, 0.36), M({ color: 0x100204, emissive: S.eyeGlow, emissiveIntensity: 1.8, roughness: 0.1 }), hd, 0.4, 3, 0, 0, 0, 0, 1, 1.05, 0.9);
  if (style === "mask_horn") { mk(sph(10.6, 22, 12, Math.PI - 1.2, 2.4, 1.6, 1.1), plate, hd, 2.8, -2.4, 0, 0, 0, 0, 1.02, 1, 0.94); for (const z of [-1, 1]) { mk(cone(3.4, 13), plate, hd, 3, 15, z * 8, z * 0.5, 0, -0.5); mk(cone(2, 11), trim, hd, 6.4, 23, z * 11.6, z * 0.35, 0, -0.25); } }
  if (style === "helm_full") { mk(sph(14, 28, 22), plate, hd, 0, 2.4, 0, 0, 0, 0, 1, 1.08, 0.9); mk(box(7, 15, 16, 3), plate, hd, 7.4, -5, 0); mk(box(3, 2.4, 17, 0.8), glow, hd, 12.6, 3, 0); mk(box(20, 5, 3, 1.4), trim, hd, -1, 16, 0); for (let i = 0; i < 4; i++) mk(box(1, 5, 1.2, 0.4), black, hd, 11, -7.4, -4.5 + i * 3); }
  if (style === "crown") { mk(tor(11.6, 1.4), trim, hd, -0.6, 10.4, 0, Math.PI / 2 + 0.15, 0, 0, 1, 0.92, 1); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; mk(cone(1.9, i % 2 ? 9 : 14), trim, hd, -0.6 + Math.cos(a) * 11.6, 15.5 + (i % 2 ? 0 : 2), Math.sin(a) * 10.6); } }
  if (style === "iron_hood") {                                  // the Sorcerer: same hood, scowling mask, medallions and cape as before, all in white
    const hoodM = M({ color: S.hood, emissive: 0x8fa8e0, emissiveIntensity: 0.2, roughness: 0.7, side: THREE.DoubleSide, bumpMap: LOW ? null : weave(), bumpScale: 0.5 });
    const inner = M({ color: 0x5a6480, roughness: 1, side: THREE.BackSide }); for (const [g, m] of [[20, hoodM], [19.4, inner]]) mk(sph(g, 36, 26, Math.PI + 0.86, 6.2832 - 1.72, 0, 2.5), m, hd, -1.4, 2.4, 0, 0, 0, 0.1, 1.06, 1.2, 0.9); mk(cone(12, 25, 18), hoodM, hd, -12, 19, 0, 0, 0, 0.9, 1, 1, 0.85); mk(tor(16.6, 1.9), hoodM, hd, 9.6, 2.6, 0, 0, Math.PI / 2, 0, 0.82, 1.28, 1.3); mk(sph(8), hoodM, torso, 9, 53, 0, 0, 0, 0, 0.9, 0.55, 2.1);
    const mask = M({ color: 0xb9c4da, roughness: 0.28, metalness: 0.75, emissive: 0x6f86b8, emissiveIntensity: 0.18 }); mk(sph(12.2, 26, 20), mask, hd, 2.6, 1.6, 0, 0, 0, 0, 0.92, 1.16, 0.84); mk(box(9, 11, 13, 3.4), mask, hd, 7, -8.6, 0, 0, 0, -0.1); mk(box(3, 12, 3.4, 1.2), mask, hd, 13.6, -0.8, 0, 0, 0, 0.14);
    const ey = M({ color: S.eyeGlow, emissive: S.eyeGlow, emissiveIntensity: 5 }); for (const z of [-1, 1]) { mk(box(3, 3.8, 7, 1), black, hd, 11.8, 2.4, z * 4.9, z * -0.3); mk(box(1.6, 1.7, 5.6, 0.6), ey, hd, 13.3, 2.3, z * 4.8, z * -0.3); mk(box(4, 2.6, 8, 1), mask, hd, 12.2, 5.9, z * 4.6, z * -0.42); mk(box(3, 4, 5, 1.6), mask, hd, 11.4, -3, z * 5.2, z * 0.4); } mk(box(2, 1.5, 8, 0.5), black, hd, 11.8, -9.2, 0);
    for (const z of [-1, 1]) { mk(cyl(6.4, 6.4, 2.4, 28), trim, torso, 10 * bulk, 50, z * 13, 0, 0, Math.PI / 2 - 0.2); mk(sph(3.2), glow, torso, 11.6 * bulk, 50.4, z * 13, 0, 0, 0, 0.6, 1, 1); } for (const r of [12, 15]) mk(tor(r, 1.1, Math.PI), trim, torso, 11.8 * bulk, 50, 0, 0, Math.PI / 2, Math.PI, 1, 0.72, 1);
    mk(lathe([[15, 20], [17, 8], [13, 0]]), hoodM, torso, -1, 50, 0, 0, 0, 0, 0.72, 0.6, 1.1);                                  // stand-up collar
  }
  // cloth
  let skirt = null, cape = null, capeBase = null;
  if (S.robe) skirt = mk(lathe([[25, -76], [21, -50], [16, -22], [12.4, -2], [11, 8]], 26), robeM, body, 0, 0, 0, 0, 0, 0, 0.82, 1, 1); if (divine) skirt = mk(lathe([[23, -42], [18.5, -22], [14, -4], [12, 6]], 28), robeM, body, 0, 0, 0, 0, 0, 0, 0.84, 1, 1);
  if (S.cape) { const cg = new THREE.PlaneGeometry(divine ? 62 : 46, divine ? 124 : 104, 8, 12); cg.translate(0, divine ? -62 : -52, 0); cg.rotateY(-Math.PI / 2); const cm = M({ color: S.cape, emissive: divine ? 0x8fa8e0 : 0, emissiveIntensity: 0.2, roughness: 0.78, side: THREE.DoubleSide, bumpMap: LOW ? null : weave(), bumpScale: 0.5 }); cape = mk(cg, cm, torso, -10 * bulk, 54, 0); capeBase = cg.attributes.position.array.slice(); }

  if (divine) { const key = new THREE.PointLight(0xffffff, 11, 7, 1.4); key.position.set(150, 150, 110); body.add(key); }     // his own light, so the white robes always shine
  // halo and wings of light
  const aura = divine || S.halo ? grp(body, 0, 0, 0) : null, rings = [], blades = [];
  if (aura) {
    const add = (c, o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(divine ? 1.5 : 1.7), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const [r, t, n] of divine ? [[62, 1.3, 24], [50, 0.8, 12], [78, 0.7, 36]] : [[46, 1, 16], [34, 0.8, 10]]) { const g = grp(aura, -24, divine ? 64 : 40, 0); g.rotation.y = Math.PI / 2; const spin = grp(g); mk(tor(r, t), add(S.glow, 0.95), spin).castShadow = false; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; mk(box(1.6, i % 3 ? 5 : 11, 0.8, 0.3), add(i % 3 ? S.glow : S.trim, 0.9), spin, Math.cos(a) * (r + 5), Math.sin(a) * (r + 5), 0, 0, 0, a - Math.PI / 2).castShadow = false; } rings.push(spin); }
    if (divine) for (let i = 0; i < 8; i++) { const s = i < 4 ? 1 : -1, k = i % 4, b = grp(aura, -20, 60, 0); mk(cone(4.2, 74 - k * 8, 4), add(0xeaf2ff, 0.62), b, 0, 58, 0, 0, 0, 0, 0.35, 1, 1).castShadow = false; b.userData = { s, k }; blades.push(b); }
  }

  let yw = null, last = null, stateKey = ""; const flat = new THREE.Color(), WHITE = new THREE.Color(0xffffff);
  return {
    root, power: 0,
    update(dt, t, rig, flip, alpha) {
      const p = rig.pose, want = flip ? Math.PI + 0.5 : -0.5; if (yw == null) yw = want; yw += (want - yw) * Math.min(1, dt * 14); yaw.rotation.y = yw + ((1 - p.sx) / 2) * Math.PI * (flip ? -1 : 1);
      const hover = divine && !rig.isPlaying() ? 10 + Math.sin(t * 1.4) * 5 : divine ? 6 : 0;
      body.position.set(p.bx, 80 - p.by + hover, 0); body.rotation.z = -p.br; torso.rotation.z = -p.tr; torso.rotation.y = Math.max(-0.5, Math.min(0.5, p.tr * 0.7)); head.rotation.z = -p.hd + p.br * 0.5 + p.tr * 0.4;
      armF.s.rotation.set(0.1, 0, -p.fS); armF.e.rotation.z = -p.fE; armB.s.rotation.set(-0.1, 0, -p.bS); armB.e.rotation.z = -p.bE; legF.c.rotation.z = -p.fH; legF.k.rotation.z = -p.fK; legB.c.rotation.z = -p.bH; legB.k.rotation.z = -p.bK;
      const g = rig.glowV || 0; for (const a of [armF, armB]) { a.fire.visible = g > 0.05; if (g > 0.05) a.fire.scale.setScalar((9 + 8 * g) * (0.9 + 0.12 * Math.sin(t * 40))); }
      const x = root.position.x, vx = last == null || !dt ? 0 : (x - last) / dt; last = x; const run = Math.min(1, Math.abs(vx) / 3);
      if (cape && !(LOW && Math.random() < 0.5)) { const a = cape.geometry.attributes.position, b = capeBase; for (let i = 0; i < a.count; i++) { const y = -b[i * 3 + 1] / 100, z = b[i * 3 + 2]; a.array[i * 3] = b[i * 3] - y * (6 + run * 46 + (divine ? 22 : 0)) - Math.sin(t * (3 + run * 5) + y * 4 + z * 0.06) * y * (4 + run * 5); a.array[i * 3 + 1] = b[i * 3 + 1] + y * y * run * 26; a.array[i * 3 + 2] = z * (1 + y * 0.35) + Math.sin(t * 2.2 + y * 5) * y * 3; } a.needsUpdate = true; if (!LOW) cape.geometry.computeVertexNormals(); }
      if (skirt) skirt.rotation.z = (p.fH + p.bH) * -0.2 + Math.sin(t * 2) * 0.02; if (tail) tail.rotation.z = -0.1 - run * 0.7 + Math.sin(t * 3) * 0.08;
      if (aura) { const pw = this.power; rings.forEach((r, i) => { r.rotation.z += dt * (i % 2 ? -0.5 : 0.35) * (1 + pw); r.scale.setScalar(1 + pw * 0.16 + Math.sin(t * 1.5 + i) * 0.02); }); blades.forEach((b) => { const { s, k } = b.userData; b.rotation.set(s * (0.5 + k * 0.36 + Math.sin(t * 1.3 + k) * 0.05) * (0.75 + pw * 0.18), 0, 0.12); b.scale.setScalar(1 + pw * 0.2); }); }
      const im = rig.all[0], fill = im && im.tintFill && im.isTinted, tint = im && im.isTinted && !fill ? im.tintTopLeft : null, key = fill + "|" + tint + "|" + alpha.toFixed(2);
      if (key !== stateKey) { stateKey = key; for (const m of mats) { const u = m.userData; m.color.copy(u.c); m.emissive.copy(u.e); m.emissiveIntensity = u.i; if (fill) { m.emissive.copy(WHITE); m.emissiveIntensity = 0.9; } else if (tint != null) m.color.multiply(flat.setHex(tint & 0xffffff)); const tr = alpha < 0.98; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = alpha; } }
    },
  };
}
