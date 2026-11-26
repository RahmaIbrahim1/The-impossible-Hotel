import * as THREE from 'three';
import { Zone } from '../core/zone.js';
import { interiorEnv } from '../core/builder.js';
import { glass, glow } from '../core/materials.js';
import { Planar } from '../core/renderer.js';
import { Portal, doorShape, frameGeometry } from '../architecture/portals.js';
import { makeSky, skyEnv, ATMO } from '../environment/atmosphere.js';
import { kit } from '../suites/common.js';
import { lookQ, Look } from '../camera/rig.js';
import { quality } from '../core/performance.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const LEN = 44, WID = 11, HGT = 6.4;

/** Meridian — one long table inside the lintel, two hundred metres up, and its reflection laid on the ceiling. */
export default class Restaurant extends Zone {
  constructor(ctx) {
    super(ctx); this.id = 'restaurant';
    this.scene.add(makeSky()); this.skyTex = skyEnv(ctx.renderer); this.env = interiorEnv(ctx.renderer, { base: 0x4a3a2c, k: 0.7 });
    this.disposables.push(this.skyTex, this.env);
    this.scene.environment = this.env; this.scene.environmentIntensity = 0.6;
    this.look = { exposure: 1.05, aoRadius: 0.9, ao: 1, bloom: 0.2, fog: 0.0005, vignette: 0.5, sat: 0.92,
      clouds: { y: -150, density: 1.1, veil: 0.35, ceil: -40, wind: 0.6, near: 6, boxA: V(-30, -10, -10), boxB: V(30, 12, 10) } };
    this.sound = { wind: 0.25, hall: 0.35, drone: 0.25, root: 55 };
    this.info = { kicker: 'Dining · inside the lintel', chapter: 'Meridian', title: 'Meridian', line: 'Eighteen seats at one table. The other table is on the ceiling.', hint: 'Scroll to walk the length of the table · Drag to look' };
    const L = this.lib, b = this.b;
    this.planar = new Planar(V(0, 1, 0), V(0, 0, 0), { strength: 0.7, blur: 0.01, f0: 0.06 }); this.planars.push(this.planar);
    const floor = L('blackstone', { planar: this.planar.uniforms, panel: [2.2, 2.2], roughness: 0.18 }, 'floor');
    const lime = L('limestone', { wash: { y: 0, reach: 3, intensity: 0.25, color: 0xffa860 } }), wal = L('walnut'), bronze = L('bronze'), linen = L('linen');
    b.box(floor, 0, -0.2, 0, LEN, 0.2, WID); b.box(L('blackstone', { roughness: 0.4 }, 'ceil'), 0, HGT, 0, LEN, 0.3, WID);
    b.box(lime, -LEN / 2, 0, 0, 0.6, HGT, WID); b.box(lime, LEN / 2, 0, 0, 0.6, HGT, WID);
    for (let x = -LEN / 2 + 2; x <= LEN / 2 - 2; x += 4) for (const s of [-1, 1]) b.box(lime, x, 0, s * (WID / 2 - 0.3), 0.7, HGT, 0.6);
    // the table, and its counterpart overhead
    const table = (y, flip) => {
      const sgn = flip ? -1 : 1, base = flip ? HGT : 0;
      const Y = (v) => base + sgn * v;
      b.box(wal, 0, flip ? Y(0.76) : 0.72, 0, 24, 0.06, 1.5);
      for (let x = -10; x <= 10; x += 5) b.box(L('darkbronze'), x, flip ? Y(0.72) : 0, 0, 0.12, 0.72, 1.1);
      b.box(linen, 0, flip ? Y(0.79) : 0.78, 0, 23, 0.01, 0.5);
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
        const x = -10.5 + i * 2.6;
        if (!flip) kit.chair(b, L, x, s * 1.25, s > 0 ? Math.PI : 0, i % 3 ? L('burgundy') : L('olive'));
        else { b.soft(L('burgundy'), x, Y(0.46), s * 1.25, 0.76, 0.14, 0.7, 0.05); b.soft(L('burgundy'), x, Y(1.0), s * 1.57, 0.76, 0.5, 0.12, 0.05); }
        b.cyl(glass({ opacity: 0.2 }), x + 0.3, flip ? Y(0.98) : 0.78, s * 0.45, 0.035, 0.2, 0.03, 16);
        b.cyl(L('creammarble'), x, flip ? Y(0.8) : 0.78, s * 0.42, 0.15, 0.02, 0.15, 32);
      }
      for (let x = -10; x <= 10; x += 2.5) { b.cyl(L('linen', { color: 0xf3ecdf }, 'wax'), x, flip ? Y(1.1) : 0.78, 0, 0.022, 0.32, 0.022, 10); b.sphere(glow(0xffb560, 6), x, flip ? Y(1.16) : 1.14, 0, 0.018); }
    };
    table(0, false); table(0, true);
    b.box(bronze, 0, HGT - 0.02, 0, 26, 0.02, 0.05);
    b.finish(this.scene);
    // glass on both long sides: the cloud sea is the wallpaper
    const gm = glass({ opacity: 0.06 }); gm.envMap = this.skyTex;
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(LEN, HGT), gm); p.position.set(0, HGT / 2, s * (WID / 2)); this.scene.add(p); }
    this.candles = [];
    for (let x = -10; x <= 10; x += 5) { const l = new THREE.PointLight(0xffb460, 2.4, 6, 1.8); l.position.set(x, 1.4, 0); this.scene.add(l); this.candles.push(l); }
    this.sun = new THREE.DirectionalLight(0xfff0dc, 3); this.scene.add(this.sun, this.sun.target); this.shadowed(this.sun, 2048, 26, 1, 120);
    const p = this.addPortal(new Portal({ id: 'door', shape: doorShape.arch(2.6, 4.4), w: 2.6, h: 4.4, to: { zone: 'elevator' }, veil: 0x4a3a2c }));
    p.place(-LEN / 2 + 0.32, 0, 0, Math.PI / 2); this.entry = p;
    const fr = new THREE.Mesh(frameGeometry(doorShape.arch(2.6, 4.4), 0.3, 0.5), bronze); p.anchor.add(fr);
    this.x = -16; this.xGoal = -14; this.lookR = new Look({ yaw: -Math.PI / 2, pitch: -0.05, pitchMin: -0.8, pitchMax: 1.1 });
    this.spot('The menu', V(-3, 1.6, 0), () => this.ctx.ui.open('hotel', { tab: 'dining' }), { range: 30 });
    this.spot('Reserve a table', V(6, 1.6, 0), () => this.ctx.ui.open('hotel', { tab: 'dining' }), { range: 30 });
  }
  arrival() { return this.entry.anchor; }
  actions() { return [{ label: 'Reserve a table', fn: () => this.ctx.ui.open('hotel', { tab: 'dining' }) }, { label: 'Back to the lobby', fn: () => this.ctx.world.travel('hotel') }]; }
  onEnter() { this.xGoal = -14; this.lookR.yaw = -Math.PI / 2 - 0.25; this.lookR.pitch = 0; this.ctx.ui.refresh(this); }
  approach(id) { return id === 'hotel' || id === 'elevator' ? this.ctx.world.approachPortal(this.entry) : null; }
  camera(rig, input, dt) {
    this.lookR.apply(input);
    if (Math.abs(input.wheel) > 0.001 || input.keys.z) this.xGoal = clamp(this.xGoal - input.wheel * 30 + input.keys.z * dt * 4, -19, 19);
    this.x = THREE.MathUtils.damp(this.x, this.xGoal, 1.5, dt);
    const p = V(this.x, 1.65, 2.9 + Math.sin(this.x * 0.15) * 0.3);
    rig.goal.pos.copy(p); rig.goal.quat.copy(lookQ(p, p.clone().add(V(Math.cos(-this.lookR.yaw - Math.PI / 2), Math.tan(this.lookR.pitch), Math.sin(-this.lookR.yaw - Math.PI / 2)))));
    rig.goal.stiff = 2.2; rig.goal.turn = 3.5;
  }
  update(dt, t) {
    this.candles.forEach((l, i) => (l.intensity = 2.2 + Math.sin(t * 9 + i) * 0.2 + Math.sin(t * 5.3 + i * 2) * 0.15));
    this.sun.position.copy(ATMO.uSun.value).multiplyScalar(60); this.sun.color.copy(ATMO.uSunCol.value);
  }
  asView(on) { this.planar.uniforms.uPlanar.value.x = on || !quality.planar ? 0 : 0.7; }
}
