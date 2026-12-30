// Mixes recordings of real people into one pose, for the hero and for the people he fights. The fighting moves are cut by tools/world/fight.py.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
// what arms, chest and head do while somebody speaks: beats that never repeat the same way
export function gesture(t, w) {
  const n = (a, b) => 0.5 + 0.5 * Math.sin(t * a + b) * Math.sin(t * a * 0.43 + b * 1.7), up = (x) => x * x * (3 - 2 * x), r = up(n(1.9, 0.4)) * w, l = up(n(1.5, 2.6)) * w * 0.8, k = Math.sin(t * 6.1) * 0.05 * w;
  return [["Spine1", 0.03 * w * Math.sin(t * 1.3), 0.06 * w * Math.sin(t * 0.8), 0], ["Head", 0.07 * w * Math.sin(t * 3.1) * n(0.9, 1), 0.08 * w * Math.sin(t * 1.1), 0.05 * w * Math.sin(t * 0.7)],
    ["RightArm", "RightForeArm", -0.3, -1, 0.12 + 0.3 * r, 0.6 * w], ["LeftArm", "LeftForeArm", 0.3, -1, 0.1 + 0.25 * l, 0.6 * w], ["RightForeArm", "RightHand", 0.12 - 0.4 * n(1.3, 3), -0.75 + 0.95 * r + k, 0.95, w * (0.35 + 0.6 * r)], ["LeftForeArm", "LeftHand", -0.12 + 0.4 * n(1.1, 5), -0.8 + 0.9 * l - k, 0.95, w * (0.3 + 0.6 * l)]]; // a name in second place: turn this bone until its end points that way, seen from the body
}
// a person of the story who stands and talks to you
export function makeTalker(C) { const b = { w: 1, adds: [], t: Math.random() * 9, o: Math.random() * 6, say: 0, want: 0, open: 0 }; b.update = (dt) => { b.t += dt; b.say += (b.want - b.say) * Math.min(1, dt * 5); const e = Math.sin(b.t * 0.37 + b.o), h = Math.sin(b.t * 0.83 + b.o * 3), q = 1 - b.say; b.adds = [["Hips", 0, 0, e * 0.045], ["Spine", 0, 0, -e * 0.04], ["Neck", 0.02 * h, h * 0.07 * q, 0], ["Head", q * 0.09 * Math.max(0, Math.sin(b.t * 0.9 + b.o)) ** 6 * Math.sin(b.t * 7), h * 0.09 * q, -e * 0.04], ...gesture(b.t, b.say)]; b.open = b.say * speak(b.t); b.round = b.say * rounded(b.t); b.brow = b.say * brows(b.t); }; b.write = (P) => P.mixIn(C.idle, b.t / C.idle.sec, 1, true); return b; }
// The face: lids, brows, a jaw that opens at the lips, a smile, rounded lips. All done by the graphics card before the bones move the skin.
// c: middle of the left eye. f: closed eyes, open mouth, height of the lips under the eyes, half their width. k: size of this head
// e: inner end of the brows up, outer end up, smile, round lips. part: 0 skin, 1 brows and lashes, 2 teeth and tongue
// a hanging arm pushes the top of the shoulder outwards: take that bulge away. S: shoulder joint, E: elbow (left side)
export const SHOULDER = /* glsl */`vec3 deltoid(vec3 p,vec3 S,vec3 E){ vec3 q=vec3(abs(p.x),p.yz)-S, a=normalize(E-S), u=normalize(vec3(-a.y,a.x,0.)); float h=dot(q,u), l=dot(q,a); if(h<=0.) return p; float w=exp(-(l-.035)*(l-.035)/.0072); q-=u*h*w*.46; q+=S; return vec3(p.x<0.?-q.x:q.x,q.yz); }`;
export const FACE = /* glsl */`
float mouthIn=0.; /* below 0: eyelid that is closing */ vec3 livingFace(vec3 p,vec3 n,vec3 c,vec4 f,float k,vec4 e,int part){ vec3 d=(vec3(abs(p.x),p.yz)-c)/k; float X=abs(p.x)/k; if(d.y<-.25||d.y>.085||d.z<-.115) return p;
  float lid=0.; if(part!=2){
    if(f.x>.001&&part!=3){ float r=.0172, w=smoothstep(.026,.015,length(d.xy))*smoothstep(-.012,.0,d.z); if(d.y>-.0055&&w>0.){ float y=mix(d.y,-.0052,f.x*w*smoothstep(part==1?.0098:.0145,.006,d.y)); float q=r*r-d.x*d.x-y*y; if(q>0.) d.z=mix(d.z,max(d.z,sqrt(q)+.0011),f.x*w); d.y=y; lid=f.x*w; } }
    float b=smoothstep(.004,.016,d.y)*smoothstep(.075,.03,d.y)*smoothstep(-.05,-.01,d.z); d.y+=b*.0062*(e.x*smoothstep(.014,-.018,d.x)+e.y*smoothstep(-.012,.02,d.x));
    float ck=exp(-dot(vec2(d.x-.004,d.y+.034),vec2(d.x-.004,d.y+.034))/.0003)*smoothstep(-.03,-.005,d.z); d.y+=ck*e.z*.0022; d.z+=ck*e.z*.0026; }
  mouthIn=part==0?step(n.z,.05)*smoothstep(.0245,.02,d.z)*smoothstep(.062,.05,X)*smoothstep(-.02,-.03,d.y)*smoothstep(-.125,-.115,d.y)*step(-.04,d.z)-lid:0.;
  if(part==0){ vec2 q=vec2(X-f.w,d.y-f.z); float g=exp(-dot(q,q)/.00021)*smoothstep(-.03,-.005,d.z), m=smoothstep(f.w*1.7,f.w*.8,X)*smoothstep(.026,.012,abs(d.y-f.z))*smoothstep(-.03,-.005,d.z); d.y+=g*e.z*.0052; d.x+=g*e.z*.0034; d.z-=g*e.z*.0018; d.x-=m*e.w*X*.24; d.z+=m*e.w*.0042; }
  if(part==2) d.x+=X*-.08; if(part==2) d.z-=.0050+.008*(1.-smoothstep(.0,.02,f.y));
  if(f.y>.001&&part!=1&&part!=3){ float w; if(part==2) w=step(d.y,f.z-.0068); else { float g=.024*smoothstep(f.w*.7,f.w*1.3,X), y0=d.y-.011*n.y*smoothstep(.012,.004,abs(d.y-f.z)); w=smoothstep(f.z+g+.0002,f.z-g-.0002,y0)*smoothstep(-.085,-.03,d.z)*smoothstep(-.2,-.135,d.y)*(1.-.75*smoothstep(.062,.098,X)); float s=min(1.,X/(f.w*1.06)); w*=mix(1.-.96*s*s,1.,smoothstep(.004,.034,f.z-d.y)); }
    float a=f.y*w, co=cos(a), si=sin(a); vec2 q=d.yz-vec2(-.05,-.075); d.yz=vec2(-.05,-.075)+vec2(co*q.x-si*q.y,si*q.x+co*q.y); }
  d=d*k+c; return vec3(p.x<0.?-d.x:d.x,d.yz); }`;
// when a person blinks (0 open .. 1 shut), and how far the mouth opens while they speak
export const makeBlink = () => { const f = { next: Math.random() * 4, b: 9 }; return (dt) => { f.next -= dt; f.b += dt; if (f.next < 0) { f.b = 0; f.next = Math.random() < 0.16 ? 0.28 : 1.6 + Math.random() * 3.6; } const b = f.b; return b < 0.07 ? b / 0.07 : b < 0.11 ? 1 : b < 0.24 ? 1 - (b - 0.11) / 0.13 : 0; }; };
export const speak = (t) => Math.max(0, 0.42 + 0.5 * Math.sin(t * 15.1) + 0.35 * Math.sin(t * 9.3 + 1.7) + 0.2 * Math.sin(t * 23.7)) * (Math.sin(t * 2.1) + Math.sin(t * 3.7 + 1) > -1.1 ? 1 : 0.1);
// lips go round for some sounds, and the brows jump up when a word matters
export const rounded = (t) => Math.max(0, Math.sin(t * 6.7 + 0.6) * Math.sin(t * 4.1)), brows = (t) => Math.max(0, Math.sin(t * 1.35) * Math.sin(t * 0.73 + 2)) ** 2;
export function makePose(bones) {
  const NB = bones.length, LEG = bones.map((k) => /Hips|Leg|Foot|Toe/.test(k)), Q = new Float32Array(NB * 4), H = new Float32Array(3), K = new Float32Array(2), clear = () => { Q.fill(0); H.fill(0); K.fill(0); };
  // part: 0 = whole body, 1 = hips and legs, 2 = everything above
  const mixIn = (c, t, w, loop, part = 0) => { if (w < 0.001) return; const n = c.n, f = loop ? (((t % 1) + 1) % 1) * n : clamp(t, 0, 0.9999) * (n - 1), i = Math.floor(f), u = f - i, j = loop ? (i + 1) % n : Math.min(i + 1, n - 1), A = c.q;
    for (let b = 0; b < NB; b++) { if (part && (part === 1) !== LEG[b]) continue; const p = (i * NB + b) * 4, q = (j * NB + b) * 4, o = b * 4, s2 = A[p] * A[q] + A[p + 1] * A[q + 1] + A[p + 2] * A[q + 2] + A[p + 3] * A[q + 3] < 0 ? -1 : 1, x = A[p] * (1 - u) + A[q] * u * s2, y = A[p + 1] * (1 - u) + A[q + 1] * u * s2, z = A[p + 2] * (1 - u) + A[q + 2] * u * s2, v = A[p + 3] * (1 - u) + A[q + 3] * u * s2, s3 = Q[o] * x + Q[o + 1] * y + Q[o + 2] * z + Q[o + 3] * v < 0 ? -w : w; Q[o] += x * s3; Q[o + 1] += y * s3; Q[o + 2] += z * s3; Q[o + 3] += v * s3; }
    if (part === 2) return; for (let k = 0; k < 3; k++) H[k] += (c.h[i * 3 + k] * (1 - u) + c.h[j * 3 + k] * u) * w; for (let k = 0; k < 2; k++) K[k] += (c.c[i * 2 + k] * (1 - u) + c.c[j * 2 + k] * u) * w; };
  return { Q, H, K, NB, clear, mixIn };
}
// One fighter's body: fighting stance, steps, punches, block, being hit, falling, sitting up, standing up.
export function makeBody(C) {
  const GAIT = [C.stroll, C.walk, C.jog, C.run], b = { w: 0, want: 0, t: Math.random() * 9, ph: Math.random(), v: 0, m: 0, twist: 0, act: null, old: [], block: 0, blockOn: false, duck: 0, duckOn: false, flat: 0, fl: { x: 0, y: 0, z: 0, u: 0, v: 0, w: 0 }, f2: { x: 0, y: 0, z: 0 }, lf: 0, ls: 0, adds: [], fist: 0 };
  b.play = (name, rate = 1, o = {}) => { if (b.act) b.old.push({ ...b.act, w: b.act.w }); if (b.old.length > 3) b.old.shift(); b.act = { c: C[name], name, t: o.from || 0, rate, w: 0, fade: o.fade || 0.09, hold: !!o.hold, out: o.out || 0.92, done: false }; return b.act; };
  b.stop = () => { if (b.act) b.old.push(b.act); b.act = null; };
  b.flinch = (x, y, z) => { b.fl.u += x; b.fl.v += y; b.fl.w += z; };
  // vf, vs: speed forwards and to the side, seen from the body
  b.update = (dt, vf, vs) => { b.t += dt; b.w += (b.want - b.w) * Math.min(1, dt * 9); const v = Math.hypot(vf, vs); b.v += (v - b.v) * Math.min(1, dt * 12); b.m += (clamp((b.v - 0.08) / 0.6, 0, 1) - b.m) * Math.min(1, dt * 12); let a = v > 0.05 ? Math.atan2(vs, vf) : 0, back = 1; if (Math.abs(a) > 1.75) { back = -1; a -= Math.sign(a) * Math.PI; } b.twist += (clamp(a, -1.15, 1.15) * b.m - b.twist) * Math.min(1, dt * 9);
    let i = 0; while (i < 2 && b.v > GAIT[i + 1].speed) i++; b.gi = i; b.gu = clamp((b.v - GAIT[i].speed) / (GAIT[i + 1].speed - GAIT[i].speed), 0, 1); const stride = mix(GAIT[i].speed * GAIT[i].sec, GAIT[i + 1].speed * GAIT[i + 1].sec, b.gu) * clamp(b.v / GAIT[0].speed, 0.55, 1); b.ph += ((b.v * dt) / Math.max(stride, 0.3)) * back;
    if (b.act) { const x = b.act; x.t += (dt * x.rate) / x.c.sec; x.w = Math.min(1, x.w + dt / x.fade); if (x.t >= x.out && !x.hold) b.stop(); } for (const x of b.old) { x.t += (dt * x.rate) / x.c.sec; x.w -= dt / 0.2; } b.old = b.old.filter((x) => x.w > 0);
    b.block += ((b.blockOn ? 1 : 0) - b.block) * Math.min(1, dt * 20); b.duck += ((b.duckOn ? 1 : 0) - b.duck) * Math.min(1, dt * 14); const F = b.fl; for (const [p, q] of [["x", "u"], ["y", "v"], ["z", "w"]]) { F[q] += (-105 * F[p] - 11.5 * F[q]) * dt; F[p] = clamp(F[p] + F[q] * dt, -1.1, 1.1); }
    /* the chest follows the head a moment later; the body leans into every step */ for (const p of ["x", "y", "z"]) b.f2[p] += (F[p] - b.f2[p]) * Math.min(1, dt * 11); b.lf += (clamp(vf * 0.045, -0.2, 0.18) - b.lf) * Math.min(1, dt * 9); b.ls += (clamp(vs * 0.055, -0.26, 0.26) - b.ls) * Math.min(1, dt * 9);
    b.flat += ((b.act && /fall|sit/.test(b.act.name) ? 1 : 0) - b.flat) * Math.min(1, dt * 8); };
  // W: how much of the pose is fighting. alone: this body has no other source of movement, so standing and walking come from here too
  b.write = (P, W, alone) => { const A = b.act ? b.act.w * b.act.w * (3 - 2 * b.act.w) : 0; let rem = 1; const part = []; if (b.act) { part.push([b.act, A]); rem -= A; } for (const x of b.old) { const k = rem * clamp(x.w, 0, 1); part.push([x, k]); rem -= k; }
    const legs = (w) => { P.mixIn(GAIT[b.gi], b.ph, w * (1 - b.gu), true, 1); P.mixIn(GAIT[b.gi + 1], b.ph, w * b.gu, true, 1); }, free = W * rem, B = b.block, g = b.t / C.guard.sec;
    if (alone && W < 0.999) { const n = 1 - W; P.mixIn(C.idle, b.t / C.idle.sec, n * (1 - b.m), true); P.mixIn(GAIT[b.gi], b.ph, n * b.m * (1 - b.gu), true); P.mixIn(GAIT[b.gi + 1], b.ph, n * b.m * b.gu, true); }
    const s = b.m * 0.88; P.mixIn(C.guard, g, free * (1 - s), true, 1); legs(free * s); P.mixIn(C.guard, g, free * (1 - B), true, 2); P.mixIn(C.block, b.t / C.block.sec, free * B, true, 2); for (const [x, w] of part) P.mixIn(x.c, x.t, w * W, false); P.H[1] -= (b.duck * 0.2 + (Math.abs(b.f2.x) + Math.abs(b.f2.y) * 0.5) * 0.09 * rem - Math.sin(b.t * 5.2) * 0.009 * rem * (1 - b.m)) * W;
    // a punch: turn away first, throw the whole body behind it, swing past the target
    const x = b.act, hit = x?.c.hit !== undefined, k = hit ? (x.t - x.c.hit) * x.c.sec : 0, big = !hit ? 0 : x.name === "heavy" ? 1.7 : x.name === "jab" ? 0.6 : 1.1, wind = hit ? Math.exp(-(((k + 0.15) / 0.075) ** 2)) : 0, blow = hit ? (k < 0.03 ? Math.exp(-(((k - 0.03) / 0.06) ** 2)) : Math.exp(-(((k - 0.03) / 0.17) ** 2))) : 0, pw = (blow * 0.2 - wind * 0.16) * big * -(x?.c.side || 1) * A * W, go = (blow * -0.1 - wind * 0.05) * big * A * W; /* the chest comes up into the punch, so that it lands high */
    const y = b.twist * free, F = b.fl, G = b.f2, D = b.duck * W, a = b.adds, up = 1 - b.flat, lf = b.lf * W * up, ls = b.ls * W * up, fly = (Math.abs(G.x) + Math.abs(G.y)) * 0.8 * W * rem; a.length = 0;
    a.push(["Hips", -G.x * 0.14 + lf * 0.4, y + pw * 0.5, -ls * 0.4], ["Spine", -G.x * 0.55 + D * 0.3 + B * free * 0.07 + go * 0.6 + lf * 0.4, -y * 0.6 + G.y * 0.5 + pw * 0.6, G.z * 0.24 - ls * 0.4 - D * Math.sign(b.ls) * 0.12], ["Spine1", -G.x * 0.46 + D * 0.2 + go * 0.4 + lf * 0.2, -y * 0.4 + G.y * 0.4 + pw * 0.6, G.z * 0.18 - ls * 0.2], ["Head", -F.x * 0.95 - D * 0.3 - go * 0.6 - lf * 0.5, F.y * 0.8 - pw * 1.1, F.z * 0.46 + ls * 0.4], ["LeftArm", -fly * 0.35, 0, fly], ["RightArm", -fly * 0.35, 0, -fly]); };
  b.update(0.001, 0, 0); return b;
}
