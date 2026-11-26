import * as THREE from 'three';
import { Zone } from '../core/zone.js';
import { interiorEnv } from '../core/builder.js';
import { glow } from '../core/materials.js';
import { Portal, frameGeometry } from '../architecture/portals.js';
import { DOORS } from '../architecture/lobby.js';
import { ATMO, SKY_GLSL } from '../environment/atmosphere.js';
import { suiteById } from '../booking/bookingData.js';

/** Shared scaffolding for the five suites: entry door back to the lobby, image-based light, captions. */
export class SuiteZone extends Zone {
  constructor(ctx, id, envOpts = {}) {
    super(ctx); this.id = id; this.suite = suiteById(id);
    this.env = interiorEnv(ctx.renderer, envOpts);
    this.scene.environment = this.env; this.scene.environmentIntensity = envOpts.intensity ?? 0.7;
    this.scene.background = new THREE.Color(0x0e0d0c);
    this.disposables.push(this.env);
    this.info = { kicker: `Suite ${this.suite.num}`, chapter: this.suite.name, title: this.suite.short, line: this.suite.law, hint: '' };
  }
  /** The way back: a door shaped like its twin in the lobby. +Z of the anchor faces into the room. */
  makeEntry(x, y, z, ry, frameMat, rx = 0, rz = 0) {
    const d = DOORS[this.id];
    const p = this.addPortal(new Portal({ id: 'exit', shape: d.shape, w: d.w, h: d.h, to: { zone: 'hotel' }, veil: 0xbfae94 }));
    p.place(x, y, z, ry, rx, rz);
    const f = new THREE.Mesh(frameGeometry(d.shape, 0.32, 0.5), frameMat); f.castShadow = f.receiveShadow = true; p.anchor.add(f);
    this.entry = p;
    return p;
  }
  arrival() { return this.entry.anchor; }
  actions() {
    return [
      { label: 'Reserve this suite', fn: () => this.ctx.ui.open('book', { suiteId: this.id }) },
      { label: 'Back to the lobby', fn: () => this.ctx.world.travel('hotel') },
    ];
  }
}

/** A window onto the cloud sea, rendered as if infinitely far (no geometry needed behind it). */
export function skyWindow(w, h, { tint = [1, 1, 1], gain = 1.25 } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...ATMO, uGain: { value: gain }, uTint: { value: new THREE.Vector3(...tint) } },
    vertexShader: 'varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vP; uniform float uGain, uTime; uniform vec3 uTint; uniform mediump sampler3D tCloud; ${SKY_GLSL}
      void main(){ vec3 d=normalize(vP-cameraPosition); vec3 c=skyColor(d);
        if(d.y<0.02){ vec2 q=d.xz/max(.04,-d.y+.04); float n=texture(tCloud,vec3(q*.09+uTime*.003,.4)).r*.7+texture(tCloud,vec3(q*.3,.7)).r*.3; float s=smoothstep(.3,.75,n);
          c=mix(c, mix(uBelow*.7,uHorizon*.85+uSunCol*.35,s), smoothstep(.02,-.12,d.y)); }
        gl_FragColor=vec4(c*uGain*uTint,1.); }`,
  });
  m.userData.noShadow = true;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

/** Furniture kit. Every piece is placed in the builder's current frame; y is the floor. */
export const kit = {
  bed(b, L, x, z, ry = 0, { frame = L('walnut'), linen = L('linen'), throwM = L('burgundy'), head = L('plaster') } = {}) {
    const c = Math.cos(ry), s = Math.sin(ry), P = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
    let [px, pz] = P(0, 0);
    b.soft(frame, px, 0.12, pz, 2.3, 0.3, 2.3, 0.04, ry);
    b.box(L('darkbronze'), px, 0, pz, 2.0, 0.12, 2.0, ry);
    b.soft(linen, px, 0.42, pz + 0, 2.08, 0.3, 2.12, 0.1, ry);
    [px, pz] = P(0, 0.3); b.soft(throwM, px, 0.7, pz, 2.14, 0.05, 0.6, 0.02, ry);
    for (const k of [-0.5, 0.5]) { [px, pz] = P(k, -0.82); b.soft(linen, px, 0.72, pz, 0.85, 0.2, 0.42, 0.09, ry); }
    [px, pz] = P(0, -1.2); b.soft(head, px, 0.12, pz, 3.0, 1.45, 0.14, 0.03, ry);
    for (const k of [-1.75, 1.75]) { [px, pz] = P(k, -0.9); b.soft(frame, px, 0.0, pz, 0.6, 0.5, 0.45, 0.03, ry); b.sphere(glow(0xffc48a, 2.2), px, 0.92, pz, 0.13); b.cyl(L('bronze'), px, 0.5, pz, 0.015, 0.3); }
    return b;
  },
  sofa(b, L, x, z, ry = 0, w = 2.6, fabric = L('linen')) {
    const c = Math.cos(ry), s = Math.sin(ry), P = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
    let [px, pz] = P(0, 0); b.soft(fabric, px, 0.08, pz, w, 0.36, 1.0, 0.1, ry);
    [px, pz] = P(0, -0.38); b.soft(fabric, px, 0.4, pz, w, 0.42, 0.26, 0.1, ry);
    for (const k of [-1, 1]) { [px, pz] = P((k * (w - 0.2)) / 2, 0); b.soft(fabric, px, 0.4, pz, 0.22, 0.24, 1.0, 0.09, ry); }
    [px, pz] = P(0, 0); b.box(L('darkbronze'), px, 0, pz, w - 0.2, 0.08, 0.8, ry);
    return b;
  },
  chair(b, L, x, z, ry = 0, fabric = L('olive')) {
    const c = Math.cos(ry), s = Math.sin(ry), P = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
    let [px, pz] = P(0, 0); b.soft(fabric, px, 0.3, pz, 0.78, 0.16, 0.72, 0.06, ry);
    [px, pz] = P(0, -0.32); b.soft(fabric, px, 0.44, pz, 0.78, 0.5, 0.12, 0.05, ry, -0.12);
    for (const [dx, dz] of [[-0.33, -0.3], [0.33, -0.3], [-0.33, 0.3], [0.33, 0.3]]) { [px, pz] = P(dx, dz); b.cyl(L('walnut'), px, 0, pz, 0.025, 0.3); }
    return b;
  },
  table(b, L, x, z, r = 0.6, h = 0.72, top = L('blackstone')) { b.cyl(top, x, h - 0.04, z, r, 0.04, r, 48); b.cyl(L('bronze'), x, 0, z, 0.05, h - 0.04, 0.05, 12); b.cyl(L('bronze'), x, 0, z, r * 0.5, 0.03, r * 0.5, 32); return b; },
  lamp(b, L, x, z, h = 1.6) { b.cyl(L('darkbronze'), x, 0, z, 0.16, 0.03); b.cyl(L('bronze'), x, 0.03, z, 0.012, h); b.lathe(L('linen', { side: THREE.DoubleSide }, 'shade'), x, h - 0.1, z, [[0.22, 0], [0.16, 0.32]]); b.sphere(glow(0xffc690, 3), x, h, z, 0.06); return b; },
  shelf(b, L, x, z, w, h, ry = 0, R = Math.random) {
    const c = Math.cos(ry), s = Math.sin(ry), P = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
    const wood = L('walnut'); let [px, pz] = P(0, 0);
    b.box(wood, px, 0, pz, w, h, 0.06, ry);
    const cov = [L('burgundy'), L('olive'), L('linen'), L('mutedblue'), L('darkbronze')];
    for (let y = 0.02; y < h - 0.3; y += 0.42) {
      [px, pz] = P(0, 0.17); b.box(wood, px, y, pz, w, 0.03, 0.34, ry);
      let dx = -w / 2 + 0.06;
      while (dx < w / 2 - 0.1) { const bw = 0.03 + R() * 0.05, bh = 0.24 + R() * 0.12; if (R() < 0.12) { dx += 0.2; continue; } [px, pz] = P(dx + bw / 2, 0.17); b.box(cov[(R() * 5) | 0], px, y + 0.03, pz, bw, bh, 0.24, ry); dx += bw + 0.004; }
    }
    return b;
  },
  tub(b, L, x, z, m = L('creammarble')) { b.lathe(m, x, 0, z, [[0, 0], [0.8, 0], [0.92, 0.1], [0.9, 0.58], [0.84, 0.6], [0.78, 0.18], [0, 0.16]], 64); return b; },
  rug(b, L, x, z, w, d, m = L('linen'), ry = 0) { b.box(m, x, 0.0, z, w, 0.02, d, ry); return b; },
};
