import * as THREE from 'three';
import { Builder, path, instanced, mat4, interiorEnv } from '../core/builder.js';
import { glow, glass, library } from '../core/materials.js';
import { Planar } from '../core/renderer.js';
import { Portal, doorShape, frameGeometry } from './portals.js';
import { rolledDeck } from './exterior.js';
import { ATMO } from '../environment/atmosphere.js';

export const LOBBY = { H: 56, cx: 0, cz: -5, rx: 13.5, rz: 22 };

/** Five doors, five attitudes toward the wall they live in. */
export const DOORS = {
  gravity:  { shape: doorShape.tilt(4.2, 6.6),  w: 4.2, h: 6.6, pos: [-23.6, 0, 7],   ry: Math.PI / 2,  veil: 0xd8c8ae, n: '01' },
  infinity: { shape: doorShape.rect(3.6, 7.8),  w: 3.6, h: 7.8, pos: [-23.6, 0, -13], ry: Math.PI / 2,  veil: 0x6d655c, n: '02' },
  sky:      { shape: doorShape.arch(4, 6.8),    w: 4,   h: 6.8, pos: [-9, 9.2, -31],  ry: 0.16,         veil: 0xc9d6df, n: '03' },
  tidal:    { shape: doorShape.lancet(5, 8.4),  w: 5,   h: 8.4, pos: [23.6, 0, -13],  ry: -Math.PI / 2, veil: 0x3b564c, n: '04' },
  time:     { shape: doorShape.circle(5, 5.6),  w: 5,   h: 5.6, pos: [23.6, 0, 7],    ry: -Math.PI / 2, veil: 0xa98256, n: '05' },
};

/** The stair that turns over: a helix around the chandelier, rolling 180° so its top lands on the ceiling, upright. */
export function stairCurve() {
  const pts = [];
  for (let i = 0; i <= 80; i++) {
    const t = i / 80, a = Math.PI * 0.62 + t * Math.PI * 2.62, r = 11.5 - Math.sin(t * Math.PI) * 1.2;
    pts.push(new THREE.Vector3(Math.cos(a) * r, 0.1 + t * (LOBBY.H - 0.2), LOBBY.cz + Math.sin(a) * r));
  }
  return new THREE.CatmullRomCurve3(pts);
}
export const stairRoll = (t) => Math.PI * THREE.MathUtils.smootherstep(t, 0.2, 0.8);

export function buildLobby(zone) {
  const { ctx } = zone, g = new THREE.Group(); zone.scene.add(g); zone.lobby = g;
  const env = (zone.lobbyEnv = interiorEnv(ctx.renderer, { k: 0.75 }));
  const lib = library();
  const L = (n, o, k) => { const m = lib(n, o, k); m.envMap = env; m.envMapIntensity = o?.env ?? 0.62; return m; };
  const floorPlane = new Planar(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 0), { strength: 0.85, blur: 0.012, f0: 0.11, distort: 0.03 });
  zone.planars.push(floorPlane);
  const floor = L('creammarble', { planar: floorPlane.uniforms, roughness: 0.16, panel: [3.2, 3.2], color: 0xc9bda8 }, 'floor');
  const ceil = L('creammarble', { roughness: 0.2, panel: [3.2, 3.2] }, 'ceil');
  const wall = L('travertine', { panel: [3, 1.5], wash: { y: 0, reach: 5, intensity: 0.34, color: 0xffa860 } }, 'wall');
  const col = L('limestone', { panel: [40, 2.6], wash: { y: 0, reach: 4, intensity: 0.38, color: 0xffa860 }, color: 0xe0d3bd }, 'col');
  const pale = L('palestone', { panel: [2.4, 1.2] }), dark = L('blackstone'), bronze = L('bronze', { env: 1.1 }), dbronze = L('darkbronze', { env: 1 }), wal = L('walnut');
  const lamp = glow(0xffc07a, 2.6), soft = glow(0xffb26a, 1.25);
  const b = new Builder(), { H } = LOBBY;

  b.box(floor, 0, -0.1, -5, 48, 0.1, 70);
  b.box(ceil, 0, H, -5, 48, 0.1, 70);
  // the mark of the house, inlaid into both floors
  for (const y of [0.004, H - 0.004]) for (let i = 0; i < 4; i++) { const r = 4 + i * 2.6; b.add(dbronze, new THREE.RingGeometry(r, r + 0.07, 96).rotateX(y > 1 ? Math.PI / 2 : -Math.PI / 2), 0, y, LOBBY.cz); }

  for (const s of [-1, 1]) {
    const hz = [17, 7, -3, -13, -23, -33].map((z) => path.arch(-(z + 5), 16, 6.2, 37));
    b.wall(wall, 70, H, 0.3, hz, s * 23.86, 0, -5, Math.PI / 2);
    for (let z = 22; z >= -38; z -= 10) {
      b.column(col, s * 18.6, 0, z, 1.25, H);
      b.box(soft, s * 18.6, 0.5, z, 2.55, 0.05, 2.55);
      b.box(soft, s * 18.6, H - 0.65, z, 2.55, 0.05, 2.55);
    }
    // balconies; the upper two belong to the other floor
    [[14, 1], [25, 1], [34, -1], [43, -1]].forEach(([y, up], i) => {
      const len = i % 2 ? 50 : 64, zc = -8 + (i % 2) * s * 6;
      b.box(pale, s * 21.2, y, zc, 5, 0.7, len);
      b.box(pale, s * 18.95, up > 0 ? y + 0.7 : y - 1.05, zc, 0.24, 1.05, len);
      b.box(bronze, s * 18.95, up > 0 ? y + 1.75 : y - 1.11, zc, 0.3, 0.06, len);
      b.box(soft, s * 19.3, up > 0 ? y - 0.04 : y + 0.7, zc, 0.12, 0.05, len);
    });
  }
  // walkways that cross at irreconcilable angles
  const walkway = (x, y, z, w, d, ry, rz) => { b.frame(mat4(x, y, z, 0, ry, rz)); b.box(pale, 0, 0, 0, w, 0.5, d); b.box(bronze, 0, 0.5, d / 2 - 0.1, w, 1.0, 0.05); b.box(bronze, 0, 0.5, -d / 2 + 0.1, w, 1.0, 0.05); b.box(soft, 0, -0.04, 0, w * 0.96, 0.04, 0.1); b.frame(null); };
  walkway(0, 20, -33, 40, 3.2, 0, 0); walkway(2, 31, 19, 42, 3, 0.1, 0); walkway(-2, 38, -24, 44, 2.6, -0.16, 0.06); walkway(0, 36.5, 12, 40, 2.6, 0.3, Math.PI);
  // straight stairs, one for each gravity
  b.frame(mat4(13.4, 0, -26, 0, -Math.PI / 2, 0)); b.stairs(pale, 0, 0, 0, 3.6, 36, 0.5, 0.62, 0, 0.16); b.frame(null);
  b.frame(mat4(-13.4, H, -20, Math.PI, Math.PI / 2, 0)); b.stairs(pale, 0, 0, 0, 3.6, 36, 0.5, 0.62, 0, 0.16); b.frame(null);

  // reception: a single block, hollowed — and its counterpart overhead
  const desk = (y, up) => {
    b.frame(mat4(0, y, 13.5, up ? 0 : Math.PI, 0, 0));
    const sh = new THREE.Shape(); sh.absellipse(0, 0, 5, 1.9, 0, Math.PI * 2, false); const ho = new THREE.Path(); ho.absellipse(0.5, -0.42, 4, 0.95, 0, Math.PI * 2, true); sh.holes.push(ho);
    b.add(dark, new THREE.ExtrudeGeometry(sh, { depth: 1.08, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, curveSegments: 60 }).rotateX(-Math.PI / 2), 0, 0.06, 0);
    b.box(lamp, 3.4, 1.2, -0.9, 0.06, 0.9, 0.06); b.sphere(lamp, 3.4, 2.25, -0.9, 0.16);
    b.soft(bronze, -2.6, 1.2, -1, 0.5, 0.03, 0.34, 0.01); b.sphere(bronze, -1.2, 1.26, -1.15, 0.09);
    b.frame(null);
  };
  desk(0, true); desk(H, false);
  for (const x of [-10, 10]) { b.soft(wal, x, 0.12, 22, 4.2, 0.28, 0.9, 0.08); b.soft(L('burgundy'), x, 0.4, 22, 4.1, 0.16, 0.86, 0.07); b.box(dbronze, x - 1.6, 0, 22, 0.1, 0.14, 0.7); b.box(dbronze, x + 1.6, 0, 22, 0.1, 0.14, 0.7); }

  // lift shaft
  const sx = 9, sz = -31;
  for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) b.box(dbronze, sx + x, 0, sz + z, 0.16, H, 0.16);
  for (let y = 0; y <= H; y += 4) { b.box(bronze, sx, y, sz - 1.7, 3.5, 0.08, 0.1); b.box(bronze, sx - 1.7, y, sz, 0.1, 0.08, 3.5); b.box(bronze, sx + 1.7, y, sz, 0.1, 0.08, 3.5); if (y) b.box(bronze, sx, y, sz + 1.7, 3.5, 0.08, 0.1); }
  b.box(bronze, sx, 4.2, sz + 1.72, 3.6, 0.6, 0.24); b.box(lamp, sx, 4.46, sz + 1.86, 0.9, 0.06, 0.03);
  const gl = glass({ opacity: 0.1 }); gl.envMap = env;
  [[0, -1.7, 0], [-1.7, 0, Math.PI / 2], [1.7, 0, Math.PI / 2]].forEach(([x, z, ry]) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(3.4, H), gl); p.position.set(sx + x, H / 2, sz + z); p.rotation.y = ry; g.add(p); });

  // the landing with no support, where Sky begins
  b.box(pale, -9, 8.6, -30, 7, 0.6, 6); b.box(soft, -9, 8.56, -30, 5, 0.05, 3.6);
  for (let i = 0; i < 9; i++) b.box(pale, -9 + i * 0.55, 8.0 - i * 0.93, -25.8 + i * 0.75, 4.2, 0.28, 1.1, 0.5);
  b.finish(g);

  // glazing in the great arch
  const gm = glass({ opacity: 0.08, color: 0xb9c6cc }); gm.envMap = env; gm.envMapIntensity = 0.5;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(34, 54), gm); back.position.set(0, 27, -40.1); g.add(back);
  const mb = new Builder();
  for (let x = -12; x <= 12; x += 6) mb.box(dbronze, x, 0, -40.1, 0.16, 46 + Math.sqrt(Math.max(0, 1 - (x / 17) ** 2)) * 8, 0.4);
  for (let y = 8; y < 48; y += 8) mb.box(dbronze, 0, y, -40.1, 34, 0.14, 0.34);
  mb.finish(g);

  // chandelier — the house mark in rods of light: one stepped cone rising, one hanging, not touching
  const rods = [], tiers = 9;
  for (let t = 0; t < tiers; t++) for (const s of [-1, 1]) {
    const r = 0.5 + t * 0.62, n = 10 + t * 6, h = 1.1;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + t * 0.2; rods.push(mat4(Math.cos(a) * r, s * (0.9 + t * 0.92 + h / 2), Math.sin(a) * r, 0, 0, 0, 1, h, 1)); }
  }
  const rodMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.66, 0.36).multiplyScalar(1.6) });
  const ch = new THREE.Group(); ch.position.set(0, 28, LOBBY.cz); g.add(ch);
  instanced(new THREE.CylinderGeometry(0.028, 0.028, 1, 6), rodMat, rods, ch, { cast: false, receive: false });
  const cb = new Builder();
  for (let t = 0; t < tiers; t++) for (const s of [-1, 1]) cb.torus(bronze, 0, s * (0.9 + t * 0.92) + s * 1.1, 0, 0.5 + t * 0.62, 0.035, Math.PI / 2);
  cb.cyl(bronze, 0, 9.5, 0, 0.04, 18.5, 0.04, 8); cb.sphere(glow(0xffe0b0, 5), 0, 0, 0, 0.34);
  cb.finish(ch, { cast: false }); zone.chandelier = ch;

  // the turning stair
  const curve = (zone.stair = stairCurve()), N = 300, unit = new THREE.BoxGeometry(1, 1, 1);
  const base = rolledDeck(curve, N, stairRoll, [1, 1, 1]);
  instanced(unit, pale, base.map((m) => m.clone().multiply(mat4(0, -0.1, 0, 0, 0, 0, 3.4, 0.2, 0.5))), g);
  for (const k of [1.66, -1.66]) {
    instanced(unit, bronze, base.filter((_, i) => i % 2).map((m) => m.clone().multiply(mat4(k, 0.45, 0, 0, 0, 0, 0.05, 1.0, 0.05))), g);
    instanced(unit, bronze, base.map((m) => m.clone().multiply(mat4(k, 0.97, 0, 0, 0, 0, 0.08, 0.06, 0.42))), g);
  }
  instanced(unit, soft, base.map((m) => m.clone().multiply(mat4(0, -0.215, 0, 0, 0, 0, 2.4, 0.02, 0.08))), g, { cast: false });

  // doors
  zone.doors = {};
  const fm = { gravity: pale, infinity: dbronze, sky: pale, tidal: L('greenstone'), time: wal };
  for (const [id, d] of Object.entries(DOORS)) {
    const p = zone.addPortal(new Portal({ id, shape: d.shape, w: d.w, h: d.h, to: { zone: id }, veil: d.veil }), g);
    p.place(...d.pos, d.ry);
    const f = new THREE.Mesh(frameGeometry(d.shape, id === 'sky' ? 0.35 : 0.5, id === 'sky' ? 0.7 : 1.0), fm[id]); f.castShadow = f.receiveShadow = true; p.anchor.add(f);
    p.anchor.add(new THREE.Mesh(frameGeometry(d.shape, 0.07, 1.1), bronze));
    if (id === 'infinity') for (let i = 1; i < 5; i++) p.anchor.add(new THREE.Mesh(frameGeometry(doorShape.rect(3.6 + i * 0.9, 7.8 + i * 0.45), 0.12, 0.5 + i * 0.35), i % 2 ? bronze : dbronze));
    if (id === 'time') {
      const q = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.05, 10, 90), bronze); q.position.set(0, 2.4, 0.3); p.anchor.add(q);
      for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, k = new THREE.Mesh(unit, bronze); k.position.set(Math.cos(a) * 3.45, 2.4 + Math.sin(a) * 3.45, 0.35); k.rotation.z = a; k.scale.set(0.35, 0.05, 0.05); p.anchor.add(k); }
    }
    if (id === 'tidal') { // a sheet of water that has decided to leave upward through the lintel
      const wm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: ATMO.uTime },
        vertexShader: 'varying vec2 u; uniform float uTime; void main(){u=uv; vec3 p=position; p.z+=sin(p.y*.8-uTime*1.4)*.08; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
        fragmentShader: 'varying vec2 u; uniform float uTime; float h(float x){return fract(sin(x*91.7)*437.);} void main(){ float c=floor(u.x*90.); float s=fract(u.y*(1.2+h(c)*.8)-uTime*(.22+h(c+9.)*.14)); float a=smoothstep(.0,.2,s)*smoothstep(1.,.3,s)*smoothstep(0.,.12,u.x)*smoothstep(1.,.88,u.x)*smoothstep(0.,.1,u.y)*smoothstep(1.,.5,u.y); gl_FragColor=vec4(.75,.9,.88,a*.34);}' });
      const w = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 30, 1, 60), wm); w.position.set(0, 23.2, 0.5); p.anchor.add(w);
    }
    zone.doors[id] = p;
  }
  const lift = zone.addPortal(new Portal({ id: 'elevator', shape: doorShape.rect(2.5, 3.9), w: 2.5, h: 3.9, to: { zone: 'elevator' }, veil: 0x8a745c }), g);
  lift.place(sx, 0, sz + 1.75, 0); zone.doors.elevator = lift;
  lift.anchor.add(new THREE.Mesh(frameGeometry(doorShape.rect(2.5, 3.9), 0.3, 0.3), bronze));

  // shafts of sun through the western bays
  const shaftMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: ATMO.uTime, uSunCol: ATMO.uSunCol, tNoise: wall.userData.u.tNoise },
    vertexShader: 'attribute float k; varying float vK; varying vec3 vP; varying vec3 vN; void main(){ vK=k; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'varying float vK; varying vec3 vP,vN; uniform float uTime; uniform vec3 uSunCol; uniform sampler2D tNoise; void main(){ float n=texture2D(tNoise,vP.xy*.02+vec2(uTime*.004,vP.z*.02)).r; float f=abs(dot(normalize(vP-cameraPosition),vN)); float d=length(vP-cameraPosition); gl_FragColor=vec4(uSunCol*.08*(1.-vK)*smoothstep(0.,.5,f)*(.4+n)*smoothstep(0.,6.,d),1.); }' });
  const sd = new THREE.Vector3(0.62, -0.42, -0.6).normalize().multiplyScalar(52);
  const quads = [], ks = [];
  const quad = (a, bb, c, d) => { quads.push(...a, ...bb, ...c, ...a, ...c, ...d); ks.push(0, 0, 1, 0, 1, 1); };
  for (const z of [17, 7, -3, -13]) {
    const c = [[-23.6, 18, z - 3], [-23.6, 18, z + 3], [-23.6, 52, z + 3], [-23.6, 52, z - 3]], e = c.map(([x, y, zz]) => [x + sd.x, y + sd.y, zz + sd.z]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(c[i], c[j], e[j], e[i]); }
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(quads, 3)); sg.setAttribute('k', new THREE.Float32BufferAttribute(ks, 1)); sg.computeVertexNormals();
  const shafts = new THREE.Mesh(sg, shaftMat); shafts.renderOrder = 5; g.add(shafts); floorPlane.hide.push(shafts);

  const pl = (c, i, x, y, z, d) => { const l = new THREE.PointLight(c, i, d, 1.7); l.position.set(x, y, z); g.add(l); return l; };
  pl(0xffc48c, 520, 0, 28, LOBBY.cz, 70); pl(0xffb070, 130, 0, 6, 16, 40); pl(0xffb070, 130, 0, 50, 6, 46);
  zone.lobbyFloor = floorPlane; zone.disposables.push(lib);
}
