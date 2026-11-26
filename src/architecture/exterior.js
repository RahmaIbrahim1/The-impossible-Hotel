import * as THREE from 'three';
import { Builder, path, instanced, mat4 } from '../core/builder.js';
import { stone, glow } from '../core/materials.js';
import { rng } from '../core/noise.js';
import { ATMO, SKY_GLSL } from '../environment/atmosphere.js';
import title from '../assets/title.json';

/** Deep-set glazing: sky in the glass, some rooms lit. */
export function windowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...ATMO },
    vertexShader: `varying vec3 vP,vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vP,vN; ${SKY_GLSL} uniform float uTime;
    float h(vec2 p){ return fract(sin(dot(p,vec2(27.1,91.7)))*4371.3); }
    void main(){ vec3 v=normalize(vP-cameraPosition); vec3 r=reflect(v,vN); float f=.05+.95*pow(1.-max(dot(-v,vN),0.),5.);
      vec2 q = abs(vN.x)>.5?vP.zy:vP.xy; vec2 c=floor(q/vec2(2.,4.)); vec2 l=fract(q/vec2(2.,4.)); float n=h(c); float on=step(.55,n);
      float fl = .75+.25*sin(uTime*.15+n*40.); vec3 warm=vec3(1.,.62,.3)*(.35+.9*smoothstep(0.,.9,l.y))*on*fl*(.4+n);
      vec3 dark=vec3(.035,.032,.03); vec3 c2=dark+warm*.85; c2=mix(c2,skyColor(normalize(vec3(r.x,abs(r.y),r.z)))*.8,f); gl_FragColor=vec4(c2,1.); }`,
  });
}

/** Oriented matrices along a curve whose deck rolls about its own tangent. */
export function rolledDeck(curve, n, roll, dims, upBase = new THREE.Vector3(0, 1, 0)) {
  const out = [], pts = curve.getSpacedPoints(n), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1); z.copy(pts[Math.min(i + 1, n)]).sub(pts[i]).normalize();
    x.crossVectors(upBase, z).normalize(); y.crossVectors(z, x);
    q.setFromAxisAngle(z, roll(t)); x.applyQuaternion(q); y.applyQuaternion(q);
    m.makeBasis(x.clone(), y.clone(), z.clone()).setPosition(pts[i]).scale(new THREE.Vector3(...dims));
    out.push(m.clone());
  }
  return out;
}

export function titleGeometry(text, em, depth) {
  const geos = []; let x = 0;
  for (const ch of text) {
    if (ch === ' ') { x += 0.42 * em; continue; }
    const g = title[ch], sp = new THREE.ShapePath();
    for (const [t, ...a] of g.c) {
      const p = a.map((v) => v * em);
      if (t === 'M') sp.moveTo(p[0] + x, p[1]);
      else if (t === 'L') sp.lineTo(p[0] + x, p[1]);
      else if (t === 'Q') sp.quadraticCurveTo(p[0] + x, p[1], p[2] + x, p[3]);
      else if (t === 'C') sp.bezierCurveTo(p[0] + x, p[1], p[2] + x, p[3], p[4] + x, p[5]);
    }
    geos.push(new THREE.ExtrudeGeometry(sp.toShapes(), { depth, bevelEnabled: false, curveSegments: 10 }));
    x += (g.w + 0.075) * em;
  }
  geos.forEach((g) => g.translate(-x / 2, 0, -depth / 2));
  return geos;
}

/**
 * The gate: two slabs and a lintel. Inside the void a stepped tower rises and its twin hangs,
 * and the two stop just short of touching. Everything else (bridges, terraces) answers to that gap.
 */
export function buildExterior(zone) {
  const g = new THREE.Group(); zone.scene.add(g);
  const b = new Builder(), R = rng(11);
  const lime = stone('limestone');
  const trav = stone('travertine', { panel: [4.8, 2.4], scale: 0.6 });
  const conc = stone('warmconcrete', { scale: 0.7 });
  const bronze = stone('bronze'), win = windowMaterial(), lit = glow(0xffc488, 2.2);

  // — the inhabited tower (lobby shell) —
  b.wall(lime, 56, 72, 4, [path.arch(0, 6, 10, 20), path.circle(0, 48, 8)], 0, -6, 32);
  b.wall(lime, 13, 25, 1.2, [path.arch(0, 2, 9.6, 19.6)], 0, -2, 34.4);
  const bays = [17, 7, -3, -13, -23, -33];
  const holes = bays.map((z) => path.arch(-(z + 7), 22, 6.2, 37));
  b.wall(lime, 74, 72, 4, holes, -26, -6, -7, Math.PI / 2);
  b.wall(lime, 74, 72, 4, holes, 26, -6, -7, Math.PI / 2);
  b.wall(lime, 56, 72, 4, [path.arch(0, 7, 34, 54)], 0, -6, -42);
  for (let z = -38; z <= 30; z += 10) for (const s of [-1, 1]) b.box(conc, s * 28.8, -6, z, 1.8, 72, 2.4);
  b.box(conc, 0, -6, -5, 56, 5.9, 78);
  b.box(lime, 0, 56.1, -5, 56, 10, 78);
  [[-16, 10, 48, 66], [-30, 14, 36, 48], [-48, 18, 22, 30], [-74, 26, 9, 12]].forEach(([y, h, w, d], i) => b.box(i % 2 ? lime : conc, 0, y, -5, w, h, d));
  const step = (y, h, w, d, up) => {
    b.box(lime, 0, y, -5, w, h, d);
    b.box(conc, 0, up ? y + h - 1.2 : y, -5, w + 2.4, 1.2, d + 2.4);
    const n = Math.floor(w / 4) - 1;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      b.box(win, (i - (n - 1) / 2) * 4, y + 3, -5 + s * (d / 2 + 0.03), 1.7, h - 7, 0.1);
      b.box(conc, (i - (n - 1) / 2) * 4 + 2, y + 2, -5 + s * (d / 2 + 0.3), 0.5, h - 5, 0.9);
    }
  };
  step(66, 18, 44, 60, true); step(84, 13, 31, 44, true); step(97, 10, 19, 28, true); b.box(trav, 0, 107, -5, 8, 6, 12);
  // — its hanging twin —
  step(170, 26, 50, 60, false); step(148, 22, 36, 44, false); step(131, 17, 22, 28, false); b.box(trav, 0, 122, -5, 9, 9, 13);
  // — slabs and lintel —
  for (const s of [-1, 1]) {
    const x = s * 80;
    b.box(lime, x, -30, -5, 24, 226, 50);
    b.box(conc, x, -46, -5, 18, 16, 38); b.box(lime, x, -70, -5, 11, 24, 22);
    for (const [y0, y1] of [[12, 60], [86, 150], [164, 192]]) {
      for (const f of [-1, 1]) {
        b.box(win, x, y0, -5 + f * 25.05, 20, y1 - y0, 0.12);
        for (let i = -5; i <= 5; i++) b.box(lime, x + i * 2, y0 - 1, -5 + f * 25.9, 0.42, y1 - y0 + 2, 1.9);
        for (let y = y0; y <= y1; y += 4) b.box(conc, x, y - 0.25, -5 + f * 25.7, 21, 0.5, 1.4);
      }
      b.box(win, x - s * 12.05, y0, -5, 0.12, y1 - y0, 42);
      for (let y = y0; y <= y1 - 4; y += 8) { b.box(conc, x - s * 14.6, y - 0.3, -5, 5.4, 0.6, 40); b.box(trav, x - s * 17.1, y + 0.3, -5, 0.25, 1.1, 40); }
      for (let i = -4; i <= 4; i++) b.box(lime, x - s * 12.9, y0 - 1, -5 + i * 5, 2, y1 - y0 + 2, 0.5);
    }
  }
  b.box(lime, 0, 196, -5, 184, 24, 50);
  b.box(conc, 0, 195, -5, 188, 1.4, 54); b.box(conc, 0, 219, -5, 188, 1.6, 54);
  for (let i = -20; i <= 20; i++) if (i % 5) b.box(win, i * 4.3, 202, 20.06, 2.2, 12, 0.14);
  for (let i = -21; i <= 21; i++) b.box(lime, i * 4.3 + 2.15, 198, 20.9, 0.5, 20, 1.9);
  // — bridges that behave —
  for (const s of [-1, 1]) {
    b.box(conc, s * 48, 64, 2, 41, 1.6, 7); b.box(trav, s * 48, 65.6, 5.3, 41, 1.1, 0.3); b.box(trav, s * 48, 65.6, -1.3, 41, 1.1, 0.3);
    b.box(conc, s * 50, 20, -14, 38, 1.4, 5);
  }
  // — terraces that don't —
  [[-48, 96, 30, 20, 14], [46, 118, 26, 16, 12], [52, 40, 34, 22, 16], [-54, 150, 22, 14, 12], [-44, 34, 42, 12, 12]].forEach(([x, y, z, w, d], i) => {
    b.box(trav, x, y, z, w, 1.2, d); b.box(conc, x, y - 4, z, w * 0.5, 4, d * 0.5); b.box(lime, x, y - 9, z, w * 0.2, 5, d * 0.2);
    for (let k = 0; k < 4; k++) b.box(lime, x - w / 2 + 1 + (k * (w - 2)) / 3, y + 1.2, z - d / 2 + 1, 0.9, 9, 0.9);
    b.box(conc, x, y + 10.2, z - d / 2 + 2, w, 0.9, 5);
    if (i % 2) b.box(lit, x, y + 10.1, z - d / 2 + 2, w * 0.8, 0.08, 0.3);
  });
  // a stair that arrives at nothing
  b.stairs(lime, 34, 40, 46, 4, 34, 0.5, 0.9, 0.5, 0.3);
  // — causeway —
  for (let i = 0; i < 7; i++) {
    const z = 42 + i * 10.6, y = -1.4 - Math.max(0, i - 3) * 0.5;
    b.box(trav, 0, y, z, 13 - i * 0.4, 1.2, 10); b.box(conc, 0, y - 2.2, z, 8, 2.2, 6); b.box(lime, 0, y - 6, z, 2.4, 4, 2.4);
    for (const s of [-1, 1]) { b.box(lime, s * (5.6 - i * 0.2), y + 1.2, z, 0.9, 5.5, 0.9); b.box(lit, s * (5.6 - i * 0.2), y + 4.2, z + 0.47, 0.34, 1.6, 0.04); }
  }
  b.finish(g);

  // the gap
  const gem = new THREE.Mesh(new THREE.SphereGeometry(2.1, 48, 32), glow(0xffcf98, 4.5)); gem.position.set(0, 117.5, -5); g.add(gem);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.12, 12, 90), bronze); ring.position.copy(gem.position); g.add(ring);

  // twisted bridges
  const V = (x, y, z) => new THREE.Vector3(x, y, z), unit = new THREE.BoxGeometry(1, 1, 1);
  const c1 = new THREE.CatmullRomCurve3([V(-67, 126, 8), V(-36, 130, 34), V(0, 140, 42), V(36, 152, 30), V(67, 158, 4)]);
  const roll1 = (t) => Math.PI * THREE.MathUtils.smoothstep(t, 0.15, 0.85);
  instanced(unit, conc, rolledDeck(c1, 120, roll1, [6, 0.9, 1.45]), g);
  instanced(unit, trav, rolledDeck(c1, 120, roll1, [1, 1, 1]).map((m, i) => m.multiply(mat4(i % 2 ? 2.9 : -2.9, 0.9, 0, 0, 0, 0, 0.3, 1.2, 1.45))), g);
  const c2 = new THREE.CatmullRomCurve3([V(67, 70, -2), V(44, 78, 40), V(8, 92, 52), V(-30, 104, 40), V(-67, 112, 4)]);
  instanced(unit, lime, rolledDeck(c2, 130, (t) => -0.9 * Math.sin(t * Math.PI * 2), [4.2, 0.7, 1.4]), g);
  const c3 = new THREE.CatmullRomCurve3([V(0, 112, 8), V(16, 116, 22), V(26, 128, 10), V(18, 144, 26)]);
  instanced(unit, conc, rolledDeck(c3, 90, (t) => Math.PI * t, [2.8, 0.24, 0.42]), g);

  // distant fragments of the same building
  const frag = new THREE.Group(); g.add(frag); zone.fragments = [];
  const fb = [];
  for (let i = 0; i < 4; i++) {
    const q = new Builder();
    if (i === 0) { q.wall(lime, 30, 40, 6, [path.arch(0, 0, 14, 30)]); q.box(conc, 0, -3, 0, 36, 3, 12); }
    if (i === 1) { q.box(lime, 0, 0, 0, 12, 60, 16); q.box(conc, 8, 30, 0, 14, 2, 10); for (let k = 0; k < 8; k++) q.box(win, 0, 6 + k * 6, 8.05, 8, 3, 0.1); }
    if (i === 2) { q.stairs(lime, 0, 0, 0, 9, 30, 0.8, 1.2); q.box(conc, 0, 23, -42, 22, 2, 18); }
    if (i === 3) { for (let k = 0; k < 5; k++) q.column(lime, k * 8, 0, 0, 2, 30, 14); q.box(conc, 16, 30, 0, 44, 4, 8); q.box(conc, 16, -3, 0, 44, 3, 10); }
    const o = new THREE.Group(); q.finish(o, { cast: false }); fb.push(o);
  }
  for (let i = 0; i < 18; i++) {
    const o = fb[i % 4].clone(), a = Math.PI * (1.05 + R() * 0.9) + (i % 2) * 0.3, d = 320 + R() * 700;
    o.position.set(Math.cos(a) * d, -10 + R() * 190, Math.sin(a) * d * 0.9 - 60); o.rotation.set((R() - 0.5) * 0.3, R() * 6, (R() - 0.5) * 0.5 + (R() < 0.25 ? Math.PI : 0));
    o.scale.setScalar(0.5 + R() * 0.7); o.userData = { y: o.position.y, p: R() * 6 }; frag.add(o); zone.fragments.push(o);
  }

  // lettering standing in the cloud sea
  const tb = new Builder(), letter = stone('darkbronze', { roughness: 0.42, color: 0x4a3a2b });
  const tg = new THREE.Group(); titleGeometry('THE IMPOSSIBLE HOTEL', 27, 3).forEach((q) => tb.add(letter, q));
  tb.finish(tg); tg.position.set(0, -9, 128); g.add(tg);
  zone.titleGroup = tg; zone.gem = gem; zone.gemRing = ring; zone.exterior = g;
}
