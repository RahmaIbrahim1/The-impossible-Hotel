import * as THREE from 'three';
import { Zone } from '../core/zone.js';
import { Builder, interiorEnv, mat4, instanced } from '../core/builder.js';
import { glass, glow } from '../core/materials.js';
import { Portal, doorShape, frameGeometry } from './portals.js';
import { makeSky, skyEnv } from '../environment/atmosphere.js';
import { lookQ, ease, Look, frameQ } from '../camera/rig.js';
import { controls } from '../ui/overlay.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, ss = THREE.MathUtils.smoothstep;
const CW = 2.6, CD = 2.4, CH = 3.4;
export const FLOORS = [['hotel', 'L', 'Lobby'], ['gravity', '01', 'Gravity'], ['infinity', '02', 'Infinity'], ['sky', '03', 'Sky'], ['tidal', '04', 'Tidal'], ['time', '05', 'Time'], ['restaurant', 'M', 'Meridian'], ['spa', 'S', 'The Still']];

/**
 * The lift never moves. The building moves around it: up, sideways, through a gallery that is not
 * on any plan, out into open sky. Each destination has its own sequence.
 */
const PROGRAMS = {
  hotel:      [['up', 2.5, -1], ['gallery', 3], ['up', 2.5, -1]],
  gravity:    [['up', 2], ['turn', 3], ['up', 2]],
  infinity:   [['up', 2], ['gallery', 4], ['dark', 2]],
  sky:        [['up', 2.5], ['sky', 4.5], ['up', 1.5]],
  tidal:      [['up', 2, -1], ['gallery', 3], ['up', 2, -1]],
  time:       [['up', 2], ['sky', 3], ['gallery', 3]],
  restaurant: [['up', 3], ['sky', 4], ['side', 2]],
  spa:        [['side', 2.5], ['up', 2, -1], ['gallery', 2.5]],
};

export default class Elevator extends Zone {
  constructor(ctx) {
    super(ctx); this.id = 'elevator';
    this.env = interiorEnv(ctx.renderer, { base: 0x5a4a3a, k: 0.8 }); this.disposables.push(this.env);
    this.sky = makeSky(); this.scene.add(this.sky); this.skyTex = skyEnv(ctx.renderer); this.disposables.push(this.skyTex);
    this.scene.environment = this.env; this.scene.environmentIntensity = 0.8;
    this.look = { exposure: 1.15, aoRadius: 0.5, ao: 1, bloom: 0.14, vignette: 0.55, fog: 0, clouds: null };
    this.cloudLook = { y: -40, density: 1, veil: 0.4, ceil: 80, wind: 2, near: 3, boxA: V(-2, -1, -2), boxB: V(2, 4, 2) };
    this.sound = { hum: 0.4, drone: 0.2, root: 49, humHz: 48 };
    this.info = { kicker: 'Between floors', chapter: 'The Lift', title: 'The Lift', line: 'It does not go up. The building goes down.', hint: 'Choose a floor' };
    const L = this.lib, b = this.b;
    const bronze = L('bronze'), dbr = L('darkbronze'), wal = L('walnut'), stoneM = L('blackstone');
    // the cab
    b.box(stoneM, 0, -0.12, 0, CW, 0.12, CD); b.box(wal, 0, CH, 0, CW, 0.1, CD); b.box(glow(0xffcf9a, 1.6), 0, CH - 0.02, 0, CW - 0.6, 0.02, 0.06);
    for (const [x, z] of [[-CW / 2, -CD / 2], [CW / 2, -CD / 2], [-CW / 2, CD / 2], [CW / 2, CD / 2]]) b.box(bronze, x, 0, z, 0.08, CH, 0.08);
    for (const y of [0.95, CH - 0.04]) { b.box(bronze, 0, y, -CD / 2, CW, 0.04, 0.05); b.box(bronze, -CW / 2, y, 0, 0.05, 0.04, CD); b.box(bronze, CW / 2, y, 0, 0.05, 0.04, CD); }
    b.box(wal, -CW / 2 + 0.06, 0.92, 0, 0.06, 0.06, CD - 0.3);
    b.box(bronze, 0, 0, CD / 2, CW, 0.05, 0.14); b.box(bronze, 0, 2.6, CD / 2, CW, CH - 2.6, 0.14);
    for (const s of [-1, 1]) b.box(bronze, s * (CW / 2 - 0.08), 0, CD / 2, 0.16, 2.6, 0.14);
    // a panel
    b.box(dbr, CW / 2 - 0.08, 1.0, CD / 2 - 0.5, 0.04, 0.9, 0.28);
    for (let i = 0; i < 8; i++) b.sphere(glow(0xffd8a8, 1.4), CW / 2 - 0.1, 1.08 + i * 0.1, CD / 2 - 0.5, 0.018);
    b.finish(this.scene);
    const gm = glass({ opacity: 0.06, color: 0xd5d8d6 }); gm.envMap = this.env;
    for (const [w, x, z, ry] of [[CW, 0, -CD / 2, 0], [CD, -CW / 2, 0, Math.PI / 2], [CD, CW / 2, 0, Math.PI / 2]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, CH), gm); p.position.set(x, CH / 2, z); p.rotation.y = ry; this.scene.add(p); }
    // doors: two leaves that slide
    this.leaves = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.6, 0.04), bronze); m.position.set(s * 0.6, 1.3, CD / 2 + 0.1); this.scene.add(m); return m; });
    this.open = 1; this.openGoal = 1;
    const p = this.addPortal(new Portal({ id: 'cab', shape: doorShape.rect(2.3, 2.6), w: 2.3, h: 2.6, to: { zone: 'hotel' }, veil: 0x2a241e }));
    p.place(0, 0, CD / 2 + 0.03, Math.PI); this.entry = p;

    // outside: the shaft (concrete floors passing), the gallery (a room that isn't anywhere), the sky
    this.world = new THREE.Group(); this.scene.add(this.world);
    const sb = new Builder(), conc = L('warmconcrete', { scale: 1 }, 'conc'), lime = L('limestone');
    this.shaft = new THREE.Group(); this.world.add(this.shaft);
    for (let i = -6; i <= 6; i++) {
      const y = i * 5;
      sb.box(conc, 0, y - 0.6, -CD / 2 - 1.6, 10, 0.6, 1.2); sb.box(conc, -CW / 2 - 1.6, y - 0.6, 0, 1.2, 0.6, 10); sb.box(conc, CW / 2 + 1.6, y - 0.6, 0, 1.2, 0.6, 10);
      sb.box(glow(0xffbb77, 1.8), 0, y - 0.62, -CD / 2 - 1.05, 3, 0.02, 0.05);
      if (i % 2 === 0) sb.box(lime, CW / 2 + 2.4, y, -1.4, 0.4, 4.4, 2.2);
    }
    for (const [x, z] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.4], [2.6, 2.4]]) sb.box(dbr, x, -32, z, 0.18, 64, 0.18);
    sb.box(lime, 0, -32, -CD / 2 - 2.4, 10, 64, 0.4); sb.box(lime, -CW / 2 - 2.4, -32, 0, 0.4, 64, 10); sb.box(lime, CW / 2 + 2.4, -32, 0, 0.4, 64, 10);
    sb.finish(this.shaft);
    this.gallery = new THREE.Group(); this.world.add(this.gallery);
    const gb = new Builder(), pale = L('palestone'), burg = L('burgundy'), oak = L('oak');
    gb.box(oak, 0, -0.2, 0, 80, 0.2, 9); gb.box(pale, 0, 4.6, 0, 80, 0.3, 9); gb.box(pale, 0, 0, -4.5, 80, 4.6, 0.3); gb.box(pale, 0, 0, 4.5, 80, 4.6, 0.3);
    for (let x = -38; x <= 38; x += 4) {
      gb.box(lime, x, 0, -4.2, 0.5, 4.6, 0.4);
      const k = ((x + 40) / 4) % 3; gb.box(k === 0 ? burg : k === 1 ? L('olive') : L('mutedblue'), x + 2, 1.4, -4.3, 1.6 + k * 0.3, 1.8 - k * 0.2, 0.06);
      gb.box(glow(0xffc58a, 2.2), x + 2, 3.5, -4.25, 1.2, 0.04, 0.12);
      gb.cyl(bronze, x, 0, 3.2, 0.25, 0.9, 0.18); gb.sphere(lime, x, 1.2, 3.2, 0.3);
    }
    gb.finish(this.gallery); this.gallery.visible = false;
    const gl = new THREE.PointLight(0xffc58a, 30, 16, 1.6); gl.position.set(0, 3.5, -2); this.gallery.add(gl);
    this.cabLight = new THREE.PointLight(0xffd3a0, 6, 6, 1.5); this.cabLight.position.set(0, CH - 0.4, 0); this.scene.add(this.cabLight);
    this.sun = new THREE.DirectionalLight(0xfff0dc, 2.5); this.sun.position.set(-8, 14, 10); this.scene.add(this.sun);

    this.state = { up: 0, side: 0, turn: 0, gallery: 0, sky: 0, dark: 0 };
    this.lookE = new Look({ yaw: Math.PI, pitch: 0, pitchMin: -0.7, pitchMax: 0.9 });
    this.riding = false; this.current = 'hotel';
  }
  buildControls(el) {
    const [lab, row] = controls.buttons('Floors', FLOORS.map(([id, n, name]) => [id, `${n} · ${name}`]), (id) => this.ride(id), this.current);
    this.row = row; el.append(lab, row);
  }
  syncControls() { this.row?.set(this.current); this.row?.querySelectorAll('button').forEach((b) => (b.disabled = this.riding)); }
  arrival() { return this.entry.anchor; }
  actions() { return this.riding ? [] : [{ label: 'Step out', fn: () => this.ctx.world.travel(this.current) }]; }
  onEnter(from) {
    this.current = from === 'threshold' ? 'hotel' : from; this.entry.to = { zone: this.current }; this.openGoal = 1; this.open = 1;
    this.info.line = 'It does not go up. The building goes down.';
    this.lookE.yaw = 0; this.lookE.pitch = 0;
    // turn to face the doors, as one does
    const rig = this.ctx.rig, q = frameQ(new THREE.Quaternion(), Math.PI, -0.04);
    rig.fly({ pts: [V(0.3, 1.66, 0.1), V(0.2, 1.66, -0.4)], keys: [{ t: 1, q }], dur: 2.4 }).then(() => { this.lookE.yaw = Math.PI; });
    this.ctx.ui.refresh(this);
  }
  /** Any request to go elsewhere becomes a ride. */
  redirect(id) { if (id === this.current || this.riding) return this.riding; this.ride(id); return true; }
  /** Approach the doors from inside (step out). */
  approach(id) {
    if (this.riding || id !== this.current) return null;
    return this.ctx.world.approachPortal(this.entry);
  }
  async ride(dest) {
    const w = this.ctx.world; if (this.riding || w.travelling) return;
    if (dest === this.current) { w.travel(dest); return; }
    this.riding = true; this.syncControls(); this.ctx.ui.refresh(this);
    this.ctx.audio?.cue('ding');
    const load = dest === 'hotel' ? Promise.resolve() : w.get(dest);
    this.openGoal = 0; await this.wait(1.0);
    this.lookE.yaw = 0.55; this.lookE.pitch = 0.05; // turn to the glass: the journey is outside
    this.entry.to = { zone: '__none' };
    this.ctx.audio?.set({ hum: 1, humHz: 62 }, 0.8);
    const prog = PROGRAMS[dest];
    const lines = { up: 'Rising.', side: 'Moving sideways, briefly.', turn: 'The shaft has turned. You have not.', gallery: 'Passing a gallery that is on no plan.', sky: 'Outside the building now.', dark: 'Between rooms.' };
    for (const [kind, dur, dir = 1] of prog) {
      this.info.line = lines[kind]; this.ctx.ui.refresh(this);
      await this.segment(kind, dur, dir);
    }
    await load;
    this.ctx.audio?.set({ hum: 0.4, humHz: 48 }, 1); this.ctx.audio?.cue('ding');
    this.current = dest; this.entry.to = { zone: dest };
    this.info.line = `${FLOORS.find((f) => f[0] === dest)[2]}.`;
    this.lookE.yaw = Math.PI; this.lookE.pitch = -0.04;
    this.openGoal = 1; await this.wait(1.6);
    this.riding = false; this.syncControls(); this.ctx.ui.refresh(this);
    w.travel(dest);
  }
  wait(s) { return new Promise((r) => { this.waiters = [...(this.waiters ?? []), { t: s, r }]; }); }
  segment(kind, dur, dir) { return new Promise((r) => { this.seg = { kind, dur, dir, t: 0, r }; }); }
  camera(rig, input, dt) {
    if (this.riding) this.lookE.yawRange = 2.2;
    this.lookE.apply(input);
    const p = V(0.15, 1.66, -0.35);
    rig.goal.pos.copy(p); rig.goal.quat.copy(frameQ(new THREE.Quaternion(), this.lookE.yaw, this.lookE.pitch)); rig.goal.stiff = 3; rig.goal.turn = 4;
  }
  update(dt, t) {
    for (const wt of this.waiters ?? []) wt.t -= dt;
    const done = (this.waiters ?? []).filter((x) => x.t <= 0); this.waiters = (this.waiters ?? []).filter((x) => x.t > 0); done.forEach((x) => x.r());
    this.open = THREE.MathUtils.damp(this.open, this.openGoal, 3.2, dt);
    this.leaves.forEach((l, i) => (l.position.x = (i ? 1 : -1) * (0.6 + this.open * 1.15)));
    this.entry.mesh.visible = this.open > 0.05;
    const s = this.state, g = this.seg;
    if (g) {
      g.t += dt; const k = clamp(g.t / g.dur, 0, 1), v = Math.sin(k * Math.PI);
      if (g.kind === 'up') s.up += dt * 9 * v * g.dir;
      if (g.kind === 'side') s.side += dt * 7 * v;
      if (g.kind === 'turn') s.turn = (s.turnFrom ??= s.turn) + ease.inOut(k) * Math.PI / 2;
      for (const key of ['gallery', 'sky', 'dark']) s[key] = THREE.MathUtils.damp(s[key], g.kind === key ? 1 : 0, 3, dt);
      if (k >= 1) { this.seg = null; s.turnFrom = undefined; g.r(); }
    } else for (const key of ['gallery', 'sky', 'dark']) s[key] = THREE.MathUtils.damp(s[key], 0, 3, dt);
    // shaft scrolls (the building moving), and hides when we are elsewhere
    this.shaft.position.y = -(((s.up % 10) + 10) % 10); this.shaft.position.x = -(((s.side % 10) + 10) % 10) * 0;
    this.shaft.rotation.z = s.turn % (Math.PI * 2); this.shaft.position.x = Math.sin(s.side * 0.6) * 0.4;
    const away = Math.max(s.gallery, s.sky, s.dark);
    this.shaft.visible = away < 0.95; this.shaft.scale.setScalar(1 + away * 3);
    this.gallery.visible = s.gallery > 0.02; this.gallery.position.set(((t * 6) % 8) - 4 - (1 - s.gallery) * 60, -0.2 + (1 - s.gallery) * 0, 0);
    this.look.clouds = s.sky > 0.05 ? this.cloudLook : null; this.sky.visible = s.sky > 0.02 || !this.shaft.visible;
    this.cloudLook.y = -40 + Math.sin(t * 0.1) * 4; this.cloudLook.wind = 2 + s.sky * 6;
    this.cabLight.intensity = 6 + s.dark * -4; this.look.exposure = 1.15 + s.sky * -0.25 - s.dark * 0.1;
    this.scene.environment = s.sky > 0.5 ? this.skyTex : this.env;
  }
}
void mat4; void instanced; void lookQ;
