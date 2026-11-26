import * as THREE from 'three';
import { SuiteZone, kit } from './common.js';
import { Builder } from '../core/builder.js';
import { glass, glow, stone } from '../core/materials.js';
import { makeSky, skyEnv, ATMO } from '../environment/atmosphere.js';
import { Look, lookQ, ease } from '../camera/rig.js';
import { controls } from '../ui/overlay.js';
import { quality } from '../core/performance.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const RW = 16, RD = 11, RH = 3.6;

/** Suite 03 — sleep above the clouds. Nothing holds it up. */
export default class SkySuite extends SuiteZone {
  constructor(ctx) {
    super(ctx, 'sky', { base: 0xc8cfd6, ceil: 0xffffff, win: 0xd8e6f2, side: 0xfff4e6, k: 1.2, intensity: 0.9 });
    this.scene.background = null; this.scene.add(makeSky());
    this.skyEnvTex = skyEnv(ctx.renderer); this.disposables.push(this.skyEnvTex);
    this.look = { exposure: 0.95, aoRadius: 0.8, ao: 0.85, bloom: 0.1, fog: 0.0007, vignette: 0.35, sat: 0.94,
      clouds: { y: -72, density: 1.1, veil: 0.32, ceil: 40, wind: 1, near: 3, boxA: V(-9, -30, -7), boxB: V(9, 6, 7) } };
    this.tone = 'light';
    this.sound = { wind: 0.8, air: 0.5, drone: 0.15, root: 58.27 };
    this.info.hint = 'Scroll or use the altitude control to go outside and beneath · Drag to look · Hold “Wind” for a gust';
    const L = this.lib, b = this.b;
    const envd = (m, k = 1) => { m.envMap = this.skyEnvTex; m.envMapIntensity = k; return m; };
    const pale = envd(L('palestone', { panel: [2, 1] })), white = envd(L('plaster', { color: 0xf1ede6 })), bronze = envd(L('bronze'), 1.2), linen = L('linen', { color: 0xf3efe8 });
    this.root = new THREE.Group(); this.scene.add(this.root);

    // deck: stone frame around a glass floor
    b.box(pale, 0, -0.6, -RD / 2 + 1.2, RW, 0.6, 2.4); b.box(pale, 0, -0.6, RD / 2 - 1.1, RW, 0.6, 2.2);
    b.box(pale, -RW / 2 + 1.5, -0.6, 0, 3, 0.6, RD - 4.6); b.box(pale, RW / 2 - 1.5, -0.6, 0, 3, 0.6, RD - 4.6);
    for (let x = -4.5; x <= 4.5; x += 3) b.box(bronze, x, -0.5, 0, 0.08, 0.5, RD - 4.6);
    b.box(bronze, 0, -0.5, 0, RW - 6, 0.5, 0.08);
    // roof: a thin slab, deep overhang, lit soffit
    b.box(white, 0, RH, -0.6, RW + 3, 0.34, RD + 2.2); b.box(glow(0xfff0dc, 1.5), 0, RH - 0.01, -0.6, RW - 1, 0.02, 0.08);
    // back wall in stone, the only solid thing
    b.box(pale, 0, 0, -RD / 2 + 0.2, RW, RH, 0.4);
    for (const x of [-RW / 2, -RW / 4, 0, RW / 4, RW / 2]) { b.box(bronze, x, 0, RD / 2, 0.07, RH, 0.07); }
    for (const z of [-RD / 4, RD / 4 - 1]) for (const s of [-1, 1]) b.box(bronze, s * RW / 2, 0, z, 0.07, RH, 0.07);
    // furniture: white, low, as little as possible
    kit.bed(b, L, -0.4, -2.9, 0, { frame: white, linen, throwM: L('mutedblue', { color: 0x9fb0be }), head: pale });
    b.soft(linen, 4.4, 0.1, -3.4, 2.4, 0.42, 0.95, 0.12); b.soft(white, 4.4, 0, -3.4, 2.5, 0.12, 1.0, 0.03);
    kit.tub(b, L, 5.2, 2.4, envd(L('creammarble', { roughness: 0.12 }))); b.cyl(bronze, 6.05, 0, 2.4, 0.025, 1.1); b.box(bronze, 5.9, 1.08, 2.4, 0.32, 0.025, 0.025);
    kit.chair(b, L, -0.4, 1.6, -0.7, linen); kit.chair(b, L, 0.9, 1.9, 0.5, linen); kit.table(b, L, 0.25, 0.9, 0.38, 0.5, white);
    kit.lamp(b, L, -6.6, 3.6, 1.5);
    // underside: the building continued, upside down, going nowhere
    const steps = [[-0.6, 2.2, RW + 0.6, RD + 0.6], [-2.8, 2.4, 11, 7.6], [-5.2, 3, 7, 5], [-8.2, 4, 3.6, 2.6], [-12.2, 6, 1.4, 1]];
    steps.forEach(([y, h, w, d], i) => { const top = y; b.box(i % 2 ? white : pale, 0, top - h, 0, w, h, d); });
    b.torus(bronze, 0, -14.4, 0, 1.1, 0.05, Math.PI / 2); b.sphere(glow(0xfff2dc, 3.4), 0, -14.4, 0, 0.3);
    // a cable or two, going up into nothing
    for (const [x, z] of [[-RW / 2 + 0.4, -RD / 2 + 0.4], [RW / 2 - 0.4, -RD / 2 + 0.4], [-RW / 2 + 0.4, RD / 2 - 0.4], [RW / 2 - 0.4, RD / 2 - 0.4]]) b.cyl(L('darkbronze'), x, RH + 0.3, z, 0.03, 160, 0.03, 8);
    b.finish(this.root);

    // glass floor and walls
    const gf = glass({ opacity: 0.12, color: 0xdbe6ea, roughness: 0.02 }); gf.envMap = this.skyEnvTex;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(RW - 6, 0.04, RD - 4.6), gf); floor.position.y = -0.02; this.root.add(floor);
    const gw = glass({ opacity: 0.08, color: 0xe2ecf0 }); gw.envMap = this.skyEnvTex;
    const pane = (w, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, RH), gw); m.position.set(x, RH / 2, z); m.rotation.y = ry; this.root.add(m); };
    pane(RW, 0, RD / 2, 0); pane(RD - 0.4, -RW / 2, 0, Math.PI / 2); pane(RD - 0.4, RW / 2, 0, Math.PI / 2);

    // sheer curtains that answer the wind
    this.curtains = [];
    const cm = new THREE.MeshStandardMaterial({ color: 0xf7f3ec, roughness: 1, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    for (const [x, z, ry] of [[-6.4, RD / 2 - 0.35, 0], [6.6, RD / 2 - 0.35, 0], [-RW / 2 + 0.35, 2.4, Math.PI / 2]]) {
      const g = new THREE.PlaneGeometry(2.4, RH - 0.15, 18, 22); g.translate(0, -(RH - 0.15) / 2, 0);
      const m = new THREE.Mesh(g, cm); m.position.set(x, RH - 0.05, z); m.rotation.y = ry; this.root.add(m);
      this.curtains.push({ m, base: Float32Array.from(g.attributes.position.array), ph: Math.random() * 6 });
    }

    // the hotel, far away and to one side
    const far = new Builder(), fm = stone('limestone', { scale: 0.3 });
    for (const s of [-1, 1]) far.box(fm, s * 80, -30, 0, 24, 226, 50); far.box(fm, 0, 196, 0, 184, 24, 50); far.box(fm, 0, -6, 0, 56, 72, 70); far.box(fm, 0, 170, 0, 50, 26, 60);
    const fg = new THREE.Group(); far.finish(fg, { cast: false }); fg.position.set(-1300, -80, 700); fg.rotation.y = 1.9; this.scene.add(fg);

    this.sun = new THREE.DirectionalLight(0xffffff, 3.6); this.scene.add(this.sun, this.sun.target); this.shadowed(this.sun, 2048, 18, 1, 80);
    this.hemi = new THREE.HemisphereLight(0xdfe9f2, 0xb8b2aa, 0.5); this.scene.add(this.hemi);
    this.makeEntry(-5.6, 0, -RD / 2 + 0.42, 0, pale);

    this.v = 0; this.vGoal = 0; this.ang = 0.35; this.lookS = new Look({ pitchMin: -1, pitchMax: 1.3 }); this.gust = 0; this.wind = 0.25;
    this.spot('Go outside', V(6, 1.6, RD / 2 + 0.6), () => this.setV(0.42), { when: () => this.v < 0.2, range: 30 });
    this.spot('Look beneath', V(0, -6, RD / 2), () => this.setV(1), { when: () => this.v > 0.25 && this.v < 0.7, range: 60 });
    this.spot('Back inside', V(0, 1.4, 0), () => this.setV(0), { when: () => this.v > 0.3, range: 80 });
  }
  buildControls(el, h) {
    this.alt = controls.range('Altitude', { min: 0, max: 1, step: 0.01, value: this.vGoal, ticks: ['Inside', 'Terrace', 'Beneath'], format: (v) => (v < 0.2 ? 'In the room' : v < 0.6 ? 'Around the suite' : `${Math.round(v * 30)} m below`), onInput: (v) => (this.vGoal = v) });
    const gust = h('button', { class: 'ctl', 'aria-pressed': 'false', onpointerdown: () => { this.gusting = true; gust.setAttribute('aria-pressed', 'true'); }, onpointerup: () => { this.gusting = false; gust.setAttribute('aria-pressed', 'false'); }, onpointerleave: () => { this.gusting = false; gust.setAttribute('aria-pressed', 'false'); }, onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') this.gust = 1.4; } }, 'Wind');
    el.append(this.alt, h('div', { class: 'ctl-row' }, gust));
  }
  setV(v) { this.vGoal = v; this.alt?.set(v); }
  onEnter() { this.v = this.vGoal = 0; this.alt?.set(0); this.lookS.yaw = Math.PI - 0.5; this.lookS.pitch = -0.12; this.ctx.ui.refresh(this); }
  /** One curve for the camera: inside the room, around the terrace, then down beneath the floor. */
  pose(v, ang, L) {
    if (v < 0.12) { const k = v / 0.12; const p = V(-1.2 + k * 2, 1.62, 2.6 + k * 1.5); return { p, q: lookQ(p, p.clone().add(V(-Math.sin(L.yaw), Math.tan(L.pitch), -Math.cos(L.yaw)))) }; }
    const k = ease.soft(clamp((v - 0.12) / 0.4, 0, 1)), d = ease.soft(clamp((v - 0.5) / 0.5, 0, 1));
    const r = THREE.MathUtils.lerp(5, 21, k) - d * 5, y = THREE.MathUtils.lerp(1.8, 5.5, k) - d * 32;
    const p = V(Math.sin(ang) * r, y, Math.cos(ang) * r);
    const t = V(0, THREE.MathUtils.lerp(1, 0.6, k) - d * 6, 0);
    return { p, q: lookQ(p, t).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), L.pitch * 0.4)) };
  }
  camera(rig, input, dt) {
    const L = this.lookS;
    if (Math.abs(input.wheel) > 0.001 || input.keys.y) { this.vGoal = clamp(this.vGoal + input.wheel * 1.4 - input.keys.y * dt * 0.4, 0, 1); this.alt?.set(this.vGoal); }
    this.v = THREE.MathUtils.damp(this.v, this.vGoal, 1.6, dt);
    if (this.v < 0.12) L.apply(input); else { this.ang -= input.dx * 0.0035 + input.keys.turn * dt * 0.6; L.pitch = clamp(L.pitch + input.dy * 0.002, -0.8, 0.8); }
    if (input.speed > 30) this.gust = Math.min(1.4, this.gust + dt * 0.8);
    const { p, q } = this.pose(this.v, this.ang, L);
    rig.goal.pos.copy(p); rig.goal.quat.copy(q); rig.goal.stiff = 2.6; rig.goal.turn = 3.5;
  }
  update(dt, t) {
    if (this.gusting) this.gust = Math.min(1.4, this.gust + dt * 1.2);
    this.gust *= Math.exp(-0.6 * dt); this.wind = 0.25 + this.gust;
    this.look.clouds.wind = 1 + this.gust * 5; this.ctx.audio?.set({ wind: 0.6 + this.gust * 0.7, air: 0.4 + this.gust * 0.6 }, 0.5);
    // the suite answers the wind: it sways, a little
    this.root.rotation.z = Math.sin(t * 0.21) * 0.004 * (1 + this.gust * 3); this.root.rotation.x = Math.sin(t * 0.17 + 1) * 0.003 * (1 + this.gust * 3);
    this.root.position.y = Math.sin(t * 0.3) * 0.08;
    for (const c of this.curtains) {
      const a = c.m.geometry.attributes.position, B = c.base;
      for (let i = 0; i < a.count; i++) {
        const x = B[i * 3], y = B[i * 3 + 1], hang = -y / RH;
        const w = Math.sin(x * 2.1 + t * (1.3 + this.wind) + c.ph) * 0.06 + Math.sin(x * 4.7 - t * 2.3 + y * 1.5) * 0.03;
        a.setZ(i, B[i * 3 + 2] + (w * (0.6 + this.wind * 1.8) + this.gust * 0.4) * hang * hang * 1.8);
        a.setX(i, x + Math.sin(t * 0.9 + y + c.ph) * 0.05 * this.wind * hang);
      }
      a.needsUpdate = true; c.m.geometry.computeVertexNormals();
    }
    this.sun.position.copy(ATMO.uSun.value).multiplyScalar(40); this.sun.target.position.set(0, 0, 0); this.sun.color.copy(ATMO.uSunCol.value);
    this.look.ao = this.v > 0.4 ? 0.5 : 0.85;
    this.look.clouds.veil = quality.name === 'low' ? 0.2 : 0.32;
  }
}
