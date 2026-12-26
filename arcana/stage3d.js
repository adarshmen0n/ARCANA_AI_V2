// ARCANA in 3D. The game logic (moves, combos, stations, lessons) runs exactly as before; this file draws it with real 3D characters, worlds, lights and shadows.
// The plane z = 0 of the 3D camera matches the 2D game pixel for pixel, so name labels, damage numbers and sparks from the 2D layer land in the right place.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { buildHuman } from "./people3d.js";
import { WORLDS } from "./worlds3d.js";
import { openArcade } from "./arcade3d.js";
import { makeStation, makeExit, makeOrb } from "./props3d.js";

const W = 1280, H = 720, GROUND = 600, U = 0.01, DIST = 11.5;
const LOW = typeof Art !== "undefined" ? Art.LOW : matchMedia("(pointer: coarse)").matches;
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

class Stage {
  constructor(parent) {
    this.parent = parent; this.LOW = LOW;
    const cv = (this.canvas = document.createElement("canvas")); cv.id = "game3d"; cv.style.cssText = "position:absolute;left:0;top:0;z-index:0;pointer-events:none"; parent.prepend(cv);
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: LOW, powerPreference: "high-performance" }));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = !LOW; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(); this.camera.matrixAutoUpdate = true;
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.45;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x202020, 1); this.scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xffffff, 2.4)); sun.castShadow = !LOW; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 9, bottom: -3, near: 1, far: 40 }); this.scene.add(sun, sun.target);
    this.rim = new THREE.DirectionalLight(0x39ff14, 1); this.scene.add(this.rim, this.rim.target);
    this.fill = new THREE.PointLight(0xffffff, 7, 7, 1.6); this.scene.add(this.fill);
    this.rigs = new Set(); this.props = new Map(); this.fx = []; this.t = 0; this.world = null; this.look = { x: 0, y: 0 }; this.scale = LOW ? 0.8 : 1; this.slow = 0; this.fps = 60; this.warm = 0; this.shakeT = 0; this.shakeP = 0;
    if (!LOW) {
      const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.composer = new EffectComposer(r, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera)); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.4, 0.95); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    }
  }

  // ---- worlds ----
  setTheme(name, variant = 0) {
    const key = WORLDS[name] ? name : "neon_grid"; if (this.world && this.world.key === key + variant) return;
    if (this.world) { this.scene.remove(this.world.root); this.world.root.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
    const w = WORLDS[key]({ LOW, variant }); w.key = key + variant; w.root = new THREE.Group(); this.world = w;
    for (const L of w.layers) { L.copies = []; const n = LOW ? Math.min(L.n || 3, 3) : L.n || 3; for (let i = 0; i < n; i++) { const c = i ? L.group.clone() : L.group; L.copies.push(c); w.root.add(c); } }
    if (w.sky) w.root.add(w.sky); if (w.near) w.root.add(w.near); this.scene.add(w.root);
    const N = [1, 0.8, 0.62, 0.95, 0.75, 0.7, 0.85][variant % 7], tint = new THREE.Color([0xffffff, 0xffb48a, 0x8fa6ff, 0xe4f4ff, 0xc9a0ff, 0xb8ffc0, 0xff9a9a][variant % 7]);   // later visits: dusk, storm, snow, ...
    this.scene.fog = new THREE.FogExp2(new THREE.Color(w.fog).multiply(tint), w.fogDensity);
    this.hemi.color.set(w.hemi[0]).multiply(tint); this.hemi.groundColor.set(w.hemi[1]); this.hemi.intensity = w.hemi[2] * N; this.sun.color.set(w.sun[0]).multiply(tint); this.sun.intensity = w.sun[1] * N; this.sunDir = v3(...w.sun[2]).normalize();
    this.rim.color.set(w.rim); this.rim.intensity = w.rimPower || 1; this.fill.color.set(w.rim).lerp(new THREE.Color(0xffffff), 0.75); if (this.bloom) { this.bloom.strength = w.bloom || 0.5; this.bloom.threshold = w.glowFrom || 0.95; } this.scene.environmentIntensity = w.env || 0.45; this.renderer.toneMappingExposure = (w.exposure || 1.05);
    if (w.sky) w.sky.material.uniforms.tint.value.copy(tint);
    this.weather(w.particles || {}, [null, "embers", "rain", "snow", null, "rain", "embers"][variant % 7]);
  }
  weather(p, kind) {
    if (this.dust) { this.scene.remove(this.dust); this.dust.geometry.dispose(); }
    const o = { embers: { color: 0xff8a3a, vy: 0.9, size: 0.07, n: 320 }, rain: { color: 0xaecbff, vy: -13, size: 0.05, n: 900 }, snow: { color: 0xffffff, vy: -0.9, size: 0.09, n: 700 } }[kind] || { color: 0xffffff, vy: 0.15, size: 0.05, n: 260, ...p };
    const n = LOW ? o.n / 3 | 0 : o.n, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = Math.random() * 30; a[i * 3 + 1] = Math.random() * 12; a[i * 3 + 2] = -14 + Math.random() * 20; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(a, 3));
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, cx: { value: 0 }, vy: { value: o.vy }, col: { value: new THREE.Color(o.color) }, size: { value: o.size }, px: { value: 400 } },
      vertexShader: `uniform float t,cx,vy,size,px; varying float a; void main(){ vec3 p=position; float h=fract(sin(position.x*91.7+position.z)*4375.5); p.x=cx-15.+mod(p.x+sin(t*.6+h*30.)*.5-cx,30.); p.y=mod(p.y+t*vy*(.6+h),12.); vec4 m=modelViewMatrix*vec4(p,1.); a=(.35+.65*abs(sin(t*(1.+h)+h*40.)))*smoothstep(0.,1.,p.y); gl_PointSize=size*px*(.5+h)/-m.z; gl_Position=projectionMatrix*m; }`,
      fragmentShader: `uniform vec3 col; varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(col*1.4,a*smoothstep(.5,0.,d)); }` }));
    this.dust.frustumCulled = false; this.scene.add(this.dust);
  }

  // ---- characters: every 2D skeleton gets a 3D body that follows its joints ----
  addRig(rig) { rig.body3d = null; this.rigs.add(rig); }
  syncRig(rig, dt) {
    const root = rig.root; if (!root.scene) { if (rig.body3d) this.scene.remove(rig.body3d.root); this.rigs.delete(rig); return; }
    let vis = true, alpha = 1; for (let o = root; o; o = o.parentContainer) { vis = vis && o.visible; alpha *= o.alpha; }
    const m = root.getWorldTransformMatrix(), sc = Math.hypot(m.c, m.d), dead = !vis || alpha < 0.02, off = Math.abs(m.tx - this.camX - W / 2) > 1500;
    if (dead || off) { if (rig.body3d) rig.body3d.root.visible = false; return; }
    if (!rig.body3d) { rig.body3d = buildHuman(rig.id, rig.spec, LOW); this.scene.add(rig.body3d.root); }
    const b = rig.body3d, flip = m.a * m.d - m.b * m.c < 0, rot = Math.atan2(-m.c, m.d); b.root.visible = true;
    b.root.position.set(m.tx * U, (GROUND + 6 - m.ty) * U, rig.id.startsWith("hero") ? 0.12 : -0.05); b.root.scale.setScalar(sc * U); b.root.rotation.z = -rot;
    b.update(dt, this.t, rig, flip, alpha);
  }

  // ---- one frame ----
  frame(o) {
    const dt = Math.min(o.dt, 0.05), cam = this.camera; this.t += dt; this.camX = o.camX;
    this.resize(o.canvas2d);
    const sway = o.sway || 0, k = Math.min(1, dt * 2.5); this.look.x += ((o.lookX || 0) + Math.sin(this.t * 0.35) * (0.35 + sway) - this.look.x) * k; this.look.y += ((o.lookY || 0) + Math.sin(this.t * 0.27) * 0.12 - this.look.y) * k;
    const cx = (o.camX + W / 2) * U + this.look.x, cy = 2.5 + this.look.y, d = DIST - (o.close || 0), n = 0.1, sx = (o.shakeX || 0) * U, sy = (o.shakeY || 0) * U;
    const l = o.camX * U - cx + sx, rr = l + W * U, t = GROUND * U - cy + sy, bt = t - H * U;
    cam.position.set(cx, cy, d); cam.rotation.set(0, 0, 0); cam.updateMatrixWorld(); cam.near = n; cam.far = 260;
    cam.projectionMatrix.makePerspective((l * n) / d, (rr * n) / d, (t * n) / d, (bt * n) / d, n, 260); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const fx = (o.focusX != null ? o.focusX : o.camX + W / 2) * U, S = this.sunDir || v3(0.4, 1, 0.5), tx = Math.round(fx * 4) / 4;
    this.sun.position.set(tx + S.x * 18, S.y * 18, S.z * 18); this.sun.target.position.set(tx, 0, 0); this.sun.target.updateMatrixWorld();
    this.rim.position.set(fx - S.x * 10, 4, -9); this.rim.target.position.set(fx, 1, 0); this.rim.target.updateMatrixWorld(); this.fill.position.set(fx + 0.8, 2, 2.6);
    const w = this.world;
    if (w) {
      for (const L of w.layers) { const base = cx * (L.follow || 0), P = L.period, i0 = Math.floor((cx - base) / P - L.copies.length / 2 + 1); L.copies.forEach((c, i) => { c.position.x = base + (i0 + ((((i - i0) % L.copies.length) + L.copies.length) % L.copies.length)) * P; }); }
      if (w.sky) { w.sky.position.x = cx; w.sky.material.uniforms.t.value = this.t; } if (w.near) w.near.position.x = cx; if (w.tick) w.tick(this.t, dt, cx);
    }
    if (this.dust) { const u = this.dust.material.uniforms; u.t.value = this.t; u.cx.value = cx; u.px.value = this.canvas.height; }
    for (const r of [...this.rigs]) this.syncRig(r, dt);
    this.fx = this.fx.filter((f) => { f.age += dt; const p = f.age / f.life; if (p >= 1) { this.scene.remove(f.o); f.o.traverse((x) => { if (x.material && x.material.dispose) x.material.dispose(); }); f.done && f.done(); return false; } f.step(p, dt); return true; });
    this.composer ? this.composer.render() : this.renderer.render(this.scene, cam);
    this.tune(dt, o.rawDt || dt);
  }
  resize(ref) {
    const el = ref || this.parent, s = ref ? ref.style : null, k = Math.max(el.clientWidth / W, el.clientHeight / H), w = ref ? parseFloat(s.width) || el.clientWidth : W * k, h = ref ? parseFloat(s.height) || el.clientHeight : H * k; if (!w || !h) return;
    const pr = Math.min(devicePixelRatio || 1, LOW ? 1 : 1.5) * this.scale, key = [w, h, pr, el.clientWidth, el.clientHeight, s && s.marginLeft, s && s.marginTop].join(); if (key === this.key) return; this.key = key;
    this.canvas.style.width = w + "px"; this.canvas.style.height = h + "px"; this.canvas.style.marginLeft = s ? s.marginLeft : (el.clientWidth - w) / 2 + "px"; this.canvas.style.marginTop = s ? s.marginTop : (el.clientHeight - h) / 2 + "px";
    const cap = Math.min(1, Math.sqrt((LOW ? 0.95e6 : 2.6e6) / (w * h * pr * pr))), q = pr * cap; this.renderer.setPixelRatio(q); this.renderer.setSize(w, h, false); if (this.composer) { this.composer.setPixelRatio(q); this.composer.setSize(w, h); }
  }
  tune(dt, raw) {                                             // slow computer: lower the resolution first, then shadows, then the glow
    if (document.hidden || raw > 0.4 || this.settled) return; this.fps += (1 / Math.max(raw, 0.001) - this.fps) * 0.03; this.warm += raw; if (this.warm < 4) return;
    const q = (n) => { this.scale = [1, 0.85, 0.72, 0.72, 0.6][n] * (LOW ? 0.8 : 1); this.sun.castShadow = !LOW && n < 3; };
    if (this.before && this.fps < this.before * 1.1) { q(this.level = this.level - 1); this.settled = true; return; }      // the last cut did not help (the screen or browser is the limit): undo it and stop
    if (this.fps < 40 && (this.level || 0) < 4) { this.before = this.fps; this.level = (this.level || 0) + 1; q(this.level); this.warm = 0; } else this.before = 0;
  }

  // ---- effects in the 3D world (all sizes in game pixels) ----
  add(o, life, step, done) { this.scene.add(o); this.fx.push({ o, life, step, done, age: 0 }); return o; }
  glow(color, opacity = 1) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }); }
  pillar(x, color = 0xffffff, width = 70, life = 1) {         // a column of light from the sky
    const g = new THREE.Group(), a = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 30, 24, 1, true), this.glow(color, 0.3)), b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 30, 20, 1, true), this.glow(0xffffff, 0.95)), r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 48), this.glow(color, 0.9)); r.rotation.x = -Math.PI / 2; r.position.y = -14.95; g.add(a, b, r);
    g.position.set(x * U, 15, 0); const w = width * U; return this.add(g, life, (p) => { const k = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85; a.scale.set(w * (0.4 + k), 1, w * (0.4 + k)); b.scale.set(w * k, 1, w * k); r.scale.setScalar(w * (1 + p * 5)); a.material.opacity = 0.28 * k; b.material.opacity = 0.6 * k; r.material.opacity = 1 - p; });
  }
  warn(x, color, width, life) {                              // where the next pillar will land
    const r = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), this.glow(color, 0.9)); r.rotation.x = -Math.PI / 2; r.position.set(x * U, 0.05, 0); return this.add(r, life, (p) => { r.scale.setScalar(width * U * (2.4 - 1.4 * p)); r.material.opacity = 0.35 + 0.6 * p; });
  }
  nova(x, y, color, size = 500, life = 0.9) {
    const g = new THREE.Group(), s = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), this.glow(color, 0.4)), r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 8, 80), this.glow(0xffffff, 1)); r.rotation.x = Math.PI / 2; g.add(s, r); g.position.set(x * U, (GROUND - y) * U, 0);
    return this.add(g, life, (p) => { const k = 1 - Math.pow(1 - p, 3); s.scale.setScalar(size * U * k * 0.6); r.scale.setScalar(size * U * k); s.material.opacity = 0.4 * (1 - p); r.material.opacity = 1 - p; });
  }
  spear(x0, y0, x1, y1, color, life = 0.45) {               // a blade of light; resolves when it lands
    return new Promise((res) => {
      const g = new THREE.Group(), a = new THREE.Mesh(new THREE.ConeGeometry(0.09, 1.5, 6), this.glow(0xffffff, 1)), b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.02, 2.6, 8, 1, true), this.glow(color, 0.5)), A = v3(x0 * U, (GROUND - y0) * U, 0.1), B = v3(x1 * U, (GROUND - y1) * U, 0.1); b.position.y = -1.6; g.add(a, b);
      g.quaternion.setFromUnitVectors(v3(0, 1, 0), B.clone().sub(A).normalize()); this.add(g, life, (p) => g.position.lerpVectors(A, B, p * p), res);
    });
  }
  debris(x, y, color, n = 40, size = 1) {
    const geo = new THREE.TetrahedronGeometry(0.11 * size), mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, transparent: true, roughness: 0.4 }), m = new THREE.InstancedMesh(geo, mat, n), P = [], V = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); m.frustumCulled = false;
    for (let i = 0; i < n; i++) { P.push(v3(x * U, (GROUND - y) * U, 0)); const a = Math.random() * 6.28, s = 2 + Math.random() * 6; V.push(v3(Math.cos(a) * s, 2 + Math.random() * 6, Math.sin(a) * s * 0.7)); }
    return this.add(m, 1.8, (p, dt) => { for (let i = 0; i < n; i++) { V[i].y -= 13 * dt; P[i].addScaledVector(V[i], dt); if (P[i].y < 0.06) { P[i].y = 0.06; V[i].y *= -0.35; V[i].x *= 0.7; V[i].z *= 0.7; } M.compose(P[i], Q.setFromEuler(E.set(i + p * 9, i * 2 + p * 7, 0)), v3(1, 1, 1).multiplyScalar(1 - p * p)); m.setMatrixAt(i, M); } m.instanceMatrix.needsUpdate = true; mat.opacity = 1 - p * p; });
  }
  destroy() { this.renderer.dispose(); this.canvas.remove(); }
}

// ------------------------------------------------------------------ hooks used by the 2D scenes
const api = {
  on: true, stage: null, THREE,
  attach(scene) {                                             // called from a Phaser scene's create()
    const parent = scene.game.canvas.parentNode; if (!this.stage || this.stage.parent !== parent) { if (this.stage) this.stage.destroy(); this.stage = new Stage(parent); }
    this.stage.rigs.clear(); scene.game.canvas.style.position = "relative"; scene.game.canvas.style.zIndex = 1; return this.stage;
  },
  hide(scene, objs) { for (const o of [].concat(objs)) if (o) scene.cameras.main.ignore(o); },
  rig(scene, rig) { if (!this.stage) return; scene.cameras.main.ignore(rig.root); this.stage.addRig(rig); },
  setTheme(name, variant) { if (this.stage) this.stage.setTheme(name, variant); },
  station(scene, e) {                                         // 3D version of a station; only its text label stays in the 2D layer
    const st = this.stage; e.root.list.forEach((o) => { if (o.type !== "Text") scene.cameras.main.ignore(o); }); const p = makeStation(e, THREE, RoundedBoxGeometry); if (!p) return; p.root.position.x = e.x * U; st.scene.add(p.root); st.props.set(e, p);
  },
  exit(scene, x) { scene.exit.list.forEach((o) => { if (o.type !== "Text") scene.cameras.main.ignore(o); }); const p = makeExit(THREE); p.root.position.x = x * U; this.stage.scene.add(p.root); this.stage.props.set(scene.exit, p); },
  orb(scene, o) { scene.cameras.main.ignore(o.g); o.p3 = makeOrb(THREE); o.p3.position.set(o.x * U, (GROUND - o.y) * U, 0); this.stage.scene.add(o.p3); },
  clear(scene) { const st = this.stage; if (!st) return; for (const p of st.props.values()) st.scene.remove(p.root); st.props.clear(); for (const o of scene.orbs || []) if (o.p3) st.scene.remove(o.p3); },
  sync(scene, delta, extra = {}) {
    const st = this.stage; if (!st) return; const sh = scene.cameras.main.shakeEffect, z = scene.cameras.main.zoom || 1, dt = scene.frozen ? 0 : (delta / 1000) * (scene.tscale || 1);
    for (const [e, p] of st.props) { const near = Math.abs(p.root.position.x / U - scene.camX - W / 2) < 1700; p.root.visible = near && !e.hidden && !p.gone; if (near) p.tick(st.t, dt, e); }
    for (const o of scene.orbs || []) if (o.p3) { const near = !o.got && Math.abs(o.x - scene.camX - W / 2) < 1100; o.p3.visible = near; if (near) { o.p3.rotation.y = st.t * 2 + o.ph; o.p3.position.y = (GROUND - o.y + Math.sin(st.t * 4 + o.ph) * 6) * U; } }
    st.frame({ dt, rawDt: delta / 1000, camX: scene.camX, canvas2d: scene.game.canvas, shakeX: sh.isRunning ? -sh._offsetX / z : 0, shakeY: sh.isRunning ? sh._offsetY / z : 0, focusX: scene.hx, ...extra });
  },
  arcade(sc) { return this.stage ? openArcade(this.stage, sc) : null; },      // a mini-game opens: draw it in 3D
  detach() { if (this.stage) { this.stage.destroy(); this.stage = null; } },
  lobby(scene) {                                              // glowing platform under the ranger on the home page
    const g = new THREE.Group(), st = this.stage, dk = new THREE.MeshStandardMaterial({ color: 0x1a2426, metalness: 0.9, roughness: 0.25 }), gl = new THREE.MeshStandardMaterial({ color: 0x39ff14, emissive: 0x39ff14, emissiveIntensity: 2 }), put = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.receiveShadow = o.castShadow = true; g.add(o); return o; };
    put(new THREE.CylinderGeometry(1.75, 1.95, 0.24, 64), dk, 0.0); const a = put(new THREE.TorusGeometry(1.75, 0.03, 8, 80), gl, 0.13), b = put(new THREE.TorusGeometry(1.2, 0.018, 8, 6), gl, 0.125); a.rotation.x = b.rotation.x = Math.PI / 2; st.scene.add(g); return { move(x) { g.position.x = x * U; b.rotation.z = st.t * 0.4; } };
  },
  backdrop(el, theme, actors = []) {                                      // a world on its own, behind the sign-in page
    const st = new Stage(el); st.setTheme(theme, 0);
    const cast = actors.map((a) => { const b = buildHuman(a.id, a.spec, LOW); st.scene.add(b.root); b.power = a.power || 0; return { ...a, b, rig: { pose: { ...a.pose }, glowV: a.glow || 0, all: [], isPlaying: () => false } }; }), act = (dt, x) => { for (const a of cast) { const p = a.rig.pose, s = Math.sin(st.t * 1.6 + a.x); p.by = s * 1.4; p.tr = (a.pose.tr || 0) + s * 0.02; p.fS = a.pose.fS + s * 0.05; p.bS = a.pose.bS - s * 0.05; a.b.root.position.set((x + a.x) * U, a.y || 0.06, a.z || 0); a.b.root.scale.setScalar(a.scale * U); a.b.update(dt, st.t, a.rig, !!a.left, 1); } }; let last = performance.now(), dead = false, x = 0; const ptr = { x: 0, y: 0 }, mv = (e) => { ptr.x = e.clientX / innerWidth - 0.5; ptr.y = e.clientY / innerHeight - 0.5; }; addEventListener("pointermove", mv);
    const loop = (n) => { if (dead || !el.isConnected) { if (!dead) { dead = true; st.destroy(); } removeEventListener("pointermove", mv); return; } requestAnimationFrame(loop); if (document.hidden) { last = n; return; } const dt = (n - last) / 1000; last = n; x += dt * 26; act(dt, x); st.frame({ dt, rawDt: dt, camX: x, sway: 1.2, lookX: ptr.x * 2, lookY: -ptr.y * 0.8 }); }; requestAnimationFrame(loop); return st;
  },
};
window.Stage3D = api; document.documentElement.classList.add("in3d");
