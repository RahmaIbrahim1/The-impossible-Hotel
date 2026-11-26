import * as THREE from 'three';
import { reducedMotion } from '../core/performance.js';

const Z = new THREE.Vector3(0, 0, -1), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export const UP = new THREE.Vector3(0, 1, 0);

export function lookQ(from, to, up = UP) { return new THREE.Quaternion().setFromRotationMatrix(_m.lookAt(from, to, up)); }
/** yaw/pitch inside an arbitrary gravity frame. */
export function frameQ(frame, yaw, pitch) { return new THREE.Quaternion().copy(frame).multiply(_q.setFromEuler(_e.set(pitch, yaw, 0, 'YXZ'))); }

export const ease = {
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  soft: (t) => t * t * (3 - 2 * t),
  inSoft: (t) => t * t * (2 - t),
  out: (t) => 1 - (1 - t) ** 3,
  linear: (t) => t,
};

/**
 * The one physical camera. Zones never touch the camera directly: they either publish a goal
 * (damped, weighted) or ask the rig to fly a path. Paths survive portal crossings because the
 * whole remaining path is carried through the portal transform.
 */
export class Rig {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(48, 1, 0.08, 6000);
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion();
    this.goal = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), stiff: 2.2, turn: 4 };
    this.path = null; this.par = new THREE.Vector2(); this.parAmt = 0.06;
    this.breath = 0;
  }
  snap(pos, quat) { this.pos.copy(pos); this.quat.copy(quat); this.goal.pos.copy(pos); this.goal.quat.copy(quat); this.path = null; }
  /** @param o {pts, keys:[{t,q}], dur, ease} — keys are orientation keyframes after t=0 */
  fly({ pts, keys, dur = 4, ease: e = ease.inOut }) {
    const all = [this.pos.clone(), ...pts];
    const curve = all.length > 2 ? new THREE.CatmullRomCurve3(all, false, 'centripetal') : new THREE.LineCurve3(all[0], all[1]);
    this.path?.resolve(false);
    if (reducedMotion) dur = Math.min(dur, 1.6);
    return new Promise((resolve) => {
      this.path = { curve, keys: [{ t: 0, q: this.quat.clone() }, ...keys], dur, e, t: 0, resolve };
    });
  }
  /** Carry camera and path through a rigid transform (portal crossing). */
  transform(M) {
    const q = new THREE.Quaternion().setFromRotationMatrix(M);
    this.pos.applyMatrix4(M); this.quat.premultiply(q);
    this.goal.pos.applyMatrix4(M); this.goal.quat.premultiply(q);
    if (this.path) {
      const c = this.path.curve;
      if (c.points) c.points.forEach((p) => p.applyMatrix4(M)); else { c.v1.applyMatrix4(M); c.v2.applyMatrix4(M); }
      c.needsUpdate = true;
      this.path.keys.forEach((k) => k.q.premultiply(q));
    }
  }
  update(dt, pointer) {
    const p = this.path;
    if (p) {
      p.t = Math.min(1, p.t + dt / p.dur);
      const k = p.e(p.t);
      p.curve.getPointAt(Math.min(k, 1), this.pos);
      let i = 1; while (i < p.keys.length - 1 && p.keys[i].t < k) i++;
      const a = p.keys[i - 1], b = p.keys[i];
      const u = ease.soft(THREE.MathUtils.clamp((k - a.t) / Math.max(1e-4, b.t - a.t), 0, 1));
      this.quat.slerpQuaternions(a.q, b.q, u);
      if (p.t >= 1) { this.path = null; this.goal.pos.copy(this.pos); this.goal.quat.copy(this.quat); p.resolve(true); }
    } else {
      this.pos.lerp(this.goal.pos, 1 - Math.exp(-this.goal.stiff * dt));
      this.quat.slerp(this.goal.quat, 1 - Math.exp(-this.goal.turn * dt));
    }
    this.par.x += (pointer.x - this.par.x) * (1 - Math.exp(-2.4 * dt));
    this.par.y += (pointer.y - this.par.y) * (1 - Math.exp(-2.4 * dt));
    this.breath += dt;
    const a = reducedMotion ? 0 : this.parAmt;
    this.cam.position.copy(this.pos);
    _e.set(this.par.y * a * 0.6 + Math.sin(this.breath * 0.43) * 0.0022 * (a > 0), -this.par.x * a + Math.sin(this.breath * 0.31) * 0.0026 * (a > 0), 0, 'YXZ');
    this.cam.quaternion.copy(this.quat).multiply(_q.setFromEuler(_e));
    this.cam.updateMatrixWorld();
  }
  forward(v = new THREE.Vector3()) { return v.copy(Z).applyQuaternion(this.quat); }
}

/** Shared yaw/pitch state with inertia, fed by drag. */
export class Look {
  constructor({ yaw = 0, pitch = 0, yawRange = Infinity, pitchMin = -1.1, pitchMax = 1.25, k = 0.0032 } = {}) {
    Object.assign(this, { yaw, pitch, yawRange, pitchMin, pitchMax, k, y0: yaw });
  }
  apply(input) {
    this.yaw += input.dx * this.k; this.pitch += input.dy * this.k;
    if (input.keys.turn) this.yaw -= input.keys.turn * 0.02;
    this.yaw = THREE.MathUtils.clamp(this.yaw, this.y0 - this.yawRange, this.y0 + this.yawRange);
    this.pitch = THREE.MathUtils.clamp(this.pitch, this.pitchMin, this.pitchMax);
  }
}
