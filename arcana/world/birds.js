// Flocks that circle over the land. Everything moves on the graphics chip, so they cost almost nothing.
import * as THREE from "three";
import { U } from "./look.js";
export function makeBirds(at, places) {
  const pos = [], wing = []; const tri = (a, b, c) => { for (const [x, y, z, w] of [a, b, c]) { pos.push(x, y, z); wing.push(w); } };
  tri([0, 0, 0.34, 0], [0.05, 0, -0.1, 0], [-0.05, 0, -0.1, 0]); tri([0.05, 0, -0.1, 0], [0, 0, -0.42, 0], [-0.05, 0, -0.1, 0]); tri([0, 0, -0.2, 0], [0.09, 0, -0.44, 0], [-0.09, 0, -0.44, 0]);
  for (const s of [-1, 1]) { tri([0.02 * s, 0, 0.14, 0], [0.34 * s, 0, 0.17, 0.5], [0.03 * s, 0, -0.12, 0]); tri([0.34 * s, 0, 0.17, 0.5], [0.36 * s, 0, -0.06, 0.5], [0.03 * s, 0, -0.12, 0]); tri([0.34 * s, 0, 0.17, 0.5], [0.78 * s, 0, -0.08, 1], [0.36 * s, 0, -0.06, 0.5]); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("wing", new THREE.Float32BufferAttribute(wing, 1));
  const c = [], o = []; places.forEach((q, f) => { const n = 5 + (f * 3) % 5, h = at(q.x, q.z) + 24 + (f % 3) * 9; for (let i = 0; i < n; i++) { c.push(q.x, h, q.z, 26 + (f % 4) * 9); o.push(f * 1.7 + i * 0.13 + Math.random() * 0.06, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 5, Math.random() * 6.28); } });
  g.setAttribute("c", new THREE.InstancedBufferAttribute(new Float32Array(c), 4)); g.setAttribute("o", new THREE.InstancedBufferAttribute(new Float32Array(o), 4)); g.instanceCount = c.length / 4;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: U.t }, vertexShader: /* glsl */`attribute float wing; attribute vec4 c,o; uniform float t; varying float l;
    void main(){ float a=o.x+t*7.5/c.w, r=c.w+o.y+5.*sin(t*.13+o.x*2.), fl=smoothstep(-.35,.25,sin(t*.42+o.w)), b=sin(t*8.5+o.w)*(.25+.6*fl)*fl+.16; vec3 p=position*1.15; float s=sign(p.x); p.y+=abs(p.x)*sin(b*(.7+.5*wing)); p.x*=cos(b*.8); p.y-=p.x*.38;
    vec3 f=vec3(-sin(a),0.,cos(a)), k=vec3(cos(a),0.,sin(a)); vec3 w=vec3(c.x,c.y+o.z+2.5*sin(t*.21+o.w),c.z)+k*r+f*p.z+vec3(0.,p.y,0.)-k*p.x; l=.5+.5*s*sin(b); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, fragmentShader: "varying float l; void main(){ gl_FragColor=vec4(mix(vec3(.05,.052,.06),vec3(.16,.14,.12),l),1.); }" });
  const x = new THREE.Mesh(g, m); x.frustumCulled = false; return x;
}
