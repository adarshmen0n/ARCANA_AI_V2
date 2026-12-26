// The Sorcerer, the final boss: his arrival, his powers, his phases and his fall. Works in 3D (scene.stage3d) and, with simpler effects, in the 2D view.
const Sorcerer = (() => {
  const G = Art.GROUND, WHITE = 0xeaf2ff, GOLD = 0xffe2a0, wait = (ms) => new Promise((r) => setTimeout(r, ms)), rnd = (a, b) => a + Math.random() * (b - a);
  const LINES = {
    enter: ["So. You climbed above the clouds.", "Every page you studied has led you to me."],
    p2: ["Impressive. Now kneel before the light.", "ASCENSION"], p3: ["No mortal has seen this and stayed standing.", "JUDGEMENT"],
  };
  function say(text, big) {                                  // cinematic line across the screen
    const d = document.createElement("div"); d.className = "sorc" + (big ? " big" : ""); d.textContent = text; document.getElementById("frame").appendChild(d); requestAnimationFrame(() => d.classList.add("in"));
    return wait(big ? 1500 : 1900).then(() => { d.classList.remove("in"); setTimeout(() => d.remove(), 500); });
  }
  const power = (ent, v) => { const b = ent.rig && ent.rig.body3d; if (b) b.power = v; };
  function pillar(scene, x, col, w = 80, life = 1) {
    if (scene.stage3d) scene.stage3d.pillar(x, col, w, life);
    else { const r = scene.add.rectangle(x, G / 2, w, G, col, 0.8).setBlendMode(Phaser.BlendModes.ADD).setDepth(17); scene.tweens.add({ targets: r, scaleX: 0, alpha: 0, duration: life * 800, onComplete: () => r.destroy() }); }
    Fight.impact(scene, x, G - 20, col, 1.1);
  }
  const nova = (scene, x, y, col, size, life) => { if (scene.stage3d) scene.stage3d.nova(x, y, col, size, life); else Fight.impact(scene, x, y, col, size / 160); };
  const spear = (scene, x0, y0, x1, y1, col, life) => (scene.stage3d ? scene.stage3d.spear(x0, y0, x1, y1, col, life) : scene.shoot(x0, y0, x1, y1, col, 1.2, life * 1000));

  // ---- he comes down from the sky ----
  async function enter(scene, ent) {
    scene.divine = true; ent.phase = 1; Sound.setMood("heaven"); const r = ent.root, y0 = r.y, cam = scene.cameras.main;
    r.y = y0 - 760; r.setVisible(true); await wait(500); say(LINES.enter[0]); Sound.choir(); pillar(scene, r.x, GOLD, 190, 3.4); cam.shake(900, 0.004);
    await scene.tw({ targets: r, y: y0, duration: 2800, ease: "Sine.inOut" });
    cam.flash(300, 255, 255, 255); cam.shake(420, 0.014); nova(scene, r.x, G - 20, WHITE, 720, 1.2); if (scene.stage3d) scene.stage3d.debris(r.x, G - 10, "#ffffff", 40, 1); Sound.boss(); power(ent, 1); setTimeout(() => power(ent, 0), 1500);
    await say(LINES.enter[1]);
  }

  // ---- at one third and two thirds of the way he grows stronger ----
  async function phase(scene, ent, ratio) {
    if (ratio < 0.12) { ent.phase = 1; power(ent, 0); } const want = ratio >= 0.67 ? 3 : ratio >= 0.34 ? 2 : 1; if (want <= (ent.phase || 1) || ratio >= 1) return; ent.phase = want;
    const L = LINES["p" + want], r = ent.root, y0 = r.y, cam = scene.cameras.main; Sound.choir(); ent.rig.hold("float"); power(ent, want - 1);
    say(L[0]); await scene.tw({ targets: r, y: y0 - 130, duration: 1100, ease: "Sine.inOut" });
    for (let i = 0; i < 2 + want; i++) { pillar(scene, r.x + (i - (1 + want) / 2) * 150, i % 2 ? GOLD : WHITE, 60, 1.1); await wait(110); }
    cam.flash(260, 255, 255, 255); cam.shake(500, 0.013); nova(scene, r.x, r.y - 200, want === 3 ? GOLD : WHITE, 900, 1.3); Sound.boss(); await say(L[1], true);
    await scene.tw({ targets: r, y: y0, duration: 600, ease: "Sine.inOut" }); ent.rig.release();
  }

  // ---- wrong answer: one of his powers ----
  async function judgement(scene, ent, hit) {
    const n = ent.phase || 1, xs = [0, -170, 170, -330].slice(0, n + 1).map((d) => scene.hx + d); Sound.cast(); ent.rig.glowPulse(1); ent.rig.play("cast");
    for (const x of xs) if (scene.stage3d) scene.stage3d.warn(x, WHITE, 70, 0.75); await wait(720);
    for (const x of xs.slice(1)) { pillar(scene, x, GOLD, 60, 0.8); await wait(90); } pillar(scene, xs[0], WHITE, 120, 1.1); Sound.boss(); hit(scene, ent, "cast"); ent.rig.glowPulse(0); await wait(420);
  }
  async function rain(scene, ent, hit) {
    const n = 6 + (ent.phase || 1) * 4; Sound.cast(); ent.rig.glowPulse(1); ent.rig.play("cast"); const jobs = [];
    for (let i = 0; i < n; i++) { const last = i === n - 1, x = last ? scene.hx : scene.hx + rnd(-300, 300); jobs.push(spear(scene, x + 420, G - 760, x, G - (last ? 90 : 6), i % 2 ? GOLD : WHITE, 0.42).then(() => { Fight.impact(scene, x, G - 14, WHITE, 0.7); Sound.hit(); if (last) hit(scene, ent, "cast"); })); await wait(75); }
    await Promise.all(jobs); ent.rig.glowPulse(0);
  }
  async function burst(scene, ent, hit) {
    const r = ent.root, y0 = r.y; Sound.choir(); ent.rig.hold("float"); power(ent, 2); await scene.tw({ targets: r, y: y0 - 150, duration: 520, ease: "Sine.out" });
    ent.rig.release(); ent.rig.play("slam"); await wait(230); await scene.tw({ targets: r, y: y0, duration: 150, ease: "Quad.in" }); nova(scene, r.x, G - 20, WHITE, 1500, 1.1); Fight.shockwave(scene, r.x, WHITE); Sound.boss(); await wait(210); hit(scene, ent, "slam"); power(ent, (ent.phase || 1) - 1); await wait(350);
  }
  let k = 0; const attack = (scene, ent, hit) => [judgement, rain, burst][k++ % 3](scene, ent, hit);

  // ---- right answer: the hero answers with punches, a volley of light, or a leap out of the sky ----
  async function leap(scene, ent) {
    const h = scene.hero, p = () => ({ x: ent.root.x - 40, y: ent.root.y - 110 * ent.sc }); Sound.whoosh(); h.glowPulse(1.2); h.hold("air");
    await scene.tw({ targets: scene, hy: G - 300, hx: ent.home + 150, duration: 380, ease: "Cubic.out" }); const jobs = [];
    h.release(); h.play("cast"); for (let i = 0; i < 5; i++) { const o = h.orbWorld(), q = p(); jobs.push(spear(scene, o.x, o.y, q.x + rnd(-30, 30), q.y + rnd(-60, 60), 0x39ff14, 0.24).then(() => { Fight.impact(scene, q.x, q.y, 0x39ff14, 1.1); ent.rig.flash(); ent.rig.play("hurt"); Sound.hit(); scene.cameras.main.shake(110, 0.007); })); await wait(80); }
    await Promise.all(jobs); h.glowPulse(0); await scene.tw({ targets: scene, hy: G, hx: ent.home, duration: 380, ease: "Quad.in" });
  }
  let m = 0; const heroAttack = (scene, ent) => { const t = m++ % 3; return t === 0 ? Fight.heroAttack(scene, ent, "martial") : t === 1 ? Fight.heroAttack(scene, ent, "magic") : leap(scene, ent); };

  // ---- the end: he breaks into light ----
  function fall(scene, x, y) {
    say("The light... is yours now."); Sound.choir(); for (let i = 0; i < 7; i++) setTimeout(() => { pillar(scene, x + rnd(-420, 420), i % 2 ? GOLD : WHITE, rnd(40, 110), 1.2); if (i % 3 === 0) nova(scene, x, y, i ? GOLD : WHITE, 700 + i * 130, 1.4); if (scene.stage3d && i % 4 === 0) scene.stage3d.debris(x, y, "#ffffff", 50, 1.2); }, i * 200);
  }
  return { enter, phase, attack, heroAttack, fall };
})();
