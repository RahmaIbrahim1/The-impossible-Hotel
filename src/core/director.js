import * as THREE from 'three';
import { Portal, doorShape, frameGeometry } from '../architecture/portals.js';
import { stone } from './materials.js';
import { quality } from './performance.js';
import { lookQ, ease } from '../camera/rig.js';

const LOADERS = {
  gravity: () => import('../suites/gravity.js'),
  infinity: () => import('../suites/infinity.js'),
  sky: () => import('../suites/sky.js'),
  tidal: () => import('../suites/tidal.js'),
  time: () => import('../suites/time.js'),
  elevator: () => import('../architecture/elevator.js'),
  restaurant: () => import('../hospitality/restaurant.js'),
  spa: () => import('../hospitality/spa.js'),
};
const KEEP = quality.name === 'low' ? 3 : 6;
const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

/**
 * Owns every zone, decides which one is "here", renders the doorways into the others,
 * and moves the camera across thresholds without ever cutting.
 */
export class Director {
  constructor(ctx, hotel) {
    this.ctx = ctx; this.zones = new Map([['hotel', hotel]]); this.active = hotel; this.pending = new Map();
    this.used = new Map(); this.travelling = false; this.prev = new THREE.Vector3(); this.threshold = null;
  }
  get rig() { return this.ctx.rig; }
  has(id) { return this.zones.has(id); }
  async get(id) {
    if (this.zones.has(id)) return this.zones.get(id);
    if (!this.pending.has(id)) this.pending.set(id, (async () => {
      const mod = await LOADERS[id]();
      const z = new mod.default(this.ctx); z.id = id;
      await new Promise((r) => setTimeout(r, 0));
      try { await this.ctx.renderer.compileAsync(z.scene, this.rig.cam); } catch { /* compile lazily */ }
      this.zones.set(id, z); this.used.set(id, performance.now()); this.pending.delete(id); this.evict();
      return z;
    })());
    return this.pending.get(id);
  }
  /** Keep memory bounded: dispose the least recently visited spaces. */
  evict() {
    const ids = [...this.zones.keys()].filter((k) => k !== 'hotel' && k !== this.active.id);
    if (ids.length <= KEEP) return;
    ids.sort((a, b) => (this.used.get(a) ?? 0) - (this.used.get(b) ?? 0));
    for (const id of ids.slice(0, ids.length - KEEP)) { this.zones.get(id).dispose(); this.zones.delete(id); }
  }
  /** Where you appear in `dest` when arriving from `from`. */
  anchorFor(dest, from) { return dest.arrival?.(from) ?? dest.entry?.anchor ?? null; }
  destOf(p) { const z = this.zones.get(p.to.zone), anchor = z && this.anchorFor(z, this.active.id); return anchor ? { z, anchor } : null; }

  setActive(z, from) {
    const old = this.active; old.onLeave?.(); this.active = z; this.used.set(z.id, performance.now());
    this.ctx.pipeline.fx.settle = 0; z.onEnter?.(from);
    this.ctx.ui.refresh(z); this.ctx.audio?.zone(z); this.ctx.ui.chapter(z.info.chapter, z.info.kicker);
    history.replaceState(null, '', z.id === 'hotel' ? location.pathname + location.search : '#' + z.id);
  }

  /** Go somewhere. Through a real door when there is one in reach, otherwise through a threshold we open in front of you. */
  async travel(id, tries = 0) {
    if (this.travelling || id === this.active.id || !(id === "hotel" || LOADERS[id])) return;
    if (this.active.redirect?.(id)) return;
    const ui = this.ctx.ui; this.ctx.leaveArrival?.(); this.travelling = true; ui.refresh(this.active); ui.busy(true);
    try {
      const dest = id === 'hotel' ? this.zones.get('hotel') : await this.get(id);
      const a = this.active;
      let plan = a.approach?.(id);
      if (!plan && id === 'hotel' && a.entry && !a.noExit) plan = this.approachPortal(a.entry);
      if (!plan) plan = this.openThreshold(dest);
      if (plan.portal.to.zone !== "hotel" && LOADERS[plan.portal.to.zone]) await this.get(plan.portal.to.zone); // the door may open onto somewhere else first (the lift)
      this.ctx.audio?.cue('door');
      ui.busy(false);
      await this.rig.fly({ pts: plan.pts, keys: plan.keys, dur: plan.dur, ease: plan.ease ?? ease.inOut });
      if (this.active === a) this.cross(plan.portal); // the path ended short of the plane: step across now
    } finally { this.travelling = false; ui.busy(false); this.closeThreshold(); ui.refresh(this.active); }
    // some doors lead to the lift rather than straight there: carry on
    if (this.active.id !== id && tries < 2) setTimeout(() => this.travel(id, tries + 1), 300);
  }
  approachPortal(p) {
    const n = new THREE.Vector3(0, 0, 1).transformDirection(p.anchor.matrixWorld), c = p.anchor.getWorldPosition(new THREE.Vector3());
    const up = new THREE.Vector3(0, 1, 0).transformDirection(p.anchor.matrixWorld);
    const eye = c.clone().addScaledVector(up, Math.min(1.7, p.h * 0.4));
    const near = eye.clone().addScaledVector(n, 3.2), past = eye.clone().addScaledVector(n, -1.6), d = this.rig.pos.distanceTo(eye);
    const q = lookQ(near, eye.clone().addScaledVector(n, -4), up);
    return { portal: p, pts: [this.rig.pos.clone().lerp(near, 0.5), near, past], keys: [{ t: 0.55, q }, { t: 1, q }], dur: THREE.MathUtils.clamp(2.2 + d * 0.12, 2.6, 5.5) };
  }
  /** A bronze doorway that opens in the air ahead of the camera, already showing where it leads. */
  openThreshold(dest) {
    const rig = this.rig, a = this.active;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(rig.quat), fwd = rig.forward();
    fwd.addScaledVector(up, -fwd.dot(up)).normalize();
    if (fwd.lengthSq() < 0.1) fwd.set(0, 0, -1);
    const dist = a.thresholdDist ?? 5.2, base = rig.pos.clone().addScaledVector(fwd, dist).addScaledVector(up, -1.6);
    const shape = doorShape.arch(2.6, 3.9);
    const p = new Portal({ id: 'threshold', shape, w: 2.6, h: 3.9, to: { zone: dest.id }, veil: 0xcbbda6 });
    const m = new THREE.Matrix4().lookAt(base, base.clone().sub(fwd), up); // +Z toward the camera
    p.anchor.quaternion.setFromRotationMatrix(m); p.anchor.position.copy(base);
    const fr = new THREE.Mesh(frameGeometry(shape, 0.16, 0.22), stone('bronze'));
    p.anchor.add(fr);
    for (const o of [p.mesh, fr]) { o.renderOrder = 50; o.material.depthFunc = THREE.AlwaysDepth; }
    p.mesh.renderOrder = 49; p.u.uOpen.value = 0; p.anchor.scale.set(1, 1, 1);
    a.scene.add(p.anchor); p.anchor.updateMatrixWorld(true); a.portals.push(p); p.temp = a;
    this.threshold = p; p.born = performance.now();
    const eye = base.clone().addScaledVector(up, 1.6), q = lookQ(eye.clone().addScaledVector(fwd, -1), eye, up);
    return { portal: p, pts: [eye.clone().addScaledVector(fwd, 2.2), eye, eye.clone().addScaledVector(fwd, 1.8)], keys: [{ t: 0.4, q }, { t: 1, q }], dur: 3.4, ease: (t) => ease.inOut(Math.max(0, t * 1.12 - 0.12)) };
  }
  closeThreshold() {
    const p = this.threshold; if (!p) return;
    const z = p.temp; z.scene.remove(p.anchor); z.portals.splice(z.portals.indexOf(p), 1);
    p.release(); p.mesh.geometry.dispose(); p.mesh.material.dispose(); p.anchor.children[1]?.geometry.dispose();
    this.threshold = null;
  }
  cross(p) {
    const d = this.destOf(p); if (!d) return false;
    const M = p.through(d.anchor);
    const from = this.active.id;
    this.rig.transform(M);
    this.setActive(d.z, from);
    this.prev.copy(this.rig.pos);
    this.ctx.audio?.cue('cross');
    return true;
  }
  /** Portal maintenance + crossing detection. Called after the rig has moved. */
  update(dt, t) {
    const a = this.active, cam = this.rig.cam, P = this.rig.pos;
    if (this.threshold) { const k = Math.min(1, (performance.now() - this.threshold.born) / 900); this.threshold.u.uOpen.value = ease.out(k); }
    // crossing: did the eye pass through a doorway plane this frame?
    for (const p of a.portals) {
      if (!p.mesh.visible && p !== this.threshold) continue;
      const l0 = p.localOf(this.prev).clone(), l1 = p.localOf(P);
      if (l0.z > 0 && l1.z <= 0) {
        const s = l0.z / (l0.z - l1.z), x = l0.x + (l1.x - l0.x) * s, y = l0.y + (l1.y - l0.y) * s;
        if (Math.abs(x) < p.w * 0.62 && y > -0.3 && y < p.h + 0.2) {
          if (this.zones.has(p.to.zone)) { if (this.cross(p)) break; }
          else if (LOADERS[p.to.zone]) { P.copy(this.prev); this.rig.goal.pos.copy(this.prev); this.get(p.to.zone); }
        }
      }
    }
    this.prev.copy(P);
    // decide which doorways are alive this frame
    _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const cand = [];
    for (const p of this.active.portals) {
      p.u.uTime.value = t;
      const d = p.center(_a).distanceTo(P), vis = p.mesh.visible && p.inFront(cam) && _f.intersectsObject(p.mesh) && d < (p === this.threshold ? 1e9 : 70);
      if (vis) {
        if (!this.zones.has(p.to.zone) && d < 32 && !this.travelling) this.get(p.to.zone);
        if (this.destOf(p)) cand.push([p, d - (p === this.threshold ? 1e6 : 0)]);
      }
      p.want = false;
    }
    cand.sort((x, y) => x[1] - y[1]);
    this.live = cand.slice(0, Math.max(1, quality.livePortals));
    for (const [p] of this.live) p.want = true;
    for (const p of this.active.portals) p.u.uLive.value = THREE.MathUtils.damp(p.u.uLive.value, p.want && p.live ? 1 : 0, p === this.threshold ? 12 : 3, dt);
    for (const [p] of this.live) { const d = this.destOf(p); if (d) { d.z.update(dt, t, false); this.used.set(d.z.id, performance.now()); } }
    // keep the other zones still unless seen
  }
  render() {
    const r = this.ctx.renderer, pl = this.ctx.pipeline, a = this.active, cam = this.rig.cam;
    for (const [p, d] of this.live ?? []) {
      const dst = this.destOf(p); if (!dst) continue;
      const near = p === this.threshold || d < 9;
      p.render(r, cam, dst.z, dst.anchor, a.look.exposure, near ? Math.max(0.6, quality.portal) : quality.portal * 0.6, pl.w, pl.h);
    }
    a.prerender(r, cam, pl.w, pl.h);
  }
}
