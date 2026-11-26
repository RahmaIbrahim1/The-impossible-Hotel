import * as THREE from 'three';
import { SuiteZone, skyWindow, kit } from './common.js';
import { glow, stone } from '../core/materials.js';
import { rng } from '../core/noise.js';
import { Look, frameQ, ease } from '../camera/rig.js';
import { controls } from '../ui/overlay.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), HALF = 6, C = V(0, 6, 0), clamp = THREE.MathUtils.clamp;
/** n: outward normal of the surface (= direction of gravity when it is the floor). f: what you face when standing on it. */
const FACES = {
  floor:   { n: V(0, -1, 0), f: V(0, 0, -1), label: 'Floor', eye: [1.2, 4.2, 0.12] },
  east:    { n: V(1, 0, 0),  f: V(0, 0, -1), label: 'Bed wall', eye: [0.6, -3.6, Math.PI - 0.15] },
  ceiling: { n: V(0, 1, 0),  f: V(0, 0, 1),  label: 'Ceiling', eye: [1.4, 3.2, 0.2] },
  west:    { n: V(-1, 0, 0), f: V(0, 0, 1),  label: 'Library', eye: [0.8, 2.6, 0.1] },
  north:   { n: V(0, 0, -1), f: V(0, 1, 0),  label: 'Window', eye: [0, 3.4, 0] },
  south:   { n: V(0, 0, 1),  f: V(0, 1, 0),  label: 'Door wall', eye: [-1, 3.2, 0] },
};
for (const F of Object.values(FACES)) {
  const y = F.n.clone().negate(), z = F.f.clone().negate(), x = new THREE.Vector3().crossVectors(y, z);
  F.m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(C.clone().addScaledVector(F.n, HALF));
  F.q = new THREE.Quaternion().setFromRotationMatrix(F.m);
}

/** Suite 01 — any surface may be the floor. */
export default class GravitySuite extends SuiteZone {
  constructor(ctx) {
    super(ctx, 'gravity', { base: 0xd8c8b0, ceil: 0xffeedd, k: 1.25, intensity: 1 });
    this.look = { exposure: 1.32, aoRadius: 0.7, ao: 1, bloom: 0.1, vignette: 0.45, grade: [1.02, 1, 0.97] };
    this.sound = { drone: 0.35, hall: 0.2, root: 49, air: 0.05 };
    this.info.hint = 'Choose a surface, or tap any wall to stand on it · Drag objects · W A S D to walk';
    const L = this.lib, b = this.b, R = rng(3);
    const wallM = L('palestone', { panel: [2, 2], wash: { y: 0, reach: 3, intensity: 0 } });
    this.solids = [];
    const solid = (F, x, y, z, w, h, d) => { const bx = new THREE.Box3(V(x - w / 2, y, z - d / 2), V(x + w / 2, y + h, z + d / 2)); bx.applyMatrix4(F.m); this.solids.push(bx); };
    this.coves = {};
    for (const [id, F] of Object.entries(FACES)) {
      b.frame(F.m);
      b.box(wallM, 0, -0.3, 0, 12, 0.3, 12);
      // coffers: every surface has the same ceiling, so every surface could be one
      for (const k of [-2, 2]) { b.box(L('plaster'), k, 0, 0, 0.18, 0.12, 11.6); b.box(L('plaster'), 0, 0, k, 11.6, 0.12, 0.18); }
      b.box(L('bronze'), 0, 0, 0, 0.9, 0.02, 0.9);
      const cm = glow(0xffc488, 0.6); this.coves[id] = cm;
      for (const [x, z, w, d] of [[0, 5.62, 11.2, 0.06], [0, -5.62, 11.2, 0.06], [5.62, 0, 0.06, 11.2], [-5.62, 0, 0.06, 11.2]]) b.box(cm, x, 0.01, z, w, 0.02, d);
      b.frame(null);
    }
    // edges in bronze
    const e = L('bronze');
    for (const a of [-HALF, HALF]) for (const c2 of [-HALF, HALF]) { b.box(e, a, 0, c2, 0.08, 12, 0.08); b.box(e, a, 6 + c2 - 0.04, 0, 0.08, 0.08, 12); b.box(e, 0, 6 + c2 - 0.04, a, 12, 0.08, 0.08); }

    // floor: a lounge
    b.frame(FACES.floor.m); kit.rug(b, L, 0, 0.6, 5.2, 4, L('burgundy')); kit.sofa(b, L, 0, 2.2, Math.PI, 2.8); kit.table(b, L, 0, 0.3, 0.7, 0.4); kit.chair(b, L, -2, -0.6, -Math.PI / 2 - 0.4); kit.chair(b, L, 2, -0.6, Math.PI / 2 + 0.4); kit.lamp(b, L, -3.0, 2.9); b.frame(null);
    solid(FACES.floor, 0, 0, 2.2, 2.8, 0.8, 1); solid(FACES.floor, 0, 0, 0.3, 1.4, 0.4, 1.4);
    // east: the bed that keeps to its wall
    b.frame(FACES.east.m); kit.bed(b, L, 0, 0.4, Math.PI / 2 + Math.PI / 2, { throwM: L('olive') }); kit.rug(b, L, 0, 0.2, 4, 3.6, L('linen')); b.frame(null);
    solid(FACES.east, 0, 0, 0.4, 2.3, 0.9, 2.4);
    // ceiling: a bath in the sky of the room
    b.frame(FACES.ceiling.m); kit.tub(b, L, 0, -1.2); b.box(L('creammarble'), 0, 0, -1.2, 3.4, 0.04, 2.6); b.cyl(L('bronze'), 1.1, 0, -1.9, 0.03, 1.1); b.box(L('bronze'), 0.95, 1.05, -1.9, 0.35, 0.03, 0.03); kit.lamp(b, L, -2.6, 2.4, 1.3); b.frame(null);
    solid(FACES.ceiling, 0, 0, -1.2, 1.9, 0.6, 1.9);
    // west: the library
    b.frame(FACES.west.m); kit.shelf(b, L, -1.8, -5.6 + 0.1, 3.6, 3.2, 0, R); kit.shelf(b, L, 2.2, -5.6 + 0.1, 3.0, 3.2, 0, R);
    b.soft(L('walnut'), 0, 0.72, -2.6, 2.2, 0.06, 0.9, 0.02); for (const k of [-0.95, 0.95]) b.box(L('darkbronze'), k, 0, -2.6, 0.06, 0.72, 0.8); kit.chair(b, L, 0, -1.6, 0, L('burgundy')); kit.lamp(b, L, -1.0, -2.8, 1.15);
    b.frame(null); solid(FACES.west, 0, 0, -2.6, 2.2, 0.8, 0.9); solid(FACES.west, 0, 0, -5.3, 7, 3.3, 0.6);
    // north: the window, which is the only thing that agrees about up
    const win = skyWindow(7.6, 4.6, { gain: 1.3 }); win.position.set(0, 6.6, -5.98); this.scene.add(win);
    b.box(L('darkbronze'), 0, 4.2, -5.95, 7.9, 0.12, 0.2); b.box(L('darkbronze'), 0, 8.9, -5.95, 7.9, 0.12, 0.2); b.box(L('darkbronze'), -3.9, 4.3, -5.95, 0.12, 4.6, 0.2); b.box(L('darkbronze'), 3.9, 4.3, -5.95, 0.12, 4.6, 0.2); b.box(L('darkbronze'), 0, 4.3, -5.95, 0.06, 4.6, 0.12);
    b.soft(L('linen'), 0, 3.6, -5.5, 7.4, 0.5, 0.9, 0.12);
    b.box(wallM, 0, 3.3, -5.6, 7.8, 0.3, 0.8);
    // south: the door, a console, a mirror
    b.frame(FACES.floor.m); b.box(L('blackstone'), -2.6, 0, 5.6, 2.4, 0.86, 0.5); b.sphere(L('bronze'), -2.1, 1.05, 5.6, 0.18); b.frame(null);
    b.finish(this.scene);
    this.makeEntry(2.2, 0, 5.94, Math.PI, L('palestone'));

    // the floating party: a table for two that keeps its arrangement whatever happens
    const fb = new (b.constructor)(); this.float = new THREE.Group(); this.float.position.copy(C).add(V(0.6, 0.3, -1.4)); this.scene.add(this.float);
    kit.table(fb, L, 0, 0, 0.55, 0.74, L('creammarble')); kit.chair(fb, L, -0.95, 0.15, -Math.PI / 2 + 0.3, L('linen')); kit.chair(fb, L, 0.95, -0.1, Math.PI / 2 - 0.2, L('linen'));
    fb.sphere(L('bronze'), 0.1, 0.82, 0.05, 0.08); fb.lathe(L('creammarble'), -0.15, 0.74, -0.12, [[0, 0], [0.09, 0], [0.11, 0.12], [0.05, 0.3], [0.06, 0.34]]);
    fb.frame(new THREE.Matrix4().makeTranslation(0, -0.8, 0)); fb.finish(this.float);
    this.floatQ = new THREE.Quaternion();

    // pendant: always hangs from whatever is the ceiling
    this.pendant = new THREE.Group(); this.scene.add(this.pendant);
    const shade = new THREE.Mesh(new THREE.SphereGeometry(0.34, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), stone('bronze', { side: THREE.DoubleSide }));
    shade.rotation.x = Math.PI; this.pendant.add(shade, new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), glow(0xffd3a0, 6)));
    this.lamp = new THREE.PointLight(0xffc48a, 40, 22, 1.6); this.pendant.add(this.lamp); this.lamp.position.y = -0.1;
    this.cable = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 6).translate(0, 0.5, 0), stone('darkbronze')); this.scene.add(this.cable);
    this.pPos = C.clone().add(V(0, 2.5, 0)); this.pVel = V(0, 0, 0);

    this.sun = new THREE.DirectionalLight(0xfff0dd, 3.2); this.sun.position.set(-3, 9, -16); this.sun.target.position.set(1, 2, 2); this.scene.add(this.sun, this.sun.target);
    this.shadowed(this.sun, 2048, 9, 1, 40);

    // loose objects with simple rigid-body physics
    this.bodies = [];
    const shapes = [
      () => [new THREE.BoxGeometry(0.22, 0.05, 0.3), [L('burgundy'), L('olive'), L('mutedblue'), L('linen')][(R() * 4) | 0], 0.15],
      () => [new THREE.SphereGeometry(0.12 + R() * 0.08, 24, 16), L('bronze'), 0],
      () => [new THREE.CylinderGeometry(0.09, 0.12, 0.34, 20), L('creammarble'), 0.13],
      () => [new THREE.IcosahedronGeometry(0.17, 0), L('blackstone'), 0.15],
      () => [new THREE.TorusGeometry(0.14, 0.04, 10, 24), L('darkbronze'), 0.15],
    ];
    for (let i = 0; i < 26; i++) {
      const [g, m, r0] = shapes[i % shapes.length]();
      g.computeBoundingSphere(); const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true;
      const r = r0 || g.boundingSphere.radius;
      mesh.position.set((R() - 0.5) * 8, 1 + R() * 6, (R() - 0.5) * 7); mesh.quaternion.random();
      this.scene.add(mesh);
      this.bodies.push({ mesh, r: Math.max(r, 0.08), v: V(0, 0, 0), w: V((R() - 0.5) * 2, (R() - 0.5) * 2, (R() - 0.5) * 2) });
    }
    this.face = 'floor'; this.g = FACES.floor.n.clone(); this.hold = 0; this.gk = 1;
    this.lookG = new Look({ pitchMin: -1.2, pitchMax: 1.2 }); this.pos2 = new THREE.Vector2(0, 3.2);
    this.spot('Stand on the bed wall', C.clone().add(V(5.2, 1.8, 0)), () => this.setGravity('east'), { when: () => this.face !== 'east', range: 30 });
    this.spot('Stand on the ceiling', C.clone().add(V(0, 5.3, 0.8)), () => this.setGravity('ceiling'), { when: () => this.face !== 'ceiling', range: 30 });
    this.spot('Stand on the floor', C.clone().add(V(0, -5.1, -2)), () => this.setGravity('floor'), { when: () => this.face !== 'floor', range: 30 });
  }
  buildControls(el, h) {
    const [lab, row] = controls.buttons('Gravity · choose the floor', Object.entries(FACES).map(([id, F]) => [id, F.label]), (id) => this.setGravity(id), this.face);
    this.row = row; el.append(lab, row);
  }
  syncControls() { this.row?.set(this.face); }
  eye(face, yaw = 0, pitch = -0.12) {
    const F = FACES[face];
    return { pos: V(this.pos2.x, 1.7, this.pos2.y).applyMatrix4(F.m), q: frameQ(F.q, yaw, pitch) };
  }
  onEnter() { this.face = 'floor'; this.g.copy(FACES.floor.n); this.pos2.set(1.2, 4.2); this.lookG.yaw = 0.12; this.lookG.pitch = 0.02; this.ctx.ui.refresh(this); }
  /** The room reorients: camera rolls onto the new surface, loose things hang, then fall. */
  async setGravity(face) {
    const w = this.ctx.world;
    if (face === this.face || w.travelling) return;
    w.travelling = true; this.face = face; this.syncControls(); this.ctx.audio?.cue('gravity');
    this.hold = 1.1; for (const o of this.bodies) o.v.multiplyScalar(0.2).add(V((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6));
    this.g.copy(FACES[face].n);
    const E = FACES[face].eye; this.pos2.set(E[0], E[1]); this.lookG.yaw = E[2]; this.lookG.pitch = -0.08;
    const { pos, q } = this.eye(face, E[2], -0.08), rig = this.ctx.rig;
    const mid = rig.pos.clone().lerp(pos, 0.5).lerp(C, 0.55);
    this.ctx.pipeline.fx.warp = 0;
    await rig.fly({ pts: [mid, pos], keys: [{ t: 0.15, q: rig.quat.clone() }, { t: 0.95, q }, { t: 1, q }], dur: 3.2, ease: ease.inOut });
    w.travelling = false; this.ctx.ui.refresh(this);
  }
  camera(rig, input, dt) {
    const F = FACES[this.face], L = this.lookG, k = input.keys;
    L.apply(input);
    const f = V(-Math.sin(L.yaw), 0, -Math.cos(L.yaw)), r = V(Math.cos(L.yaw), 0, -Math.sin(L.yaw));
    const mv = f.multiplyScalar(k.z - input.wheel * 30).add(r.multiplyScalar(k.x));
    this.pos2.x = clamp(this.pos2.x + mv.x * dt * 3.4, -4.6, 4.6); this.pos2.y = clamp(this.pos2.y + mv.z * dt * 3.4, -4.6, 4.6);
    const { pos, q } = this.eye(this.face, L.yaw, L.pitch);
    rig.goal.pos.copy(pos); rig.goal.quat.copy(q); rig.goal.stiff = 3; rig.goal.turn = 5;
    void F;
  }
  /** Ray against the six inner surfaces → that surface becomes the floor. */
  onTap(ray) {
    if (this.grabbed) return;
    const o = ray.ray, t = [];
    for (const [id, F] of Object.entries(FACES)) {
      const p = new THREE.Plane().setFromNormalAndCoplanarPoint(F.n.clone().negate(), C.clone().addScaledVector(F.n, HALF));
      const d = o.distanceToPlane(p); if (d != null && o.direction.dot(F.n) > 0) t.push([d, id]);
    }
    t.sort((a, b) => a[0] - b[0]); const id = t[0]?.[1];
    if (id && id !== this.face) this.setGravity(id);
  }
  onDown(ray) {
    const hit = ray.intersectObjects(this.bodies.map((b) => b.mesh), false)[0];
    if (!hit || hit.distance > 9) return false;
    this.grabbed = this.bodies.find((b) => b.mesh === hit.object); this.grabD = hit.distance; this.grabbed.v.set(0, 0, 0);
    return true;
  }
  onDrag(ray) { if (!this.grabbed) return; const tgt = ray.ray.at(this.grabD, V()); this.grabbed.v.copy(tgt.sub(this.grabbed.mesh.position)).multiplyScalar(14); }
  onUp() { if (this.grabbed) { this.grabbed.v.clampLength(0, 12); this.ctx.audio?.cue('thud'); } this.grabbed = null; }
  onHover(ray) { this.ctx.canvas.style.cursor = ray.intersectObjects(this.bodies.map((b) => b.mesh), false)[0]?.distance < 9 ? 'grab' : ''; }
  step(dt) {
    this.hold = Math.max(0, this.hold - dt);
    const gk = this.hold > 0 ? 0 : 6.2, lim = HALF - 0.001, cp = V(), d = V();
    for (const o of this.bodies) {
      const p = o.mesh.position;
      if (o !== this.grabbed) o.v.addScaledVector(this.g, gk * dt); else o.v.multiplyScalar(0.9);
      o.v.multiplyScalar(Math.exp(-(this.hold > 0 ? 1.4 : 0.15) * dt));
      p.addScaledVector(o.v, dt);
      let contact = false;
      for (const ax of ['x', 'y', 'z']) {
        const lo = C[ax] - lim + o.r, hi = C[ax] + lim - o.r;
        if (p[ax] < lo) { p[ax] = lo; if (o.v[ax] < 0) o.v[ax] *= -0.32; contact = true; }
        if (p[ax] > hi) { p[ax] = hi; if (o.v[ax] > 0) o.v[ax] *= -0.32; contact = true; }
      }
      for (const bx of this.solids) {
        bx.clampPoint(p, cp); d.subVectors(p, cp); const l = d.length();
        if (l < o.r) { if (l < 1e-5) d.copy(this.g).negate(); else d.divideScalar(l); p.copy(cp).addScaledVector(d, o.r); const vn = o.v.dot(d); if (vn < 0) o.v.addScaledVector(d, -1.32 * vn); contact = true; }
      }
      if (contact) { o.v.multiplyScalar(Math.exp(-3.2 * dt)); o.w.multiplyScalar(Math.exp(-2.5 * dt)); }
      const wl = o.w.length(); if (wl > 1e-4) o.mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(d.copy(o.w).divideScalar(wl), wl * dt));
      if (contact && o.v.lengthSq() > 0.01) o.w.lerp(d.crossVectors(this.g, o.v).multiplyScalar(-1 / Math.max(o.r, 0.1)), 0.2);
    }
    for (let i = 0; i < this.bodies.length; i++) for (let j = i + 1; j < this.bodies.length; j++) {
      const a = this.bodies[i], c = this.bodies[j]; d.subVectors(c.mesh.position, a.mesh.position); const l = d.length(), m = a.r + c.r;
      if (l < m && l > 1e-5) { d.divideScalar(l); const push = (m - l) / 2; a.mesh.position.addScaledVector(d, -push); c.mesh.position.addScaledVector(d, push); const rv = c.v.dot(d) - a.v.dot(d); if (rv < 0) { a.v.addScaledVector(d, rv * 0.6); c.v.addScaledVector(d, -rv * 0.6); } }
    }
  }
  update(dt, t) {
    this.step(Math.min(dt, 1 / 30));
    // floating furniture: reorients as a group, keeps its arrangement
    const target = FACES[this.face].q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), t * 0.05));
    this.float.quaternion.slerp(target, 1 - Math.exp(-0.9 * dt));
    this.float.position.copy(C).add(V(0.6, 0.3 + Math.sin(t * 0.5) * 0.12, -1.4));
    // pendant swings to the new "up"
    const anchor = C.clone().addScaledVector(this.g, -HALF), rest = anchor.clone().addScaledVector(this.g, 3.4);
    this.pVel.addScaledVector(rest.clone().sub(this.pPos), dt * 2.4).multiplyScalar(Math.exp(-0.7 * dt));
    this.pPos.addScaledVector(this.pVel, dt); this.pendant.position.copy(this.pPos);
    this.pendant.quaternion.setFromUnitVectors(V(0, -1, 0), this.pPos.clone().sub(anchor).normalize());
    this.cable.position.copy(anchor); this.cable.quaternion.setFromUnitVectors(V(0, 1, 0), this.pPos.clone().sub(anchor).normalize()); this.cable.scale.y = this.pPos.distanceTo(anchor);
    for (const [id, m] of Object.entries(this.coves)) { const want = id === this.face ? 2.4 : 0.45; m.userData.k = THREE.MathUtils.damp(m.userData.k ?? 0.6, want, 2, dt); m.color.setRGB(1, 0.77, 0.53).multiplyScalar(m.userData.k); }
    this.lamp.intensity = 34 + Math.sin(t * 2.3) * 0.6;
    this.ctx.pipeline.fx.warp = this.ctx.world.travelling && this.ctx.world.active === this ? THREE.MathUtils.damp(this.ctx.pipeline.fx.warp, 0.3, 3, dt) : THREE.MathUtils.damp(this.ctx.pipeline.fx.warp, 0, 3, dt);
  }
}
