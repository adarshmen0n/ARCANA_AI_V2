// The crews who try to stop the player. The story picks the crew that fits the notes (server/story.py, CREWS); the clothes are painted here and the hats are built here.
import * as THREE from "three";
import { solid, solidMaterial } from "./city.js";
export const CREWS = ["", "poachers", "loggers", "polluters", "smugglers", "hackers", "guards", "agents", "scientists", "relics", "saboteurs"];
// q = place on the body, 1 = as tall as the person. part: 0 skin, 1 and 2 clothes, 3 hair, 4 shoes
export const OUTFIT = /* glsl */`
  float o3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); float s=0.; for(int k=0;k<8;k++){ vec3 o=vec3(float(k&1),float((k>>1)&1),float((k>>2)&1)); vec3 w=mix(1.-f,f,o); s+=w.x*w.y*w.z*fract(sin(dot(i+o,vec3(127.1,311.7,74.7)))*43758.5453); } return s; }
  vec3 outfit(int s,float part,vec3 q,vec3 c){ bool hand=part<.5&&q.y<.80&&abs(q.x)>.12, cloth=part>.5&&part<2.5; if(part>3.5&&part<4.5) return (s==1||s==2||s==3||s==9?vec3(.055,.028,.014):vec3(.012))*(.6+dot(c,vec3(1.2))); if(part>2.5&&part<3.5&&s!=7&&s!=8&&(q.y>.948||(q.z>.022&&q.y>.86))) discard; /* no fringe under a cap: it hid the face */ if(!cloth&&!hand) return part<.5?c*vec3(.95,.86,.80):c;
    float l=dot(c,vec3(.3,.59,.11)), d=hand?1.:clamp(.62+l*1.5,.62,1.35), up=smoothstep(.555,.565,q.y+q.z*.05), n=o3(q*vec3(60.,48.,60.)); vec3 a=vec3(.03),b=vec3(.02); bool belt=!hand&&abs(q.y-.56)<.011;
    if(s==1){ float m=o3(q*15.)*.65+o3(q*34.)*.35; a=m<.42?vec3(.035,.045,.018):m<.52?vec3(.10,.10,.045):m<.6?vec3(.17,.14,.075):vec3(.055,.038,.02); b=a*.8; }
    else if(s==2){ vec2 g=abs(fract(vec2(q.x+q.z*.6,q.y)*17.)-.5); a=mix(vec3(.30,.025,.018),vec3(.018),(step(.25,g.x)+step(.25,g.y))*.5); b=vec3(.035,.055,.10); }
    else if(s==3){ a=b=vec3(.11,.115,.11); if(!hand&&q.y>.57&&abs(q.x)<.125){ a=vec3(.75,.20,.01); if(abs(q.y-.665)<.012||abs(abs(q.x)-.062)<.010) a=vec3(.62,.64,.58); } else if(abs(q.y-.22)<.012) b=vec3(.55,.57,.5); }
    else if(s==4){ a=vec3(.12,.085,.045); b=vec3(.05,.036,.022); if(!hand&&abs(q.x)<.008&&q.z>0.) a*=.35; }
    else if(s==5){ a=vec3(.012,.013,.016); b=vec3(.018,.020,.026); if(!hand&&(abs(abs(q.x)-.075)<.0035||abs(q.y-.70)<.003)&&q.z>0.) a=vec3(.02,.55,.75); }
    else if(s==6){ a=vec3(.016,.026,.060); b=vec3(.012,.016,.030); if(!hand&&q.z>0.&&length(q.xy-vec2(.045,.735))<.012) a=vec3(.75,.55,.15); }
    else if(s==7){ a=b=vec3(.013,.013,.016); if(!hand&&q.z>0.&&q.y>.64&&abs(q.x)<(q.y-.64)*.24) a=abs(q.x)<.0085?vec3(.16,.008,.01):vec3(.72); }
    else if(s==8){ up=smoothstep(.40,.405,q.y); a=vec3(.66,.68,.69); b=vec3(.03,.04,.055); if(!hand&&q.z>0.&&abs(q.x)<.004) a*=.35; belt=false; }
    else if(s==9){ a=vec3(.105,.048,.020)*(.75+.5*n); b=vec3(.045,.042,.036); if(!hand&&q.z>0.&&q.y>.68&&abs(q.x)<(q.y-.68)*.35) a=vec3(.32,.26,.16); }
    else { a=vec3(.018,.065,.14); b=a; if(!hand&&q.y>.71) a=vec3(.10,.10,.095); if(!hand&&q.y>.62&&abs(abs(q.x)-.055)<.011) a=vec3(.018,.065,.14); }
    if(hand&&abs(q.x)>.235) return (s==8?vec3(.16,.30,.42):vec3(.016))*(.8+.4*n);
    vec3 k=mix(b,a,hand?1.:up); if(belt) k=vec3(.012); return k*d*(1.3+.36*n); }`;
// ---- hats, helmets, masks and glasses. 0,0,0 is the top of the neck; the head is about 23 cm above it ----
const dome = (r, sy, sz, cut = 1.75) => new THREE.SphereGeometry(r, 22, 12, 0, 6.2832, 0, cut).scale(0.9, sy, sz), Y = 0.128, Z = 0.012;
const brim = (s, r0, r1, hex, y, droop = 0) => s.add(new THREE.CylinderGeometry(r0, r1, 0.012 + droop, 26, 1).scale(0.92, 1, 1.08), hex, 0, y, Z);
const mask = (s, hex, g = 0) => { s.add(new THREE.SphereGeometry(0.094, 20, 10, 0, 3.1416, 1.52, 0.95).scale(0.9, 1.12, 1.42), hex, 0, 0.056, Z - 0.004, 0, 0, 0, g); };
const visor = (s, hex, z = 0.128, r = -0.12) => s.add(new THREE.CylinderGeometry(0.098, 0.098, 0.01, 22, 1, false, -1.35, 2.7).scale(0.9, 1, 1.05), hex, 0, Y + 0.052, z - 0.072, -r);
const glasses = (s, hex, wide) => { for (const e of [-1, 1]) { s.add(new THREE.SphereGeometry(wide ? 0.033 : 0.028, 12, 8).scale(1, 0.72, 0.28), hex, e * 0.034, 0.096, 0.122, 0, e * 0.3); s.box(0.004, 0.008, 0.1, 0x15171a, e * 0.074, 0.102, 0.066); } s.box(0.02, 0.006, 0.006, 0x15171a, 0, 0.1, 0.133); };
const HAT = {
  1: (s, i) => { s.add(dome(0.112, 0.98, 1.1, 1.5), 0x55543a, 0, Y + 0.008, Z); brim(s, 0.118, 0.19, 0x4b4a33, Y + 0.012, 0.022); s.cyl(0.107, 0.105, 0.022, 0x2b2718, 0, Y + 0.03, Z, 0, 0, 0, 0, 24); if (i) mask(s, 0x3c4028); },
  2: (s) => { s.add(dome(0.122, 0.95, 1.12, 1.52), 0xd9641c, 0, Y + 0.006, Z); brim(s, 0.128, 0.138, 0xc4561a, Y + 0.01); visor(s, 0xc4561a, 0.15); s.box(0.018, 0.012, 0.2, 0xe57a35, 0, Y + 0.122, Z); },
  3: (s, i) => { s.add(dome(0.122, 0.95, 1.12, 1.52), 0xe3b61e, 0, Y + 0.006, Z); brim(s, 0.128, 0.138, 0xcfa41a, Y + 0.01); visor(s, 0xcfa41a, 0.15); if (i !== 0) { mask(s, 0x40474a); for (const e of [-1, 1]) s.cyl(0.024, 0.026, 0.028, 0x8f9a9c, e * 0.055, 0.03, 0.12, 1.2, 0, e * 0.7); } },
  4: (s, i) => { if (i % 2) { s.add(dome(0.113, 0.86, 1.08, 1.6), 0x39342c, 0, Y + 0.012, Z); visor(s, 0x2c2822); } else { s.add(dome(0.112, 0.9, 1.09, 1.62), 0x6e1f1a, 0, Y + 0.012, Z); s.box(0.03, 0.09, 0.012, 0x5e1915, 0.02, Y - 0.05, -0.1, 0.3); } mask(s, i % 2 ? 0x6e1f1a : 0x2f2b26); },
  5: (s, i) => { s.add(new THREE.SphereGeometry(0.135, 22, 16, -0.42, 4.0, 0, 2.25).scale(0.92, 1.04, 1.02), 0x111317, 0, Y - 0.006, -0.008); mask(s, 0x15181d); if (i !== 1) s.add(new THREE.CylinderGeometry(0.098, 0.098, 0.028, 20, 1, true, -0.8, 1.6).scale(0.9, 1, 1.32), 0x36d6ff, 0, 0.098, 0.006, 0, 0, 0, 0.55); else glasses(s, 0x0b0d10, true); },
  6: (s) => { s.cyl(0.103, 0.108, 0.045, 0x10172a, 0, Y + 0.038, Z, 0, 0, 0, 0, 26); s.add(new THREE.CylinderGeometry(0.135, 0.108, 0.036, 26).scale(0.94, 1, 1.05), 0x16203a, 0, Y + 0.078, Z + 0.004, 0.08); visor(s, 0x07090e, 0.142, -0.3); s.add(new THREE.OctahedronGeometry(0.014), 0xd9a53a, 0, Y + 0.044, 0.126); },
  7: (s) => { glasses(s, 0x050607, true); s.box(0.006, 0.05, 0.006, 0x20242a, 0.082, 0.07, 0.01, 0, 0, 0.1); },
  8: (s, i) => { glasses(s, 0x9fd8d0, true); s.add(new THREE.TorusGeometry(0.098, 0.008, 6, 26).scale(0.9, 1.1, 1), 0x20262a, 0, 0.102, Z, 1.5708); if (i !== 0) mask(s, 0xd7e3e6); },
  9: (s, i) => { if (i % 2) { s.add(dome(0.113, 0.8, 1.1, 1.62), 0x2f2a25, 0, Y + 0.012, Z); mask(s, 0x7a6238); } else { s.add(new THREE.CylinderGeometry(0.086, 0.106, 0.095, 24).scale(0.92, 1, 1.12), 0x4a3421, 0, Y + 0.064, Z); brim(s, 0.112, 0.168, 0x432f1e, Y + 0.02, 0.008); s.cyl(0.109, 0.109, 0.02, 0x1c130b, 0, Y + 0.034, Z, 0, 0, 0, 0, 24); } },
  10: (s, i) => { s.add(dome(0.114, 0.95, 1.08, 1.6), i % 2 ? 0x2a2d30 : 0x7c2a1e, 0, Y + 0.01, Z); s.add(new THREE.TorusGeometry(0.103, 0.013, 8, 26).scale(0.92, 1.1, 1), i % 2 ? 0x202326 : 0x692318, 0, Y + 0.01, Z, 1.5708); if (i) mask(s, 0x24272a); } };
let mat = null; const kept = {};
export const makeHat = (style, i) => { const k = style + "-" + i, m = new THREE.Mesh((kept[k] ??= (() => { const s = solid(); HAT[style](s, i); return s.geo(); })()), (mat ??= (() => { const m = solidMaterial(); m.side = THREE.DoubleSide; return m; })())); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; return m; };
