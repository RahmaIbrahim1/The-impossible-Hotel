import * as THREE from 'three';
import { SuiteZone, skyWindow, kit } from './common.js';
import { glow } from '../core/materials.js';
import { Planar, FullScreen } from '../core/renderer.js';
import { Look, lookQ, ease } from '../camera/rig.js';
import { controls } from '../ui/overlay.js';
import { quality } from '../core/performance.js';
import { noiseTexture } from '../core/noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const P = { x0: -3.5, x1: 6.5, z0: -4.5, z1: 1.5, cx: 1.5, cz: -1.5, bottom: -1.9 }; // the floor pool
const HALL = { w: 20, d: 15, h: 9 };

/** Height-field ripples on the GPU (two half-float targets, ping-pong). */
class Ripples {
  constructor(r, size = 256) {
    this.r = r; this.size = size;
    const o = { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.a = new THREE.WebGLRenderTarget(size, size, o); this.b = new THREE.WebGLRenderTarget(size, size, o);
    this.sim = new FullScreen(`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tPrev; uniform vec2 uT; uniform vec4 uDrop; uniform float uDamp;
      void main(){ vec4 c=texture(tPrev,vUv); float avg=(texture(tPrev,vUv+vec2(uT.x,0)).r+texture(tPrev,vUv-vec2(uT.x,0)).r+texture(tPrev,vUv+vec2(0,uT.y)).r+texture(tPrev,vUv-vec2(0,uT.y)).r)*.25;
        c.g+=(avg-c.r)*2.; c.g*=uDamp; c.r+=c.g; c.r*=.998;
        float d=length((vUv-uDrop.xy)*vec2(1.,.6)); if(uDrop.z>0.){ float k=max(0.,1.-d/uDrop.z); c.r+=(.5-cos(k*3.14159)*.5)*uDrop.w; }
        vec2 e=min(vUv,1.-vUv); c.r*=smoothstep(0.,.02,min(e.x,e.y)); o=c; }`,
    { tPrev: { value: null }, uT: { value: new THREE.Vector2(1 / size, 1 / size) }, uDrop: { value: new THREE.Vector4() }, uDamp: { value: 0.986 } });
    this.queue = [];
  }
  drop(u, v, rad = 0.03, s = 0.6) { this.queue.push([u, v, rad, s]); }
  step(n = 2) {
    const prev = this.r.getRenderTarget();
    for (let i = 0; i < n; i++) {
      const d = this.queue.shift(); this.sim.u.uDrop.value.set(...(d ?? [0, 0, 0, 0]));
      this.sim.u.tPrev.value = this.a.texture; this.sim.render(this.r, this.b); [this.a, this.b] = [this.b, this.a];
    }
    this.r.setRenderTarget(prev);
  }
  get texture() { return this.a.texture; }
  dispose() { this.a.dispose(); this.b.dispose(); this.sim.mat.dispose(); }
}

/** Suite 04 — water keeps to its own rules. */
export default class TidalSuite extends SuiteZone {
  constructor(ctx) {
    super(ctx, 'tidal', { base: 0x1d3029, ceil: 0xcfe6e0, side: 0x9fd0c8, win: 0xc8dce4, k: 0.6, intensity: 0.65 });
    this.scene.background = new THREE.Color(0x07100d); this.scene.fog = new THREE.FogExp2(0x0b1713, 0.012);
    this.look = { exposure: 1.3, aoRadius: 1, ao: 1, bloom: 0.18, vignette: 0.55, sat: 0.92, grade: [0.96, 1.02, 1.02] };
    this.sound = { water: 0.85, hall: 0.4, drone: 0.25, root: 46.25 };
    this.info.hint = 'Tap or drag across the water · Scroll to descend through the surface · Draw the water down to see what it hides';
    this.level = -0.12; this.levelGoal = -0.12; this.fall = 1;
    const L = this.lib, b = this.b;
    this.ripples = new Ripples(ctx.renderer, quality.name === 'low' ? 160 : 256); this.disposables.push(this.ripples);
    this.caustic = { value: new THREE.Vector4(this.level, 0, 0.9, 0) };
    this.planar = new Planar(V(0, 1, 0), V(0, this.level, 0), { strength: 1, scale: quality.planar ? quality.planar * 0.8 : 0 }); this.planars.push(this.planar);
    const green = L('greenstone', { caustics: this.caustic, panel: [2.5, 2.5] }, 'g1');
    const greenW = L('greenstone', { panel: [2.5, 1.25], wash: { y: 0, reach: 3, intensity: 0.2, color: 0x8fd6c6 } }, 'g2');
    const basin = L('greenstone', { caustics: this.caustic, color: 0x2b4a40, roughness: 0.35, panel: [1.2, 1.2] }, 'basin');
    const bronze = L('bronze'), pale = L('travertine', { caustics: this.caustic, color: 0xbfb49c }, 'trav');
    const { w: HW, d: HD, h: HH } = HALL;
    // floor with a pool cut into it
    b.box(green, 0, -0.4, (P.z1 + HD / 2) / 2, HW, 0.4, HD / 2 - P.z1);
    b.box(green, 0, -0.4, (P.z0 - HD / 2) / 2, HW, 0.4, P.z0 + HD / 2);
    b.box(green, (P.x0 - HW / 2) / 2, -0.4, P.cz, P.x0 + HW / 2, 0.4, P.z1 - P.z0);
    b.box(green, (P.x1 + HW / 2) / 2, -0.4, P.cz, HW / 2 - P.x1, 0.4, P.z1 - P.z0);
    // basin and what lives in it
    b.box(basin, P.cx, P.bottom - 0.3, P.cz, P.x1 - P.x0 + 0.6, 0.3, P.z1 - P.z0 + 0.6);
    for (const [x, z, w, d] of [[P.cx, P.z0 - 0.15, P.x1 - P.x0 + 0.6, 0.3], [P.cx, P.z1 + 0.15, P.x1 - P.x0 + 0.6, 0.3], [P.x0 - 0.15, P.cz, 0.3, P.z1 - P.z0], [P.x1 + 0.15, P.cz, 0.3, P.z1 - P.z0]]) b.box(basin, x, P.bottom, z, w, -P.bottom, d);
    for (let x = P.x0 + 1.2; x < P.x1 - 0.5; x += 1.6) for (const z of [P.z0 + 0.7, P.z1 - 0.7]) { b.cyl(pale, x, P.bottom, z, 0.13, -P.bottom - 0.5, 0.13, 24); b.cyl(pale, x, -0.62, z, 0.26, 0.12, 0.18, 24); }
    b.stairs(pale, P.x0 + 0.9, P.bottom, P.cz, 1.6, 6, 0.27, 0.3, -Math.PI / 2);
    b.box(glow(0x9fe8d8, 2.2), P.x1 - 0.32, P.bottom + 0.3, P.cz, 0.04, 1.1, 1.6);
    b.add(bronze, new THREE.TorusKnotGeometry(0.32, 0.05, 140, 12, 2, 3), P.cx + 2.4, P.bottom + 0.75, P.cz);
    b.box(pale, P.cx + 2.4, P.bottom, P.cz, 0.7, 0.36, 0.7);
    // the hall
    b.box(greenW, 0, 0, -HD / 2, HW, HH, 0.4); b.box(greenW, 0, 0, HD / 2, HW, HH, 0.4);
    b.box(greenW, -HW / 2, 0, 0, 0.4, HH, HD); b.box(greenW, HW / 2, 0, -4.6, 0.4, HH, 5.8); b.box(greenW, HW / 2, 0, 4.6, 0.4, HH, 5.8);
    b.box(greenW, HW / 2, 0, 0, 0.4, 1, 3.4); b.box(greenW, HW / 2, 6.2, 0, 0.4, HH - 6.2, 3.4);
    b.box(L('greenstone', { color: 0x10201b }, 'ceil'), 0, HH, 0, HW, 0.4, HD);
    // ceiling pool: the same water, the other way up
    b.box(basin, P.cx, HH - 1.5, P.z0 - 0.15, P.x1 - P.x0 + 0.6, 1.5, 0.3); b.box(basin, P.cx, HH - 1.5, P.z1 + 0.15, P.x1 - P.x0 + 0.6, 1.5, 0.3);
    b.box(basin, P.x0 - 0.15, HH - 1.5, P.cz, 0.3, 1.5, P.z1 - P.z0); b.box(basin, P.x1 + 0.15, HH - 1.5, P.cz, 0.3, 1.5, P.z1 - P.z0);
    // living: a low bed of stone and linen on a plinth, a hammam bench
    b.box(pale, -6.8, 0, 3.6, 4.6, 0.25, 4.8); kit.bed(b, L, -6.8, 3.9, Math.PI / 2, { throwM: L('olive'), head: L('greenstone', {}, 'g3') });
    b.soft(L('linen'), 4.6, 0, 5.6, 5.2, 0.5, 1.0, 0.08); b.box(pale, 4.6, 0, 5.6, 5.4, 0.12, 1.1);
    b.finish(this.scene);
    const win = skyWindow(3.4, 5.2, { gain: 0.8, tint: [0.85, 1, 1] }); win.position.set(HW / 2 + 0.15, 3.6, 0); win.rotation.y = -Math.PI / 2; this.scene.add(win);

    // water surfaces
    const nt = noiseTexture();
    this.waterU = { tH: { value: this.ripples.texture }, tPlanar: this.planar.uniforms.tPlanar, uPM: this.planar.uniforms.uPlanarM, tNoise: { value: nt }, uTime: { value: 0 }, uPlanarOn: { value: quality.planar ? 1 : 0 }, uFlip: { value: 0 } };
    const waterMat = (flip) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.waterU, uFlip: { value: flip } },
      vertexShader: `uniform sampler2D tH; uniform float uFlip; varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; if(uFlip>.5) vUv.y=1.-vUv.y; vec3 p=position; p.z+=texture2D(tH,vUv).r*.06; vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform sampler2D tH,tPlanar,tNoise; uniform mat4 uPM; uniform float uTime,uPlanarOn,uFlip; varying vec2 vUv; varying vec3 vW;
        void main(){ vec2 e=vec2(1./256.,0.); float hx=texture2D(tH,vUv+e.xy).r-texture2D(tH,vUv-e.xy).r, hz=texture2D(tH,vUv+e.yx).r-texture2D(tH,vUv-e.yx).r;
          vec2 sw=(texture2D(tNoise,vW.xz*.18+uTime*.02).rg-.5)*.12+(texture2D(tNoise,vW.xz*.4-uTime*.03).ba-.5)*.06;
          vec3 n=normalize(vec3(-hx*5.-sw.x,1.,-hz*5.-sw.y)); if(uFlip>.5) n.y=-n.y;
          vec3 v=normalize(cameraPosition-vW); float f=.03+.97*pow(1.-abs(dot(v,n)),5.);
          vec4 pp=uPM*vec4(vW,1.); vec2 puv=pp.xy/pp.w+n.xz*.04; vec3 refl=uPlanarOn>.5&&uFlip<.5?texture2D(tPlanar,puv).rgb:vec3(.05,.12,.1)+vec3(.5,.7,.65)*smoothstep(.6,1.,n.x*.5+.5)*.2;
          vec3 deep=vec3(.02,.075,.065); float spec=pow(max(dot(reflect(-v,n),normalize(vec3(.3,1.,.2))),0.),180.)*1.5;
          vec3 c=mix(deep,refl,clamp(f*1.6+.25,0.,1.))+spec; float a=mix(.8,.97,f); gl_FragColor=vec4(c,a); }` });
    const pw = P.x1 - P.x0, pd = P.z1 - P.z0;
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd, 128, 80).rotateX(-Math.PI / 2), waterMat(0)); this.water.position.set(P.cx, this.level, P.cz);
    this.water.renderOrder = 3; this.scene.add(this.water); this.planar.hide.push(this.water);
    this.ceilWater = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd, 64, 40).rotateX(Math.PI / 2), waterMat(1)); this.ceilWater.position.set(P.cx, HH - 1.2, P.cz); this.ceilWater.renderOrder = 3; this.scene.add(this.ceilWater); this.planar.hide.push(this.ceilWater);
    // re-map plane coordinates so that the ripple texture lines up with world xz
    for (const m of [this.water, this.ceilWater]) { const g = m.geometry, uv = g.attributes.uv, pos = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + pw / 2) / pw, (pos.getZ(i) + pd / 2) / pd); }

    // the waterfall that goes up, and the sheet that goes through walls
    this.flowU = { uTime: { value: 0 }, uDir: { value: 1 }, uSpeed: { value: 1 } };
    const flowMat = (kind) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending, uniforms: this.flowU,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vW; uniform float uTime; void main(){ vUv=uv; vec3 p=position; ${kind === 'col' ? 'p.xz*=1.+sin(uv.y*24.-uTime*3.)*.04;' : 'p.y+=sin(uv.x*14.+uTime*2.)*.03;'} vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vW; uniform float uTime,uDir,uSpeed; float h(float x){return fract(sin(x*91.7)*437.);}
        void main(){ float c=floor(vUv.x*${kind === 'col' ? '64.' : '120.'}); float s=fract(vUv.y*(2.+h(c)*2.)-uTime*uDir*uSpeed*(.4+h(c+3.)*.3)); float st=smoothstep(0.,.3,s)*smoothstep(1.,.5,s);
          vec3 v=normalize(cameraPosition-vW); float f=pow(1.-abs(dot(v,vN)),2.); float edge=${kind === 'col' ? '1.' : 'smoothstep(0.,.08,vUv.y)*smoothstep(1.,.92,vUv.y)'};
          gl_FragColor=vec4(mix(vec3(.25,.5,.46),vec3(.85,1.,.97),st*.6+f*.5), (.22+st*.35+f*.4)*edge); }` });
    this.column = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, HH - 1.2 - this.level, 48, 1, true), flowMat('col'));
    this.column.position.set(P.cx - 0.5, (HH - 1.2 + this.level) / 2, P.cz); this.column.renderOrder = 4; this.scene.add(this.column);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2.2, HW + 6, 1, 120).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), flowMat("sheet"));
    sheet.position.set(0, 5.1, -5.6); sheet.renderOrder = 4; this.scene.add(sheet);

    // water that simply hangs in the air
    this.blobs = [];
    const blobMat = new THREE.ShaderMaterial({ transparent: true, uniforms: { uTime: this.flowU.uTime },
      vertexShader: `varying vec3 vN,vW; uniform float uTime; void main(){ vec3 p=position*(1.+sin(position.y*6.+uTime*1.6)*.04+sin(position.x*5.-uTime)*.03); vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 vN,vW; void main(){ vec3 v=normalize(cameraPosition-vW); float f=pow(1.-abs(dot(v,vN)),3.); float s=pow(max(dot(reflect(-v,vN),normalize(vec3(.4,1.,.3))),0.),90.);
        gl_FragColor=vec4(vec3(.1,.25,.22)+vec3(.7,.95,.9)*f+s*1.4, .18+f*.65); }` });
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.14 + (i % 4) * 0.12, 32, 20), blobMat); m.renderOrder = 4; this.scene.add(m); this.blobs.push({ m, a: i * 0.7, r: 1.6 + (i % 3) * 1.3, y: 2.2 + (i % 5) * 1.1, s: 0.08 + (i % 3) * 0.04 }); }

    // floating lanterns on the pool
    this.bowls = [];
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group(), bw = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.18, 0.01], [0.24, 0.08], [0.22, 0.1]].map((p) => new THREE.Vector2(...p)), 32), L('bronze'));
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), glow(0xffc27a, 5)); fl.position.y = 0.12; g.add(bw, fl); bw.castShadow = true;
      g.userData = { p: new THREE.Vector2(P.cx + (Math.random() - 0.5) * 7, P.cz + (Math.random() - 0.5) * 4), v: new THREE.Vector2(), ph: Math.random() * 6 };
      this.scene.add(g); this.bowls.push(g);
    }

    // light
    this.scene.add(new THREE.HemisphereLight(0x6fa79a, 0x0b1411, 0.6));
    const sky = new THREE.SpotLight(0xd8f2ee, 120, 30, 0.55, 0.7, 1.2); sky.position.set(HW / 2 + 3, 7, 0); sky.target.position.set(P.cx, 0, P.cz); this.scene.add(sky, sky.target); this.shadowed(sky, 2048, 0, 1, 40);
    this.under = [[-2.6, -0.8], [4.6, -0.8]].map(([x, z]) => { const l = new THREE.PointLight(0x7fe0d0, 6, 9, 1.6); l.position.set(x, P.bottom + 0.6, z); this.scene.add(l); return l; });
    const warm = new THREE.PointLight(0xffc08a, 14, 14, 1.6); warm.position.set(-6.5, 2.4, 3.6); this.scene.add(warm);
    this.makeEntry(-4.8, 0, HD / 2 - 0.22, Math.PI, L('greenstone', {}, 'g3'));

    this.ang = 0.5; this.hgt = 2.6; this.hGoal = 2.6; this.lookT = new Look();
    this.spot('Descend into the pool', V(P.cx + 3, 0.6, P.cz + 1.5), () => this.setDepth(-0.9), { when: () => this.hGoal > 0.5, range: 26 });
    this.spot('Surface', V(P.cx, this.level + 1.2, P.cz), () => this.setDepth(2.6), { when: () => this.hgt < 0, range: 26 });
  }
  buildControls(el, h) {
    this.depth = controls.range('Height above the water', { min: -1.3, max: 6.5, step: 0.05, value: this.hGoal, ticks: ['Beneath', 'Surface', 'Above'], format: (v) => (v < this.level ? 'Under water' : `${v.toFixed(1)} m`), onInput: (v) => (this.hGoal = v) });
    const [, row] = controls.buttons('Water', [['down', 'Draw the water down'], ['fall', 'Reverse the fall']], (id) => {
      if (id === 'down') { this.levelGoal = this.levelGoal > -0.5 ? -1.42 : -0.12; this.ctx.audio?.cue('ripple'); }
      else { this.fall *= -1; }
      this.syncControls();
    }, null);
    this.waterRow = row; el.append(this.depth, row);
  }
  syncControls() { if (!this.waterRow) return; const [a, c] = this.waterRow.children; a.setAttribute('aria-pressed', this.levelGoal < -0.5); a.textContent = this.levelGoal < -0.5 ? 'Let the water return' : 'Draw the water down'; c.setAttribute('aria-pressed', this.fall < 0); }
  setDepth(v) { this.hGoal = v; this.depth?.set(v); }
  onEnter() { this.ang = 0.55; this.hgt = 2.2; this.setDepth(2.6); this.ctx.ui.refresh(this); }
  waterHit(ray) {
    const t = (this.level - ray.ray.origin.y) / ray.ray.direction.y; if (!(t > 0)) return null;
    const p = ray.ray.at(t, V()); if (p.x < P.x0 || p.x > P.x1 || p.z < P.z0 || p.z > P.z1) return null; return p;
  }
  splash(p, s = 0.7) {
    this.ripples.drop((p.x - P.x0) / (P.x1 - P.x0), 1 - (p.z - P.z0) / (P.z1 - P.z0), 0.035, s);
    for (const bw of this.bowls) { const d = bw.userData.p.clone().sub(V(p.x, p.z, 0)); const dd = new THREE.Vector2(bw.userData.p.x - p.x, bw.userData.p.y - p.z); const l = dd.length(); if (l < 2.5) bw.userData.v.addScaledVector(dd.normalize(), (2.5 - l) * 0.35 * s); void d; }
  }
  onTap(ray) { const p = this.waterHit(ray); if (p) { this.splash(p, 1); this.ctx.audio?.cue('ripple'); } }
  onDown(ray) { const p = this.waterHit(ray); if (!p) return false; this.splash(p); this.lastDrop = p; return true; }
  onDrag(ray) { const p = this.waterHit(ray); if (p && (!this.lastDrop || p.distanceTo(this.lastDrop) > 0.25)) { this.splash(p, 0.45); this.lastDrop = p; } }
  onUp() { this.lastDrop = null; }
  onHover(ray) { this.ctx.canvas.style.cursor = this.waterHit(ray) ? 'crosshair' : ''; }
  camera(rig, input, dt) {
    if (Math.abs(input.wheel) > 0.001 || input.keys.y) { this.hGoal = clamp(this.hGoal - input.wheel * 9 + input.keys.y * dt * 2, -1.3, 6.5); this.depth?.set(this.hGoal); }
    if (this.hGoal < this.level + 0.15 && this.hGoal > this.level - 0.25) this.hGoal = this.level - 0.3; // never sit exactly on the waterline
    this.hgt = THREE.MathUtils.damp(this.hgt, this.hGoal, 1.4, dt);
    this.ang -= input.dx * 0.0032 + input.keys.turn * dt * 0.6 - dt * 0.012;
    this.lookT.pitch = clamp(this.lookT.pitch + input.dy * 0.003, -0.6, 0.7);
    const sub = ease.soft(clamp((1.2 - this.hgt) / 1.6, 0, 1)), r = THREE.MathUtils.lerp(8.5, 2.2, sub);
    const p = V(P.cx + Math.sin(this.ang) * r * 1.25, this.hgt, P.cz + Math.cos(this.ang) * r);
    const t = V(P.cx, THREE.MathUtils.lerp(1.6, Math.max(P.bottom + 0.6, this.hgt - 0.2), sub), P.cz);
    rig.goal.pos.copy(p); rig.goal.quat.copy(lookQ(p, t)).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), this.lookT.pitch));
    rig.goal.stiff = 2.2; rig.goal.turn = 3;
  }
  update(dt, t, active) {
    this.level = THREE.MathUtils.damp(this.level, this.levelGoal, 0.6, dt);
    this.water.position.y = this.level; this.planar.p.y = this.level; this.caustic.value.set(this.level, t, 0.9, 0);
    this.column.scale.y = (HALL.h - 1.2 - this.level) / (HALL.h - 1.2 + 0.12); this.column.position.y = (HALL.h - 1.2 + this.level) / 2;
    this.flowU.uTime.value = t; this.waterU.uTime.value = t;
    this.flowU.uDir.value = THREE.MathUtils.damp(this.flowU.uDir.value, this.fall, 1.5, dt);
    if (active || this.ctx.world.live?.some(([p]) => p.to.zone === 'tidal')) {
      if (Math.random() < dt * 1.6) this.ripples.drop((P.cx - 0.5 - P.x0) / (P.x1 - P.x0) + (Math.random() - 0.5) * 0.05, 1 - (P.cz - P.z0) / (P.z1 - P.z0) + (Math.random() - 0.5) * 0.08, 0.02, 0.35);
      this.ripples.step(2);
    }
    for (const bl of this.blobs) { bl.a += dt * bl.s; bl.m.position.set(P.cx + Math.cos(bl.a) * bl.r * 1.6, bl.y + Math.sin(t * 0.4 + bl.a * 3) * 0.25, P.cz + Math.sin(bl.a) * bl.r); }
    for (const bw of this.bowls) {
      const u = bw.userData; u.v.multiplyScalar(Math.exp(-0.5 * dt)); u.v.x += Math.sin(t * 0.1 + u.ph) * dt * 0.02; u.p.addScaledVector(u.v, dt);
      if (u.p.x < P.x0 + 0.4 || u.p.x > P.x1 - 0.4) { u.v.x *= -0.6; u.p.x = clamp(u.p.x, P.x0 + 0.4, P.x1 - 0.4); }
      if (u.p.y < P.z0 + 0.4 || u.p.y > P.z1 - 0.4) { u.v.y *= -0.6; u.p.y = clamp(u.p.y, P.z0 + 0.4, P.z1 - 0.4); }
      const dc = Math.hypot(u.p.x - (P.cx - 0.5), u.p.y - P.cz); if (dc < 0.8) u.p.add(new THREE.Vector2(u.p.x - (P.cx - 0.5), u.p.y - P.cz).normalize().multiplyScalar(0.8 - dc));
      bw.position.set(u.p.x, this.level + 0.01 + Math.sin(t * 1.3 + u.ph) * 0.015, u.p.y); bw.rotation.set(Math.sin(t + u.ph) * 0.05, u.ph, Math.cos(t * 0.8 + u.ph) * 0.05);
    }
    const c = this.ctx.rig.pos, inPool = c.x > P.x0 - 0.2 && c.x < P.x1 + 0.2 && c.z > P.z0 - 0.2 && c.z < P.z1 + 0.2;
    this.look.water = active && inPool ? this.level : null;
    if (active) this.ctx.audio?.set({ water: 0.7 + (c.y < this.level ? 0.4 : 0), hall: c.y < this.level ? 0.05 : 0.4 }, 0.4);
  }
  asView(on) { this.waterU.uPlanarOn.value = on || !quality.planar ? 0 : 1; }
}
