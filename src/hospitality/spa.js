import * as THREE from 'three';
import { Zone } from '../core/zone.js';
import { interiorEnv } from '../core/builder.js';
import { glow } from '../core/materials.js';
import { Portal, doorShape, frameGeometry } from '../architecture/portals.js';
import { lookQ } from '../camera/rig.js';
import { noiseTexture } from '../core/noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
const R = 13, H = 26;

/** The Still — seven thermal pools hung in a travertine drum. */
export default class Spa extends Zone {
  constructor(ctx) {
    super(ctx); this.id = 'spa';
    this.env = interiorEnv(ctx.renderer, { base: 0xa89272, ceil: 0xffffff, win: 0xe0ecf2, k: 0.95 }); this.disposables.push(this.env);
    this.scene.environment = this.env; this.scene.environmentIntensity = 0.75; this.scene.background = new THREE.Color(0xd8cdbb);
    this.scene.fog = new THREE.FogExp2(0xd6cbb8, 0.012);
    this.look = { exposure: 1.1, aoRadius: 1.4, ao: 1, bloom: 0.16, vignette: 0.4, sat: 0.9, grade: [1.02, 1, 0.97] };
    this.tone = 'dark';
    this.sound = { water: 0.5, hall: 0.6, drone: 0.2, root: 61.7 };
    this.info = { kicker: 'Wellness', chapter: 'The Still', title: 'The Still', line: 'Seven pools, each a little above the last. The water does not seem to mind.', hint: 'Scroll to rise between the pools · Drag to look' };
    const L = this.lib, b = this.b;
    const trav = L('limestone', { panel: [2.4, 0.8], color: 0xdcccb2, wash: { y: H, reach: 10, intensity: 0.35, color: 0xfff0d8, down: true } }), lime = L('palestone'), bronze = L('bronze');
    // the drum
    const wall = new THREE.CylinderGeometry(R, R, H, 96, 1, true); wall.scale(-1, 1, 1);
    b.add(trav, wall, 0, H / 2, 0);
    b.add(trav, new THREE.RingGeometry(3.4, R, 96).rotateX(Math.PI / 2), 0, H, 0);
    b.add(L('travertine', { panel: [2, 2] }, 'fl'), new THREE.CircleGeometry(R, 96).rotateX(-Math.PI / 2), 0, 0, 0);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; b.box(lime, Math.cos(a) * (R - 0.4), 0, Math.sin(a) * (R - 0.4), 0.8, H, 0.8, -a); }
    // seven pools on a slow spiral
    this.pools = [];
    for (let i = 0; i < 7; i++) {
      const a = i * 1.9, r = i === 0 ? 0 : 5.4, y = i === 0 ? 0 : 1.6 + i * 2.7, pr = i === 0 ? 4.2 : 2.1 + (i % 3) * 0.4;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      b.lathe(lime, x, y - 0.9, z, [[0, 0], [pr * 0.5, 0], [pr + 0.35, 0.7], [pr + 0.35, 1.0], [pr, 1.0], [pr, 0.3], [0, 0.3]], 64);
      if (i) b.cyl(bronze, x, y - 1.6, z, 0.06, 0.7, 0.02, 8);
      this.pools.push({ x, y, z, r: pr });
    }
    b.finish(this.scene);
    // water: one shader for all seven
    this.wU = { uTime: { value: 0 }, tNoise: { value: noiseTexture() } };
    const wm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.wU,
      vertexShader: 'varying vec3 vW; varying vec2 vL; void main(){ vL=position.xz; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'varying vec3 vW; varying vec2 vL; uniform float uTime; uniform sampler2D tNoise; void main(){ vec2 n=texture2D(tNoise,vW.xz*.12+uTime*.01).rg-.5+texture2D(tNoise,vW.xz*.31-uTime*.016).ba-.5; float r=length(vL); float ring=sin(r*9.-uTime*1.4)*.5+.5; vec3 v=normalize(cameraPosition-vW); float f=pow(1.-abs(v.y),4.); vec3 c=mix(vec3(.42,.62,.6),vec3(.93,.95,.92),f*.8+n.x*.2)+ring*.03; gl_FragColor=vec4(c,.62+f*.3); }' });
    for (const p of this.pools) { const m = new THREE.Mesh(new THREE.CircleGeometry(p.r, 64).rotateX(-Math.PI / 2), wm); m.position.set(p.x, p.y - 0.05, p.z); m.renderOrder = 3; this.scene.add(m); }
    // steam
    const N = 260, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { const p = this.pools[i % 7]; const a = Math.random() * 6.28, r = Math.random() * p.r; pos.set([p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r], i * 3); seed[i] = Math.random(); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.steam = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.wU,
      vertexShader: 'attribute float seed; uniform float uTime; varying float vA; void main(){ float t=fract(uTime*.05+seed); vec3 p=position+vec3(sin(seed*40.+uTime*.3)*.6*t,t*3.2,cos(seed*31.+uTime*.2)*.6*t); vA=sin(t*3.14159)*.35; vec4 mv=modelViewMatrix*vec4(p,1.); gl_PointSize=(90.+seed*120.)/-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.),vA*smoothstep(.5,0.,d)*.5); }' }));
    this.scene.add(this.steam);
    // light from the oculus
    const sun = new THREE.SpotLight(0xfff2de, 900, 70, 0.32, 0.6, 1.2); sun.position.set(4, H + 18, -2); sun.target.position.set(-1, 0, 1); this.scene.add(sun, sun.target); this.shadowed(sun, 2048, 0, 5, 80);
    const sky = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64).rotateX(Math.PI / 2), glow(0xe8f0f6, 2.4)); sky.position.y = H + 0.02; this.scene.add(sky);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 4.2, H, 48, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: this.wU,
      vertexShader: 'varying vec3 vP; varying vec3 vN; void main(){ vP=position; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 vP; varying vec3 vN; uniform float uTime; void main(){ float f=abs(vN.z); gl_FragColor=vec4(vec3(1.,.96,.88)*.06*f*smoothstep(-13.,8.,vP.y),1.); }' }));
    beam.position.set(0.6, H / 2, -0.4); beam.rotation.z = 0.06; this.scene.add(beam);
    this.scene.add(new THREE.HemisphereLight(0xfff6ea, 0x8a7a64, 0.5));
    const p = this.addPortal(new Portal({ id: 'door', shape: doorShape.arch(2.4, 4.2), w: 2.4, h: 4.2, to: { zone: 'elevator' }, veil: 0xa89272 }));
    p.place(0, 0, R - 0.45, Math.PI); this.entry = p; p.anchor.add(new THREE.Mesh(frameGeometry(doorShape.arch(2.4, 4.2), 0.3, 0.6), bronze));
    this.h = 1.7; this.hGoal = 1.7; this.ang = 0; this.pitch = 0;
    this.spot('Treatments', V(0, 3, 0), () => this.ctx.ui.open('hotel', { tab: 'spa' }), { range: 40 });
  }
  arrival() { return this.entry.anchor; }
  actions() { return [{ label: 'Book a treatment', fn: () => this.ctx.ui.open('hotel', { tab: 'spa' }) }, { label: 'Back to the lobby', fn: () => this.ctx.world.travel('hotel') }]; }
  approach(id) { return id === 'hotel' || id === 'elevator' ? this.ctx.world.approachPortal(this.entry) : null; }
  onEnter() { this.hGoal = 1.7; this.ang = 0; this.ctx.ui.refresh(this); }
  camera(rig, input, dt) {
    if (Math.abs(input.wheel) > 0.001 || input.keys.y) this.hGoal = clamp(this.hGoal - input.wheel * 30 + input.keys.y * dt * 3, 1.7, 22);
    this.h = THREE.MathUtils.damp(this.h, this.hGoal, 1.3, dt);
    this.ang -= input.dx * 0.0028 + input.keys.turn * dt * 0.5; this.pitch = clamp(this.pitch + input.dy * 0.002, -0.6, 0.8);
    const a = this.ang + this.h * 0.12, r = 9.6, p = V(Math.sin(a) * r, this.h, Math.cos(a) * r);
    const t = V(0, this.h + 1.4 + this.pitch * 6, 0);
    rig.goal.pos.copy(p); rig.goal.quat.copy(lookQ(p, t)); rig.goal.stiff = 2; rig.goal.turn = 3;
  }
  update(dt, t) { this.wU.uTime.value = t; }
}
