import * as THREE from 'three';
import { SuiteZone, kit } from './common.js';
import { Builder, mat4 } from '../core/builder.js';
import { glow } from '../core/materials.js';
import { Planar } from '../core/renderer.js';
import { Portal, doorShape, frameGeometry } from '../architecture/portals.js';
import { Look, lookQ, ease } from '../camera/rig.js';
import { quality } from '../core/performance.js';

const W = 8, D = 9, H = 4.4, NX = 3, NZ = 5; // cells visible: (2NX+1)×(2NZ+1)
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const DEST = ['time', 'sky', 'gravity', 'tidal', 'hotel'];
const DEST_NAME = { time: 'Time', sky: 'Sky', gravity: 'Gravity', tidal: 'Tidal', hotel: 'the lobby' };
/** What each reflection chooses to differ in. */
function variant(i, j) {
  if (i === 0 && j === 0) return 'same';
  if ((i === 0 && j === -2) || (i === 1 && j === -1) || (i === -1 && j === -3) || (i === -2 && j === 0)) return 'door';
  const h = hash(i, j);
  return h < 0.5 ? 'same' : h < 0.62 ? 'dawn' : h < 0.72 ? 'figure' : h < 0.8 ? 'tree' : h < 0.88 ? 'left' : h < 0.93 ? 'door' : 'empty';
}

/** Suite 02 — the room does not end. */
export default class InfinitySuite extends SuiteZone {
  constructor(ctx) {
    super(ctx, 'infinity', { base: 0x3a3530, ceil: 0xffe2c0, side: 0xffc890, win: 0x8090a0, k: 0.55, intensity: 0.55 });
    this.scene.background = new THREE.Color(0x0a0908); this.scene.fog = new THREE.FogExp2(0x0a0908, 0.034);
    this.look = { exposure: 1.25, aoRadius: 0.6, ao: 1, bloom: 0.22, vignette: 0.6, sat: 0.9, grade: [1.02, 0.99, 0.96] };
    this.sound = { drone: 0.5, hall: 0.5, root: 43.65 };
    this.info.hint = 'Walk with W A S D or tap the floor · Drag to look · Walk into the glass to enter a reflection';
    const L = this.lib;
    this.floorPlane = new Planar(V(0, 1, 0), V(0, 0, 0), { strength: 0.75, blur: 0.004, f0: 0.06, distort: 0.01 });
    this.planars.push(this.floorPlane);
    const big = new Builder();
    big.box(L('blackstone', { planar: this.floorPlane.uniforms, panel: [2.25, 2], roughness: 0.12 }, 'floor'), 0, -0.2, 0, 900, 0.2, 900);
    big.box(L('blackstone', { roughness: 0.6 }, 'ceil'), 0, H, 0, 900, 0.2, 900);
    big.finish(this.scene, { cast: false });

    // one room, built once, drawn as many times as there are reflections
    const N = (2 * NX + 1) * (2 * NZ + 1);
    this.groups = {};
    const make = (name, fill) => { const b = new Builder(); fill(b); const g = new THREE.Group(); b.finish(g); const ims = g.children.map((m) => { const im = new THREE.InstancedMesh(m.geometry, m.material, N); im.castShadow = m.castShadow; im.receiveShadow = true; im.frustumCulled = false; return im; }); const G = new THREE.Group(); ims.forEach((im) => G.add(im)); this.scene.add(G); this.groups[name] = ims; };
    const lampWarm = glow(0xffc48a, 3.2), lampCold = glow(0x9fc4ff, 2.6), strip = glow(0xffd2a0, 1.4);
    make('room', (b) => {
      for (const s of [-1, 1]) { b.box(L('darkbronze'), s * W / 2, 0, -D / 2, 0.09, H, 0.09); b.box(L('darkbronze'), s * W / 2, H - 0.12, 0, 0.06, 0.12, D); }
      b.box(L('darkbronze'), 0, H - 0.12, -D / 2, W, 0.12, 0.06);
      b.box(strip, 0, H - 0.02, 0, 0.06, 0.02, D * 0.7);
      b.box(L('creammarble', { roughness: 0.3 }), 0, 0, 0.6, 3.6, 0.04, 4.4);
      kit.table(b, L, 2.6, 1.8, 0.42, 0.55, L('creammarble'));
      kit.chair(b, L, 2.6, 2.8, Math.PI, L('linen'));
    });
    make('bed', (b) => { kit.bed(b, L, 0, -0.6, 0, { throwM: L('burgundy'), head: L('blackstone') }); b.box(L('bronze'), 0, 1.65, -1.86, 3.2, 0.03, 0.03); });
    make('lamps', (b) => { for (const x of [-1.75, 1.75]) { b.cyl(L('darkbronze'), x, 1.4, -1.5, 0.006, H - 1.4); b.cyl(lampWarm, x, 1.25, -1.5, 0.05, 0.3, 0.05, 16); } b.cyl(lampWarm, -3.2, 0, -3.6, 0.03, 2.6, 0.03, 12); });
    make('dawn', (b) => { for (const x of [-1.75, 1.75]) { b.cyl(L('darkbronze'), x, 1.4, -1.5, 0.006, H - 1.4); b.cyl(lampCold, x, 1.25, -1.5, 0.05, 0.3, 0.05, 16); } b.cyl(lampCold, -3.2, 0, -3.6, 0.03, 2.6, 0.03, 12); });
    make('figure', (b) => { b.cyl(L('blackstone'), 0, 0, -0.6, 0.5, 0.5, 0.55); b.add(L('bronze'), new THREE.SphereGeometry(1, 40, 24), 0, 1.25, -0.6, 0, 0, 0, [0.32, 0.75, 0.24]); b.sphere(L('bronze'), 0, 2.2, -0.6, 0.16); });
    make('tree', (b) => { b.cyl(L('travertine'), 0, 0, -0.6, 0.6, 0.55, 0.7); b.cyl(L('walnut'), 0, 0.5, -0.6, 0.07, 1.6, 0.1, 8); for (let k = 0; k < 7; k++) { const a = k * 2.4; b.add(L('olive'), new THREE.IcosahedronGeometry(0.5, 1), Math.cos(a) * 0.45, 2.1 + (k % 3) * 0.28, -0.6 + Math.sin(a) * 0.45, 0, 0, 0, [1, 0.7, 1]); } });
    make('left', (b) => { kit.chair(b, L, -0.9, 1.6, 0.4, L('burgundy')); b.box(L('linen'), -0.1, 0.62, 0.2, 0.6, 0.02, 0.5, 0.3); });
    make('doorframe', (b) => { b.add(L('bronze'), frameGeometry(doorShape.rect(1.6, 3.2), 0.12, 0.24), 0, 0, -1.6); b.box(L('darkbronze'), 0, 0, -1.6, 2.2, 0.06, 0.6); });
    // smoked glass between reflections
    const gN = N * 2 + 2 * NX + 2 * NZ + 4;
    this.glassU = { uCam: { value: V() }, uTime: { value: 0 }, uFogDensity: { value: 0.034 } };
    const gm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.glassU,
      vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vec4 p=vec4(position,1.); vec3 n=normal; #ifdef USE_INSTANCING
 p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
#endif
 vec4 w=modelMatrix*p; vW=w.xyz; vN=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*w; }`.replace('#ifdef', '\n#ifdef'),
      fragmentShader: `varying vec3 vW; varying vec3 vN; uniform vec3 uCam; uniform float uTime, uFogDensity;
        void main(){ vec3 v=normalize(vW-cameraPosition); float f=pow(1.-abs(dot(v,vN)),3.); float d=length(vW.xz-uCam.xz);
          float near=smoothstep(3.2,.4,d); float r=sin(d*9.-uTime*3.)*near;
          float a=.20+f*.5-near*.16+r*.03; vec3 c=vec3(.10,.095,.09)+vec3(.9,.8,.65)*pow(f,2.)*.4+vec3(.85,.75,.6)*smoothstep(.97,1.,sin(vW.y*1.3+vW.x*.4+vW.z*.4))*.06;
          float fog=exp(-uFogDensity*uFogDensity*dot(vW-cameraPosition,vW-cameraPosition)); gl_FragColor=vec4(c*fog,a*fog); }` });
    gm.userData.noShadow = true;
    this.glass = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), gm, gN); this.glass.frustumCulled = false; this.glass.renderOrder = 2; this.scene.add(this.glass);
    this.floorPlane.hide.push(this.glass);

    this.lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffc48a, 9, 9, 1.8); this.scene.add(l); return l; });
    const key = new THREE.SpotLight(0xffd8b0, 60, 18, 0.7, 0.6, 1.4); key.position.set(-2, H - 0.2, 2.5); key.target.position.set(0, 0, -1); this.scene.add(key, key.target); this.shadowed(key, 1024, 0, 0.5, 20); this.key = key;

    // your own door home, in the first room
    this.makeEntry(0, 0, D / 2 - 0.05, Math.PI, L('darkbronze'));
    this.doorPortals = [0, 1, 2, 3].map(() => {
      const p = new Portal({ id: 'mirror-door', shape: doorShape.rect(1.6, 3.2), w: 1.6, h: 3.2, to: { zone: 'time' }, veil: 0x3b3530 });
      this.addPortal(p); return p;
    });
    this.cell = [9999, 9999]; this.lookI = new Look({ pitchMin: -0.9, pitchMax: 0.9 }); this.walk = V(1.2, 1.68, 3.7); this.goalWalk = null;
    this.layout(0, 0);
  }
  /** Re-centre the reflections on the cell you are standing in. */
  layout(ci, cj) {
    if (ci === this.cell[0] && cj === this.cell[1]) return; this.cell = [ci, cj];
    const counts = {}, set = (name, m) => { const ims = this.groups[name]; const n = counts[name] ?? 0; ims.forEach((im) => im.setMatrixAt(n, m)); counts[name] = n + 1; };
    const doors = []; let g = 0; const gl = this.glass, M = new THREE.Matrix4();
    for (let i = ci - NX; i <= ci + NX; i++) for (let j = cj - NZ; j <= cj + NZ; j++) {
      const v = variant(i, j), m = mat4(i * W, 0, j * D);
      set('room', m);
      if (v !== 'figure' && v !== 'tree' && v !== 'door' && v !== 'empty') set('bed', m);
      if (v === 'dawn') set('dawn', m); else if (v !== 'empty') set('lamps', m);
      if (v === 'figure' || v === 'tree' || v === 'left') set(v, m);
      if (v === 'door') { set('doorframe', m); doors.push([i, j]); }
      gl.setMatrixAt(g++, M.compose(V(i * W, H / 2, j * D - D / 2), new THREE.Quaternion(), V(W - 0.1, H, 1)));
      gl.setMatrixAt(g++, M.compose(V(i * W - W / 2, H / 2, j * D), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2), V(D - 0.1, H, 1)));
    }
    for (const [name, ims] of Object.entries(this.groups)) ims.forEach((im) => { im.count = counts[name] ?? 0; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); });
    gl.count = g; gl.instanceMatrix.needsUpdate = true;
    // the four nearest doors are real
    doors.sort((a, b) => Math.hypot(a[0] - ci, a[1] - cj) - Math.hypot(b[0] - ci, b[1] - cj));
    this.hotspots.length = 0;
    this.doorPortals.forEach((p, k) => {
      const d = doors[k]; p.mesh.visible = !!d; if (!d) return;
      const dest = DEST[Math.abs(d[0] * 3 + d[1] * 7) % DEST.length];
      p.to = { zone: dest }; p.place(d[0] * W, 0, d[1] * D - 1.6 + 0.13, 0); p.release();
      this.spot(`Door to ${DEST_NAME[dest]}`, V(d[0] * W, 3.7, d[1] * D - 1.6), () => this.ctx.world.travel(dest), { range: 30 });
    });
    this.spot('Your door', V(0, 3.2, D / 2 - 0.3), () => this.ctx.world.travel('hotel'), { range: 18, when: () => Math.abs(this.walk.z) > 6 || Math.abs(this.walk.x) > 5 });
    for (const [k, l] of this.lights.entries()) { const off = [[0, 0], [0, -1], [1, 0]][k]; l.position.set((ci + off[0]) * W - 1.75 + k * 1.75, 1.6, (cj + off[1]) * D - 1.3); }
    this.key.position.set(ci * W - 2, H - 0.2, cj * D + 2.5); this.key.target.position.set(ci * W, 0, cj * D - 1); this.key.target.updateMatrixWorld();
    this.ctx.ui.spots(this);
  }
  /** Approach a mirror-door through the portal system when travelling from here. */
  approach(id) {
    const p = this.doorPortals.find((q) => q.mesh.visible && q.to.zone === id && q.center().distanceTo(this.ctx.rig.pos) < 24);
    return p ? this.ctx.world.approachPortal(p) : null;
  }
  onEnter() { this.walk.set(1.3, 1.68, 3.7); this.lookI.yaw = 0.22; this.lookI.pitch = 0; this.goalWalk = null; this.cell = [9e3, 9e3]; this.layout(0, 0); this.ctx.ui.refresh(this); }
  onTap(ray) {
    const hit = ray.intersectObjects(this.doorPortals.filter((p) => p.mesh.visible).map((p) => p.mesh), false)[0];
    if (hit) { const p = this.doorPortals.find((q) => q.mesh === hit.object); this.ctx.world.travel(p.to.zone); return; }
    const t = -ray.ray.origin.y / ray.ray.direction.y;
    if (t > 0 && t < 40) { const p = ray.ray.at(t, V()); this.goalWalk = V(p.x, 1.68, p.z); }
  }
  camera(rig, input, dt) {
    const L = this.lookI, k = input.keys; L.apply(input);
    const f = V(-Math.sin(L.yaw), 0, -Math.cos(L.yaw)), r = V(Math.cos(L.yaw), 0, -Math.sin(L.yaw));
    const mv = f.clone().multiplyScalar(k.z - input.wheel * 40).add(r.multiplyScalar(k.x));
    if (mv.lengthSq() > 0.01) this.goalWalk = null;
    if (this.goalWalk) { const d = this.goalWalk.clone().sub(this.walk); if (d.length() < 0.1) this.goalWalk = null; else this.walk.addScaledVector(d.normalize(), Math.min(d.length(), dt * 3.4)); }
    const prev = this.walk.clone();
    this.walk.addScaledVector(mv, dt * 3.2);
    const ci = Math.round(this.walk.x / W), cj = Math.round(this.walk.z / D);
    if (Math.round(prev.x / W) !== ci || Math.round(prev.z / D) !== cj) { this.ctx.pipeline.fx.warp = 0.35; this.ctx.audio?.cue('portal'); }
    this.layout(ci, cj);
    rig.goal.pos.copy(this.walk); rig.goal.quat.copy(lookQ(V(), f)).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), L.pitch));
    rig.goal.stiff = 4; rig.goal.turn = 6;
  }
  update(dt, t, active) {
    this.glassU.uCam.value.copy(this.ctx.rig.pos); this.glassU.uTime.value = t;
    if (active) this.ctx.pipeline.fx.warp *= Math.exp(-3 * dt);
    if (!active) return;
    this.walk.y = 1.68;
  }
  asView(on) { this.floorPlane.uniforms.uPlanar.value.x = on ? 0 : quality.planar ? 0.75 : 0; }
}
void ease;
