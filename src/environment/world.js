import * as THREE from 'three';
import { Zone } from '../core/zone.js';
import { buildExterior } from '../architecture/exterior.js';
import { buildLobby, LOBBY, stairRoll, DOORS } from '../architecture/lobby.js';
import { ATMO, makeSky, skyEnv } from './atmosphere.js';
import { Look, lookQ, frameQ, ease, UP } from '../camera/rig.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const INV = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI);

/** Exterior and lobby share one scene, so arriving is a single unbroken movement. */
export default class HotelZone extends Zone {
  constructor(ctx) {
    super(ctx); this.id = 'hotel'; this.mode = 'arrival';
    this.scene.add(makeSky());
    this.scene.environment = skyEnv(ctx.renderer); this.scene.environmentIntensity = 0.62;
    this.sun = new THREE.DirectionalLight(0xffffff, 4.2); this.scene.add(this.sun, this.sun.target);
    this.shadowed(this.sun, 2048, 150, 1, 900);
    buildExterior(this); buildLobby(this);
    this.inside = -1; this.setInside(0); this.shadowClock = 0;
    this.arrivalAnchor = new THREE.Group(); this.arrivalAnchor.position.set(0, 0, 27.5); this.arrivalAnchor.rotation.y = Math.PI; this.scene.add(this.arrivalAnchor); this.arrivalAnchor.updateMatrixWorld();
    this.ang = 0; this.hgt = 3.2; this.lookL = new Look({ pitchMin: -0.75, pitchMax: 1.2 }); this.walk = null; this.inv = false;
    this.lookL.pitch = 0.16; this.drift = 0; this.reveal = 0;
    this.look = { exposure: 0.92, aoRadius: 3, ao: 0.9, bloom: 0.09, fog: 0.0005, vignette: 0.4, sat: 0.95,
      clouds: { y: -30, density: 1.2, veil: 0.3, ceil: 190, wind: 1, near: 8, boxA: V(-29, -4, -45), boxB: V(29, 68, 36) } };
    this.makeSpots();
    this.apply();
  }
  apply() {
    const a = this.mode === 'arrival';
    this.tone = a ? 'light' : 'dark';
    this.info = a ? { chapter: '', title: '', line: '', hint: '' }
      : this.inv ? { chapter: 'The Grand Lobby', title: 'The other floor', line: 'You are standing on what was the ceiling.', hint: 'Drag to circle. Scroll to rise. Take the stair to return.' }
        : { chapter: 'The Grand Lobby', title: 'Atrium', line: 'Five doors, one lift, and a stair that turns over.', hint: 'Drag to circle the atrium · Scroll to rise · W A S D to walk' };
    this.sound = a ? { wind: 0.55, drone: 0.22, root: 55 } : { wind: 0.1, drone: 0.38, hall: 0.4, root: 65.4 };
    this.ctx.ui?.refresh(this);
  }
  makeSpots() {
    const names = { gravity: 'Gravity', infinity: 'Infinity', sky: 'Sky', tidal: 'Tidal', time: 'Time' };
    for (const [id, d] of Object.entries(DOORS))
      this.spot(names[id], this.doors[id].center().add(V(0, d.h * 0.62, 0)), () => this.ctx.world.travel(id), { num: d.n, when: () => this.mode === 'lobby' && !this.inv });
    this.spot('The lift', this.doors.elevator.center().add(V(0, 2.8, 0)), () => this.ctx.world.travel('elevator'), { when: () => this.mode === 'lobby' && !this.inv });
    this.spot('The stair', this.stair.getPointAt(0.03).add(V(0, 2.4, 0)), () => this.climb(), { when: () => this.mode === 'lobby' && !this.inv });
    this.spot('The stair', this.stair.getPointAt(0.97).add(V(0, -2.4, 0)), () => this.climb(), { when: () => this.mode === 'lobby' && this.inv });
  }
  onTap(ray) {
    if (this.mode !== 'lobby' || this.inv) return;
    const hit = ray.intersectObjects(this.portals.map((p) => p.mesh), false)[0];
    if (hit) { const p = this.portals.find((q) => q.mesh === hit.object); if (p.inFront(this.ctx.rig.cam)) this.ctx.world.travel(p.id); }
  }
  onHover(ray) {
    if (this.mode !== 'lobby' || this.inv) { this.ctx.canvas.style.cursor = ''; return; }
    this.ctx.canvas.style.cursor = ray.intersectObjects(this.portals.map((p) => p.mesh), false).length ? 'pointer' : '';
  }
  setInside(k) {
    const v = k > 0.5 ? 1 : 0; if (v === this.inside) return; this.inside = v;
    const c = this.sun.shadow.camera, e = v ? 46 : 150; c.left = c.bottom = -e; c.right = c.top = e; c.updateProjectionMatrix(); this.shadowClock = 0;
  }
  /** Cinematic arrival: a long curve under the bridges, along the causeway, through the arch. */
  async enterHotel() {
    const rig = this.ctx.rig; this.entering = true; this.ctx.audio?.swell();
    const s = rig.pos.clone();
    await rig.fly({
      pts: [V(s.x * 0.6 - 60, 58, s.z - 70), V(-74, 46, 212), V(-40, 24, 138), V(-8, 8, 92), V(0, 5, 62), V(0, 4.4, 42), V(0, 4.2, 26), V(0, 4.0, 18)],
      keys: [{ t: 0.2, q: lookQ(V(-70, 56, 280), V(0, 90, 0)) }, { t: 0.48, q: lookQ(V(-50, 30, 150), V(0, 48, 10)) }, { t: 0.72, q: lookQ(V(-8, 8, 92), V(0, 13, 30)) }, { t: 0.88, q: lookQ(V(0, 4.4, 42), V(0, 9, -20)) }, { t: 1, q: lookQ(V(0, 4, 18), V(0, 10, -30)) }],
      dur: 15, ease: ease.inOut,
    });
    this.entering = false; this.arriveLobby(V(0, 4, 18));
  }
  arriveLobby(pos) {
    this.mode = 'lobby'; this.inv = false; this.walk = null; this.ang = 0; this.hgt = Math.max(3.2, pos.y); this.lookL.pitch = 0.16; this.apply();
    this.ctx.ui?.chapter('The Grand Lobby', 'Chapter two');
  }
  /** Return from elsewhere: come out of a door, then be drawn back into the orbit. */
  onEnter() {
    this.mode = 'lobby'; this.inv = false; this.walk = null;
    const p = this.ctx.rig.pos; this.ang = Math.atan2(p.x / LOBBY.rx, (p.z - LOBBY.cz) / LOBBY.rz); this.hgt = clamp(p.y, 2.2, 14); this.lookL.pitch = 0.1; this.apply();
  }
  async climb() {
    const w = this.ctx.world; if (w.travelling) return; w.travelling = true; this.ctx.ui?.refresh(this); this.ctx.audio?.cue('stair');
    const rev = this.inv, N = 24, pts = [], keys = [], c = this.stair;
    const up = new THREE.Vector3(), tan = new THREE.Vector3(), x = new THREE.Vector3(), q = new THREE.Quaternion();
    const pose = (t) => { c.getTangentAt(t, tan); x.crossVectors(UP, tan).normalize(); up.crossVectors(tan, x); q.setFromAxisAngle(tan, stairRoll(t)); up.applyQuaternion(q); return { p: c.getPointAt(t).addScaledVector(up, 1.9), u: up.clone(), d: tan.clone() }; };
    const startT = rev ? 1 : 0, first = pose(startT);
    pts.push(first.p.clone().addScaledVector(first.d, rev ? 4 : -4));
    keys.push({ t: 0.06, q: lookQ(pts[0], first.p, first.u) });
    for (let i = 0; i <= N; i++) {
      const s = i / N, t = rev ? 1 - s : s, { p, u, d } = pose(t); pts.push(p);
      const ahead = p.clone().addScaledVector(d, rev ? -9 : 9).add(V(0, rev ? -2 : 2, 0)).lerp(V(0, p.y, LOBBY.cz), 0.25);
      keys.push({ t: 0.1 + s * 0.8, q: lookQ(p, ahead, u) });
    }
    const end = rev ? V(-10, 3.2, 8) : V(-10, LOBBY.H - 3.2, 8); pts.push(end);
    keys.push({ t: 1, q: lookQ(end, V(4, rev ? 8 : LOBBY.H - 8, -20), rev ? UP : V(0, -1, 0)) });
    await this.ctx.rig.fly({ pts, keys, dur: 18, ease: ease.soft });
    this.inv = !rev; w.travelling = false;
    this.ang = Math.atan2(end.x / LOBBY.rx, (end.z - LOBBY.cz) / LOBBY.rz); this.hgt = 3.2; this.lookL.pitch = 0.12; this.walk = null; this.apply();
  }
  /** Path to a door, then beyond it. The portal carries the path across. */
  arrival(from) { return this.doors[from]?.anchor ?? this.arrivalAnchor; }
  approach(id) {
    if (this.mode !== 'lobby' || this.inv || !this.doors[id]) return null;
    const p = this.doors[id], rig = this.ctx.rig, n = V(0, 0, 1).transformDirection(p.anchor.matrixWorld), c = p.anchor.getWorldPosition(V(0, 0, 0));
    const eye = c.clone().add(V(0, id === 'elevator' ? 1.7 : Math.min(2.2, p.h * 0.36), 0));
    const far = eye.clone().addScaledVector(n, 12).lerp(rig.pos, 0.25), near = eye.clone().addScaledVector(n, 4), past = eye.clone().addScaledVector(n, -1.6);
    const q = lookQ(near, eye.clone().addScaledVector(n, -4)), d = rig.pos.distanceTo(eye);
    return { portal: p, pts: d > 13 ? [far, near, past] : [near, past], keys: [{ t: 0.45, q: lookQ(far, eye) }, { t: 0.78, q }, { t: 1, q }], dur: clamp(2.4 + d * 0.09, 3, 6.4) };
  }
  camera(rig, input, dt) {
    const g = rig.goal;
    if (this.mode === 'arrival') {
      if (this.entering) return;
      this.lookA ??= new Look({ yaw: 0, pitch: 0, yawRange: 0.5, pitchMin: -0.22, pitchMax: 0.35 });
      this.lookA.apply(input); this.lookA.yaw *= Math.exp(-0.25 * dt); this.lookA.pitch *= Math.exp(-0.25 * dt);
      this.drift += dt; const t = this.drift, por = rig.cam.aspect < 1;
      const pos = V(Math.sin(t * 0.07) * 30 - 8, 60 + Math.sin(t * 0.09) * 7, (por ? 540 : 380) + Math.cos(t * 0.06) * 16 - ease.soft(this.reveal) * 24);
      g.pos.copy(pos); g.quat.copy(lookQ(pos, V(Math.sin(t * 0.05) * 6, por ? 96 : 76, 0))).multiply(frameQ(new THREE.Quaternion(), this.lookA.yaw, this.lookA.pitch));
      g.stiff = 0.9; g.turn = 1.4; return;
    }
    g.stiff = 1.9; g.turn = 3.2;
    const k = input.keys, L = this.lookL, fr = this.inv ? INV : new THREE.Quaternion(), yOf = (h) => (this.inv ? LOBBY.H - h : h);
    if ((k.x || k.z) && !this.walk) { // step off the orbit and onto the floor
      this.walk = rig.pos.clone();
      const e = new THREE.Euler().setFromQuaternion(this.inv ? INV.clone().multiply(rig.quat) : rig.quat, 'YXZ'); L.yaw = e.y; L.pitch = clamp(e.x, -0.6, 0.6);
    }
    if (Math.abs(input.wheel) > 0.0015 || k.y) { if (this.walk) { this.ang = Math.atan2(this.walk.x / LOBBY.rx, (this.walk.z - LOBBY.cz) / LOBBY.rz); this.walk = null; } this.hgt = clamp(this.hgt - input.wheel * 26 + k.y * dt * 9, 2.2, 40); }
    if (this.walk) {
      L.apply(input);
      const f = V(-Math.sin(L.yaw), 0, -Math.cos(L.yaw)), r = V(Math.cos(L.yaw), 0, -Math.sin(L.yaw)), m = f.multiplyScalar(k.z).add(r.multiplyScalar(k.x)).applyQuaternion(fr); m.y = 0;
      this.walk.addScaledVector(m, dt * 7); this.collide(this.walk); this.walk.y = yOf(1.75);
      g.pos.copy(this.walk); g.quat.copy(frameQ(fr, L.yaw, L.pitch)); g.stiff = 3.2; g.turn = 6; return;
    }
    this.ang -= input.dx * 0.0026 * (this.inv ? -1 : 1); this.ang += dt * 0.006 - k.turn * dt * 0.7;
    L.pitch = clamp(L.pitch + input.dy * 0.003, -0.8, 1.2);
    const pos = V(Math.sin(this.ang) * LOBBY.rx, yOf(this.hgt), LOBBY.cz + Math.cos(this.ang) * LOBBY.rz);
    const tgt = V(-Math.sin(this.ang) * 8, pos.y, LOBBY.cz - Math.cos(this.ang) * 12);
    g.pos.copy(pos); g.quat.copy(lookQ(pos, tgt, this.inv ? V(0, -1, 0) : UP)).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), L.pitch));
  }
  collide(p) {
    p.x = clamp(p.x, -22, 22); p.z = clamp(p.z, -38, 27);
    for (let z = 22; z >= -38; z -= 10) for (const s of [-1, 1]) { const dx = p.x - s * 18.6, dz = p.z - z, d = Math.hypot(dx, dz); if (d < 2.1 && d > 0.01) { p.x = s * 18.6 + (dx / d) * 2.1; p.z = z + (dz / d) * 2.1; } }
    if (!this.inv) { const ex = p.x / 5.8, ez = (p.z - 13.5) / 2.7, e = Math.hypot(ex, ez); if (e < 1 && e > 0.01) { p.x = (ex / e) * 5.8; p.z = 13.5 + (ez / e) * 2.7; } }
    const lx = p.x - 9, lz = p.z + 31; if (Math.abs(lx) < 2.4 && Math.abs(lz) < 2.4) { if (Math.abs(lx) > Math.abs(lz)) p.x = 9 + Math.sign(lx) * 2.4; else p.z = -31 + Math.sign(lz) * 2.4; }
  }
  asView(on) { this.viewing = on; }
  prerender(r, cam, w, h) { if (this.inside && cam.position.y > 0 && cam.position.y < 45) super.prerender(r, cam, w, h); }
  update(dt, t, active) {
    if (active) this.reveal = Math.min(1, this.reveal + dt / 9);
    const p = this.ctx.rig.cam.position;
    const inside = Math.abs(p.x) < 25 && p.z < 33 && p.z > -42 && p.y < 57 && p.y > -1 ? 1 : 0;
    const k = (this.inK = active ? THREE.MathUtils.damp(this.inK ?? inside, inside, 1.6, dt) : 1);
    this.setInside(k);
    const L = this.look;
    L.exposure = THREE.MathUtils.lerp(0.86, 1.08, k); L.aoRadius = THREE.MathUtils.lerp(5, 1.8, k); L.bloom = 0.08 + k * 0.06; L.fog = THREE.MathUtils.lerp(0.00048, 0.0003, k);
    L.clouds.veil = THREE.MathUtils.lerp(0.26 + 0.4 * (1 - ease.soft(this.reveal)), 0.24, k); L.clouds.near = this.entering ? 1.5 : 8;
    this.sun.color.copy(ATMO.uSunCol.value);
    if (this.inside) { this.sun.target.position.set(0, 24, -5); this.sun.position.copy(ATMO.uSun.value).multiplyScalar(120).add(this.sun.target.position); }
    else { this.sun.target.position.set(0, 80, -5); this.sun.position.copy(ATMO.uSun.value).multiplyScalar(400).add(this.sun.target.position); }
    this.sun.target.updateMatrixWorld();
    this.chandelier.rotation.y = t * 0.02; this.gem.position.y = 117.5 + Math.sin(t * 0.5) * 0.4; this.gemRing.position.y = this.gem.position.y; this.gemRing.rotation.set(t * 0.3, t * 0.21, 0);
    for (const f of this.fragments) f.position.y = f.userData.y + Math.sin(t * 0.18 + f.userData.p) * 3;
    const asp = this.ctx.rig.cam.aspect;
    this.titleGroup.visible = asp > 1.05 && p.z > 140;
    this.titleGroup.scale.setScalar(Math.min(1, asp / 1.9));
    // the building is static: refresh sun shadows a few times a second, not every frame
    this.sun.shadow.autoUpdate = false; this.shadowClock -= dt; if (this.shadowClock <= 0) { this.sun.shadow.needsUpdate = true; this.shadowClock = this.inside ? 0.4 : 0.25; }
  }
}
