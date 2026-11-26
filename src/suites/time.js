import * as THREE from 'three';
import { SuiteZone, kit } from './common.js';
import { Builder, mat4 } from '../core/builder.js';
import { glow, stone } from '../core/materials.js';
import { lookQ, ease } from '../camera/rig.js';
import { controls } from '../ui/overlay.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, ss = THREE.MathUtils.smoothstep;
const RW = 12, RD = 9, RH = 5;
const C = (h) => new THREE.Color(h);
/** Key moments of the day: sky at the window, sun colour, lamp level, camera pose. */
const KEYS = [
  { h: 5,  top: C(0x1d2738), bot: C(0x6d5a5a), sun: C(0x000000), lamp: 0.9, moon: 0.5 },
  { h: 7,  top: C(0x7fa0c2), bot: C(0xf2b886), sun: C(0xffa25c), lamp: 0.25, moon: 0 },
  { h: 10, top: C(0x8db3d8), bot: C(0xe9e3d6), sun: C(0xfff0dc), lamp: 0, moon: 0 },
  { h: 14, top: C(0x7aa7d6), bot: C(0xdfe4e6), sun: C(0xffffff), lamp: 0, moon: 0 },
  { h: 18, top: C(0x6e7fa6), bot: C(0xf4a46a), sun: C(0xff8a3d), lamp: 0.45, moon: 0 },
  { h: 20, top: C(0x2a3350), bot: C(0x8a5a64), sun: C(0x30120a), lamp: 1, moon: 0.2 },
  { h: 24, top: C(0x0b1020), bot: C(0x1d2236), sun: C(0x000000), lamp: 1, moon: 0.7 },
  { h: 29, top: C(0x1d2738), bot: C(0x6d5a5a), sun: C(0x000000), lamp: 0.9, moon: 0.5 },
];
const sample = (h) => {
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].h < h) i++;
  const a = KEYS[i], b = KEYS[i + 1], k = ss(h, a.h, b.h);
  return { top: a.top.clone().lerp(b.top, k), bot: a.bot.clone().lerp(b.bot, k), sun: a.sun.clone().lerp(b.sun, k), lamp: a.lamp + (b.lamp - a.lamp) * k, moon: a.moon + (b.moon - a.moon) * k };
};
export const clockText = (h) => { const x = ((h % 24) + 24) % 24, hh = Math.floor(x), mm = Math.floor((x - hh) * 60); return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; };

/** Suite 05 — the hour is yours to set. Everything here is a pure function of time, so it runs backwards as well as forwards. */
export default class TimeSuite extends SuiteZone {
  constructor(ctx) {
    super(ctx, 'time', { base: 0x6a4c34, ceil: 0xfff0dc, side: 0xffc48a, k: 0.7, intensity: 0.6 });
    this.scene.background = new THREE.Color(0x0c0a08);
    this.look = { exposure: 1.2, aoRadius: 0.8, ao: 1, bloom: 0.16, vignette: 0.55, sat: 0.95 };
    this.sound = { drone: 0.2, hall: 0.15, tick: 0.7, tickRate: 1, root: 41.2 };
    this.info.hint = 'Drag the clock hand or the timeline · Everything you change can be reversed';
    const L = this.lib, b = this.b;
    this.dis = { a: { value: 0 }, b: { value: 1 }, duvet: { value: 0 }, fruit: { value: 0 } };
    const oak = L('oak', { panel: [1, 1] }), plaster = L('plaster', { color: 0xe6dccb }), wal = L('walnut'), bronze = L('bronze');
    // floor, walls, ceiling frame
    b.box(oak, 0, -0.2, 0, RW, 0.2, RD);
    b.box(plaster, -RW / 2, 0, 0, 0.3, RH, RD); b.box(plaster, RW / 2, 0, 0, 0.3, RH, RD); b.box(plaster, 0, 0, RD / 2, RW, RH, 0.3);
    // south wall: three tall windows set in deep reveals
    b.box(plaster, 0, 0, -RD / 2, RW, 0.6, 0.6); b.box(plaster, 0, 4.2, -RD / 2, RW, 0.8, 0.6);
    for (const x of [-5.4, -1.8, 1.8, 5.4]) b.box(plaster, x, 0.6, -RD / 2, 1.2, 3.6, 0.6);
    for (const x of [-3.6, 0, 3.6]) { b.box(wal, x, 0.55, -RD / 2 + 0.3, 2.5, 0.08, 0.5); b.box(L('darkbronze'), x, 0.6, -RD / 2 - 0.05, 0.05, 3.6, 0.06); }
    b.box(plaster, 0, RH, 0, RW, 0.3, RD);
    b.box(wal, 0, 0, RD / 2 - 0.16, RW - 0.6, 0.12, 0.03);
    // the bed and its afternoon
    kit.bed(b, L, -3.4, 2.4, Math.PI / 2 * 0 + Math.PI, { throwM: L('burgundy'), head: wal });
    b.box(wal, 3.4, 0.74, -2.2, 2.4, 0.06, 0.9); for (const k of [-1.1, 1.1]) b.box(L('darkbronze'), 3.4 + k, 0, -2.2, 0.05, 0.74, 0.8);
    kit.rug(b, L, 0.6, 0.4, 5, 3.6, L('olive'));
    b.box(L('blackstone'), 3.6, 0, 3.6, 1.2, 0.45, 1.2);
    b.finish(this.scene);

    // windows: a sky that keeps the time
    this.skyU = { uTop: { value: C(0x88aacc) }, uBot: { value: C(0xffeedd) }, uStars: { value: 0 } };
    const wm = new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: 'varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'varying vec3 vP; uniform vec3 uTop,uBot; uniform float uStars; void main(){ vec3 d=normalize(vP-cameraPosition); float k=smoothstep(-.05,.5,d.y); vec3 c=mix(uBot,uTop,k); vec2 q=floor(d.xy/max(.2,-d.z)*240.); float s=step(.997,fract(sin(dot(q,vec2(12.9,78.2)))*43758.5))*uStars*k; gl_FragColor=vec4(c*1.2+s,1.); }' });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(RW, 3.6), wm); win.position.set(0, 2.4, -RD / 2 - 0.32); this.scene.add(win);

    // the clock you can turn
    this.clock = new THREE.Group(); this.clock.position.set(-RW / 2 + 0.17, 2.7, -0.6); this.clock.rotation.y = Math.PI / 2; this.scene.add(this.clock);
    const cb = new Builder();
    cb.torus(bronze, 0, 0, 0, 1.25, 0.045); cb.torus(L('darkbronze'), 0, 0, -0.04, 1.4, 0.015);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; cb.add(bronze, new THREE.BoxGeometry(i % 6 ? 0.04 : 0.08, i % 6 ? 0.12 : 0.26, 0.03), Math.sin(a) * 1.05, Math.cos(a) * 1.05, 0, 0, 0, -a); }
    cb.sphere(bronze, 0, 0, 0.04, 0.08); cb.finish(this.clock);
    this.hand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.15, 0.03).translate(0, 0.45, 0.06), bronze); this.hand.castShadow = true; this.clock.add(this.hand);
    this.clockPlate = new THREE.Mesh(new THREE.CircleGeometry(1.45, 48), new THREE.MeshBasicMaterial({ visible: false })); this.clock.add(this.clockPlate);

    // pieces that change with the hour
    const piece = (fill, dis) => { const pb = new Builder(); fill(pb); const g = new THREE.Group(); pb.finish(g); this.scene.add(g); return g; };
    const dA = stone('walnut', { dissolve: this.dis.a }), dB = stone('bronze', { dissolve: this.dis.b }), lA = stone('linen', { dissolve: this.dis.a }), lB = stone('burgundy', { dissolve: this.dis.b });
    piece((pb) => kit.chair(pb, (n) => (n === 'walnut' ? dA : lA), 3.4, -1.3, 0.2, lA));
    piece((pb) => { pb.soft(lB, 3.4, 0.36, -1.25, 0.9, 0.12, 0.8, 0.05, 0.2); pb.soft(lB, 3.4, 0.44, -1.62, 0.9, 0.7, 0.12, 0.05, 0.2); pb.cyl(dB, 3.4, 0, -1.3, 0.04, 0.36, 0.04); pb.cyl(dB, 3.4, 0, -1.3, 0.32, 0.03, 0.32); });
    const duvet = stone('linen', { dissolve: this.dis.duvet, color: 0xf2ece2 });
    piece((pb) => { pb.soft(duvet, -3.4, 0.75, 2.0, 2.15, 0.14, 1.5, 0.06); pb.soft(duvet, -2.7, 0.88, 1.2, 0.8, 0.18, 0.6, 0.08, 0.6); });
    // candle
    this.candle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 20).translate(0, 0.5, 0), L('linen', { color: 0xf5eedf }, 'wax')); this.candle.position.set(3.0, 0.8, -2.2); this.candle.castShadow = true; this.scene.add(this.candle);
    this.flame = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8).scale(1, 2, 1), glow(0xffb45a, 6)); this.scene.add(this.flame);
    // fruit that ripens and then does not
    this.fruit = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 20, 14), new THREE.MeshStandardMaterial({ roughness: 0.55 }), 6); this.fruit.castShadow = true; this.scene.add(this.fruit);
    b.lathe(L('creammarble'), 3.8, 0.8, -2.2, [[0, 0], [0.18, 0.01], [0.24, 0.08]]); b.finish(this.scene);
    // a plant that grows while you watch
    b.lathe(L('travertine'), -4.8, 0, -3.2, [[0, 0], [0.32, 0], [0.4, 0.5], [0.42, 0.55], [0, 0.5]]); b.finish(this.scene);
    const NS = 26;
    this.stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.014, 1, 6).translate(0, 0.5, 0), L('olive'), NS);
    this.leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 6).scale(1, 0.16, 0.42), L('olive', { color: 0x5a6b3a }, 'leaf'), NS * 4);
    this.leaves.castShadow = this.stems.castShadow = true; this.scene.add(this.stems, this.leaves);
    this.stemData = Array.from({ length: NS }, (_, i) => ({ a: i * 2.399, t: 0.4 * Math.sqrt(i / NS), lean: 0.2 + (i % 5) * 0.08, len: 0.7 + ((i * 37) % 11) / 11 * 0.9 }));
    // ceiling louvers: the architecture keeps hours too
    this.louvers = [];
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(RW - 1.6, 0.04, 0.5), wal); m.position.set(0, RH - 0.35, -3.4 + i * 0.85); m.castShadow = true; this.scene.add(m); this.louvers.push(m); }
    const sky2 = new THREE.Mesh(new THREE.PlaneGeometry(RW - 1.6, 7.6).rotateX(Math.PI / 2), wm); sky2.position.set(0, RH - 0.02, 0); this.scene.add(sky2);
    // panels that slide apart at dusk, revealing the library behind
    this.panels = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.BoxGeometry(2, 3.2, 0.1), wal); m.position.set(RW / 2 - 0.22, 1.6, -1.2 + s * 1); m.rotation.y = Math.PI / 2; m.castShadow = m.receiveShadow = true; this.scene.add(m); return m; });
    kit.shelf(b, L, RW / 2 - 0.36, -1.2, 3.8, 3.0, -Math.PI / 2); b.box(glow(0xffc488, 1.2), RW / 2 - 0.3, 3.05, -1.2, 0.04, 0.03, 3.8); b.finish(this.scene);

    // light
    this.sun = new THREE.DirectionalLight(0xffffff, 0); this.scene.add(this.sun, this.sun.target); this.shadowed(this.sun, 2048, 10, 1, 60); this.sun.shadow.radius = 2;
    this.moon = new THREE.DirectionalLight(0x8aa4d8, 0); this.moon.position.set(4, 10, -12); this.scene.add(this.moon);
    this.amb = new THREE.HemisphereLight(0xbcd0e8, 0x6a5038, 0.4); this.scene.add(this.amb);
    this.lamps = [[-5.2, 1.0, 3.8], [-1.6, 1.0, 3.8], [4.8, 2.6, 2.6]].map(([x, y, z]) => { const l = new THREE.PointLight(0xffb470, 0, 9, 1.6); l.position.set(x, y, z); this.scene.add(l); return l; });
    this.candleLight = new THREE.PointLight(0xffa850, 0, 5, 1.8); this.scene.add(this.candleLight);
    this.makeEntry(3.2, 0, RD / 2 - 0.17, Math.PI, wal);

    this.h = 9; this.hGoal = 9; this.yawOff = 0; this.pitchOff = 0;
    this.spot('The clock', V(-RW / 2 + 0.3, 4.2, -0.6), () => this.setHour(this.hGoal + 3), { range: 20 });
  }
  buildControls(el, h) {
    this.slider = controls.range('Time of day', { min: 5, max: 29, step: 0.05, value: this.hGoal, ticks: ['Dawn', 'Noon', 'Dusk', 'Night'], format: clockText, onInput: (v) => (this.hGoal = v) });
    const [lab, row] = controls.buttons('Go to', [['8', 'Morning'], ['14', 'Afternoon'], ['19', 'Evening'], ['23.5', 'Night']], (v) => this.setHour(+v), null);
    void lab; el.append(this.slider, row);
  }
  setHour(v) { this.hGoal = clamp(v > 29 ? v - 24 : v, 5, 29); this.slider?.set(this.hGoal); }
  onEnter() { this.yawOff = 0; this.pitchOff = 0; this.ctx.ui.refresh(this); }
  /** Camera choreography follows the hour: east at dawn, wide at noon, toward the library at dusk, to the bed at night. */
  pose(h) {
    const k = (h - 5) / 24, P = [V(3.8, 1.55, 3.2), V(1.6, 2.1, 3.9), V(-0.6, 1.7, 2.6), V(0.4, 1.4, 0.8), V(3.6, 1.6, 3.6)], T = [V(-3.5, 1.4, -4.2), V(0, 1.6, -4.5), V(5.5, 1.6, -1.2), V(-3.4, 0.8, 2.4), V(-3.5, 1.4, -4.2)];
    const c1 = new THREE.CatmullRomCurve3(P), c2 = new THREE.CatmullRomCurve3(T);
    return { p: c1.getPoint(k), t: c2.getPoint(k) };
  }
  onDown(ray) { const hit = ray.intersectObject(this.clockPlate)[0]; if (!hit) return false; this.dragClock = true; this.onDrag(ray); return true; }
  onDrag(ray) {
    if (!this.dragClock) return;
    const hit = ray.intersectObject(this.clockPlate)[0]; if (!hit) return;
    const l = this.clock.worldToLocal(hit.point.clone()), a = Math.atan2(l.x, l.y); let hr = ((a / (Math.PI * 2)) * 12 + 12) % 12;
    // choose the hour nearest the current one (the hand turns, the day continues)
    let best = hr, bd = 99; for (let k = 0; k < 3; k++) { const c = hr + k * 12; if (c < 5 || c > 29) continue; const d = Math.abs(c - this.hGoal); if (d < bd) { bd = d; best = c; } } if (best < 5) best += 12;
    this.setHour(best);
  }
  onUp() { this.dragClock = false; }
  onHover(ray) { this.ctx.canvas.style.cursor = ray.intersectObject(this.clockPlate)[0] ? 'grab' : ''; }
  camera(rig, input, dt) {
    this.yawOff = clamp(this.yawOff - input.dx * 0.0025, -0.9, 0.9); this.pitchOff = clamp(this.pitchOff - input.dy * 0.002, -0.4, 0.4);
    if (Math.abs(input.wheel) > 0.001 || input.keys.turn) this.setHour(this.hGoal - input.wheel * 6 + input.keys.turn * dt * 2);
    this.yawOff *= Math.exp(-0.15 * dt);
    const { p, t } = this.pose(this.h);
    rig.goal.pos.copy(p); rig.goal.quat.copy(lookQ(p, t)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-this.pitchOff, this.yawOff, 0, 'YXZ')));
    rig.goal.stiff = 1.6; rig.goal.turn = 2.4;
  }
  update(dt, t) {
    const prev = this.h; this.h = THREE.MathUtils.damp(this.h, this.hGoal, 2.2, dt); const h = this.h, k = (h - 5) / 24;
    const s = sample(h);
    this.skyU.uTop.value.copy(s.top); this.skyU.uBot.value.copy(s.bot); this.skyU.uStars.value = s.moon;
    // sun crosses the southern windows east → west
    const a = ss(h, 6, 19.5) * Math.PI, el = Math.sin(a) * 0.95 + 0.08;
    this.sun.position.set(Math.cos(a) * 14, el * 12, -14).add(V(0, 0, 0)); this.sun.target.position.set(0, 0, 0);
    this.sun.color.copy(s.sun); this.sun.intensity = 6 * Math.max(s.sun.r, s.sun.g) * ss(el, 0.06, 0.25);
    this.moon.intensity = s.moon * 0.9; this.amb.intensity = 0.15 + (1 - s.lamp) * 0.4 + s.moon * 0.1; this.amb.color.copy(s.top).lerp(C(0xffffff), 0.5);
    this.lamps.forEach((l) => (l.intensity = s.lamp * 16));
    this.look.exposure = 1.15 + s.lamp * 0.35;
    // clock hand
    this.hand.rotation.z = -(h / 12) * Math.PI * 2;
    // furniture changes generation at noon; bed unmade in the evening
    this.dis.a.value = ss(h, 12.5, 15.5); this.dis.b.value = 1 - ss(h, 12.5, 15.5); this.dis.duvet.value = ss(h, 21, 23);
    // candle burns down from dusk
    const burn = ss(h, 18.5, 28.5); this.candle.scale.y = 0.3 * (1 - burn * 0.85); const lit = ss(h, 18.5, 19) * (1 - ss(h, 28.6, 28.9));
    this.flame.position.set(3.0, 0.8 + this.candle.scale.y + 0.04, -2.2); this.flame.visible = lit > 0.05; this.flame.scale.setScalar(0.8 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.06);
    this.candleLight.position.copy(this.flame.position); this.candleLight.intensity = lit * (2.4 + Math.sin(t * 11) * 0.3);
    // fruit: ripen then decay
    const ripe = ss(h, 6, 14), rot = ss(h, 18, 29), M = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < 6; i++) {
      const a2 = i * 1.05, sc = 1 - rot * 0.42; M.compose(V(3.8 + Math.cos(a2) * 0.1 * (i > 0), 0.88 + (i === 0 ? 0.08 : 0), -2.2 + Math.sin(a2) * 0.1 * (i > 0)), new THREE.Quaternion(), V(sc, sc * (1 - rot * 0.15), sc));
      this.fruit.setMatrixAt(i, M); this.fruit.setColorAt(i, col.setRGB(0.55 + ripe * 0.35, 0.55 - ripe * 0.12, 0.12).lerp(C(0x3b2a18), rot));
    }
    this.fruit.instanceMatrix.needsUpdate = true; this.fruit.instanceColor.needsUpdate = true;
    // plant growth
    const grow = ss(h, 5, 26), m = new THREE.Matrix4(), q = new THREE.Quaternion();
    this.stemData.forEach((sd, i) => {
      const g = clamp((grow - sd.t) / 0.5, 0, 1), len = sd.len * ease.out(g);
      q.setFromEuler(new THREE.Euler(Math.cos(sd.a) * sd.lean, 0, Math.sin(sd.a) * sd.lean));
      m.compose(V(-4.8, 0.5, -3.2), q, V(1, Math.max(len, 0.001), 1)); this.stems.setMatrixAt(i, m);
      const tip = V(0, len, 0).applyQuaternion(q).add(V(-4.8, 0.5, -3.2));
      for (let j = 0; j < 4; j++) {
        const lg = clamp(g * 4 - j, 0, 1) * (1 - ss(h, 25, 29) * 0.3), along = 0.45 + j * 0.18, p = V(0, len * along, 0).applyQuaternion(q).add(V(-4.8, 0.5, -3.2));
        m.compose(j === 3 ? tip : p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3 + (j % 2) * 0.4, sd.a + j * 1.7, 0.2)), V(lg * 1.4, lg, lg * 1.4)); this.leaves.setMatrixAt(i * 4 + j, m);
      }
    });
    this.stems.instanceMatrix.needsUpdate = true; this.leaves.instanceMatrix.needsUpdate = true;
    // architecture: louvers open toward noon, panels part at dusk
    const open = Math.sin(ss(h, 8, 20) * Math.PI); this.louvers.forEach((l, i) => (l.rotation.x = open * 1.25 + Math.sin(t * 0.3 + i) * 0.01));
    const part = ss(h, 17, 20) - ss(h, 27, 29); this.panels.forEach((p, i) => (p.position.z = -1.2 + (i ? 1 : -1) * (1 + part * 1.9)));
    // ticking follows the rate of change
    const rate = Math.abs(this.h - prev) / Math.max(dt, 1e-3);
    this.ctx.audio?.set({ tickRate: clamp(1 + rate * 6, 1, 14), tick: 0.5 + Math.min(rate, 1) * 0.6 }, 0.2);
  }
}
