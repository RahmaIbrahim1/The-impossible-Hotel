import * as THREE from 'three';
import { quality } from './performance.js';
import { ATMO, SKY_GLSL } from '../environment/atmosphere.js';
import { CLOUD_FRAG } from '../environment/clouds.js';
import { cloudTexture } from './noise.js';

const VERT = `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`;

const AO_FRAG = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D tDepth; uniform mat4 uProjInv, uProj; uniform vec2 uTexel; uniform float uRadius;
vec3 vp(vec2 uv){ float z=texture(tDepth,uv).r; vec4 p=uProjInv*vec4(vec3(uv,z)*2.-1.,1.); return p.xyz/p.w; }
void main(){
  if(texture(tDepth,vUv).r>=1.0){ o=vec4(1.); return; }
  vec3 P=vp(vUv); vec2 e=uTexel;
  vec3 dx1=vp(vUv+vec2(e.x,0.))-P, dx2=P-vp(vUv-vec2(e.x,0.)), dy1=vp(vUv+vec2(0.,e.y))-P, dy2=P-vp(vUv-vec2(0.,e.y));
  vec3 N=normalize(cross(abs(dx1.z)<abs(dx2.z)?dx1:dx2, abs(dy1.z)<abs(dy2.z)?dy1:dy2));
  float ign=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283; float occ=0.;
  float R=uRadius*(1.0+smoothstep(20.,200.,-P.z)*3.); float sr=min(R*uProj[1][1]*.5/max(-P.z,.1),.22);
  for(int i=0;i<14;i++){ float f=(float(i)+.5)/14.; float a=ign+float(i)*2.399; vec2 off=vec2(cos(a),sin(a))*f*sr; off.x*=uProj[0][0]/uProj[1][1];
    vec3 v=vp(vUv+off)-P; float d2=dot(v,v); float fa=max(1.-d2/(R*R),0.); occ+=fa*fa*max(dot(v,N)-.012*-P.z*.2-.01,0.)/(sqrt(d2)+.002); }
  float ao=clamp(1.-occ/14.*2.6,0.,1.); o=vec4(ao,ao,ao,1.);
}`;

const COMP_FRAG = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D tColor,tDepth,tAO,tClouds,tBloom; uniform mat4 uInvVP; uniform vec3 uCam;
uniform vec2 uRes, uLow, uAoRes; uniform float uExposure,uAO,uCloudOn,uBloom,uFog,uTime,uVig,uWater,uWaterOn,uWarp,uSat; uniform vec3 uGrade;
${SKY_GLSL}
vec3 aces(vec3 v){ 
  const mat3 a=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
  const mat3 b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  v=a*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(b*v,0.,1.); }
void main(){
  vec2 uv=vUv; vec2 ndc=uv*2.-1.;
  float under=0.;
  if(uWaterOn>.5){ vec4 f0=uInvVP*vec4(ndc,1.,1.); vec3 d0=normalize(f0.xyz/f0.w-uCam);
    float wl=uWater+sin(ndc.x*5.+uTime*1.7)*.008+sin(ndc.x*11.-uTime*2.3)*.004; float y=uCam.y+d0.y*.22;
    under=smoothstep(.006,-.006,y-wl); float edge=exp(-abs(y-wl)*90.);
    uv+=under*vec2(sin(uv.y*22.+uTime*1.6),cos(uv.x*18.+uTime*1.3))*.0022+edge*vec2(0.,.018); }
  if(abs(uWarp)>.0005){ vec2 c=uv-.5; float r=length(c); uv=.5+c*(1.-uWarp*(.25-r*r)*1.2); }
  float z=texture(tDepth,uv).r; vec3 col=texture(tColor,uv).rgb;
  vec4 h=uInvVP*vec4(uv*2.-1.,z*2.-1.,1.); vec3 wp=h.xyz/h.w; vec3 rd=normalize(wp-uCam); float dist=length(wp-uCam);
  if(uAO>.0 && z<1.){ float a=0.; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) a+=texture(tAO,uv+(vec2(i,j)*1.3)/uAoRes).r; a/=9.; a=mix(1.,a,uAO); col*=mix(vec3(a),vec3(1.),.0)+(1.-a)*a*vec3(.16,.08,.03); }
  if(uFog>0.&&z<1.){ float k=1.-exp(-dist*uFog*(.35+.65*exp(-max(wp.y,0.)*.006))); col=mix(col,skyColor(normalize(vec3(rd.x,max(rd.y,.01),rd.z))),k); }
  if(uCloudOn>0.){
    vec2 q=uv*uLow-.5; vec2 b=floor(q), fr=q-b; vec4 acc=vec4(0.); float ws=0.; float lz=min(dist,2600.);
    for(int i=0;i<4;i++){ vec2 k=vec2(i&1,i>>1); vec2 tuv=(b+k+.5)/uLow; float dz=texture(tDepth,tuv).r; vec4 hh=uInvVP*vec4(tuv*2.-1.,dz*2.-1.,1.); float dd=min(length(hh.xyz/hh.w-uCam),2600.);
      vec2 w2=mix(1.-fr,fr,k); float w=w2.x*w2.y/(1e-3+abs(dd-lz)/lz)+1e-6; acc+=texture(tClouds,tuv)*w; ws+=w; }
    acc/=ws; acc=mix(vec4(0,0,0,1),acc,uCloudOn); col=col*acc.a+acc.rgb; }
  if(under>0.){ float dd=min(dist,40.); vec3 ab=exp(-dd*vec3(.2,.075,.07)); vec3 wc=vec3(.035,.14,.13); col=mix(col,col*ab+wc*(1.-ab),under); }
  col+=texture(tBloom,uv).rgb*uBloom;
  col*=uExposure*uGrade; col=aces(col);
  float l=dot(col,vec3(.2126,.7152,.0722)); col=mix(vec3(l),col,uSat);
  col=pow(col,vec3(1./2.2));
  col=mix(col,col*col*(3.-2.*col),.12);
  vec2 c=vUv-.5; col*=1.-dot(c,c)*uVig;
  float g=fract(sin(dot(gl_FragCoord.xy+mod(uTime*60.,97.),vec2(12.9898,78.233)))*43758.5453); col+=(g-.5)*.016;
  o=vec4(col,1.);
}`;

const DOWN_FRAG = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tIn; uniform vec2 uTexel; uniform float uFirst;
void main(){ vec3 c=vec3(0.); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ vec3 s=min(texture(tIn,vUv+vec2(i,j)*uTexel*1.2).rgb,vec3(24.)); c+=s*float((2-abs(i))*(2-abs(j))); } c/=16.;
 if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.9,2.6,l); } o=vec4(c,1.); }`;

const fsTri = new THREE.BufferGeometry();
fsTri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
fsTri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export class FullScreen {
  constructor(frag, uniforms) {
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.u = uniforms; this.scene = new THREE.Scene();
    const m = new THREE.Mesh(fsTri, this.mat); m.frustumCulled = false; this.scene.add(m);
  }
  render(r, target) { r.setRenderTarget(target); r.render(this.scene, fsCam); }
}

export class Pipeline {
  constructor(canvas) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    r.setPixelRatio(1);
    const ht = { type: THREE.HalfFloatType };
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...ht, samples: quality.msaa });
    this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.aoRT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.cloudRT = new THREE.WebGLRenderTarget(4, 4, { ...ht, depthBuffer: false });
    this.bloomRT = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, { ...ht, depthBuffer: false }));
    const V = (v) => ({ value: v });
    this.uInvVP = V(new THREE.Matrix4()); this.uCam = V(new THREE.Vector3());
    const sky = ATMO;
    this.ao = new FullScreen(AO_FRAG, { tDepth: V(this.main.depthTexture), uProjInv: V(new THREE.Matrix4()), uProj: V(new THREE.Matrix4()), uTexel: V(new THREE.Vector2()), uRadius: V(1) });
    this.clouds = new FullScreen(CLOUD_FRAG, { ...sky, tDepth: V(this.main.depthTexture), tCloud: V(cloudTexture()), uInvVP: this.uInvVP, uCam: this.uCam, uFrame: V(0), uWind: V(1), uCloud: V(new THREE.Vector4(-14, 1, 0.5, 170)), uBoxA: V(new THREE.Vector3()), uBoxB: V(new THREE.Vector3()), uSteps: V(quality.cloudSteps), uNear: V(6) });
    this.down = new FullScreen(DOWN_FRAG, { tIn: V(null), uTexel: V(new THREE.Vector2()), uFirst: V(0) });
    this.comp = new FullScreen(COMP_FRAG, { ...sky, tColor: V(this.main.texture), tDepth: V(this.main.depthTexture), tAO: V(this.aoRT.texture), tClouds: V(this.cloudRT.texture), tBloom: V(this.bloomRT[1].texture), uInvVP: this.uInvVP, uCam: this.uCam, uRes: V(new THREE.Vector2()), uLow: V(new THREE.Vector2()), uAoRes: V(new THREE.Vector2()), uExposure: V(1), uAO: V(1), uCloudOn: V(0), uBloom: V(0.1), uFog: V(0), uVig: V(0.5), uWater: V(0), uWaterOn: V(0), uWarp: V(0), uSat: V(0.92), uGrade: V(new THREE.Vector3(1, 1, 1)) });
    /** Effects that survive across zones; `settle` fades screen-space passes in after a threshold crossing. */
    this.fx = { settle: 1, warp: 0 };
    this.frame = 0;
  }
  resize(w, h) {
    const k = Math.min(devicePixelRatio, quality.dpr) * quality.scale;
    const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
    this.w = W; this.h = H;
    this.r.setSize(W, H, false);
    this.main.setSize(W, H);
    this.aoRT.setSize(W >> 1, H >> 1);
    const cw = Math.max(2, Math.round(W * quality.cloudScale)), ch = Math.max(2, Math.round(H * quality.cloudScale));
    this.cloudRT.setSize(cw, ch);
    [2, 4, 8, 16].forEach((d, i) => this.bloomRT[i].setSize(Math.max(1, W / (d * 2) | 0), Math.max(1, H / (d * 2) | 0)));
    this.comp.u.uRes.value.set(W, H); this.comp.u.uLow.value.set(cw, ch); this.comp.u.uAoRes.value.set(W >> 1, H >> 1);
    this.ao.u.uTexel.value.set(1 / W, 1 / H);
  }
  render(zone, cam, t) {
    const r = this.r, s = zone.look, fx = this.fx;
    r.info.reset(); this.frame++;
    r.setRenderTarget(this.main); r.clear(); r.render(zone.scene, cam);
    this.uCam.value.copy(cam.position);
    this.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
    if (quality.ao) {
      this.ao.u.uProj.value.copy(cam.projectionMatrix); this.ao.u.uProjInv.value.copy(cam.projectionMatrixInverse); this.ao.u.uRadius.value = s.aoRadius ?? 1.2;
      this.ao.render(r, this.aoRT);
    }
    const cl = s.clouds, u = this.comp.u;
    if (cl) {
      const c = this.clouds.u; c.uFrame.value = this.frame; c.uWind.value = cl.wind ?? 1; c.uNear.value = cl.near ?? 6;
      c.uCloud.value.set(cl.y, cl.density ?? 1, cl.veil ?? 0.5, cl.ceil ?? 170);
      c.uBoxA.value.copy(cl.boxA); c.uBoxB.value.copy(cl.boxB); c.uSteps.value = quality.cloudSteps;
      this.clouds.render(r, this.cloudRT);
    }
    let src = this.main;
    for (let i = 0; i < 4; i++) {
      const d = this.down.u; d.tIn.value = src.texture; d.uTexel.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i === 0 ? 1 : 0;
      this.down.render(r, this.bloomRT[i]); src = this.bloomRT[i];
    }
    u.tBloom.value = this.bloomRT[2].texture;
    u.uTime.value = t; u.uExposure.value = s.exposure ?? 1; u.uAO.value = quality.ao ? (s.ao ?? 1) * fx.settle : 0;
    u.uCloudOn.value = cl ? fx.settle : 0; u.uBloom.value = s.bloom ?? 0.12; u.uFog.value = (s.fog ?? 0) * fx.settle; u.uVig.value = s.vignette ?? 0.45;
    u.uWaterOn.value = s.water != null ? 1 : 0; u.uWater.value = s.water ?? 0; u.uWarp.value = fx.warp; u.uSat.value = s.sat ?? 0.92;
    u.uGrade.value.set(...(s.grade ?? [1, 1, 1]));
    this.comp.render(r, null);
  }
}

/** Planar reflection captured to a texture; feed `.uniforms` to stone({planar}). */
export class Planar {
  constructor(normal, point, { strength = 0.9, distort = 0.04, blur = 0.012, f0 = 0.06, scale = quality.planar } = {}) {
    this.n = normal.clone().normalize(); this.p = point.clone(); this.scale = scale;
    this.rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType });
    this.cam = new THREE.PerspectiveCamera();
    this.M = new THREE.Matrix4();
    this.hide = [];
    this.uniforms = { tPlanar: { value: this.rt.texture }, uPlanarM: { value: this.M }, uPlanar: { value: new THREE.Vector4(scale ? strength : 0, distort, blur, f0) } };
  }
  render(r, scene, cam, w, h) {
    if (!this.scale) return;
    const W = Math.round(w * this.scale), H = Math.round(h * this.scale);
    if (this.rt.width !== W || this.rt.height !== H) this.rt.setSize(W, H);
    const d = -this.n.dot(this.p), n = this.n, c = this.cam;
    if (n.dot(cam.position) + d < 0) return;
    const R = new THREE.Matrix4().set(
      1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, -2 * n.x * d,
      -2 * n.x * n.y, 1 - 2 * n.y * n.y, -2 * n.y * n.z, -2 * n.y * d,
      -2 * n.x * n.z, -2 * n.y * n.z, 1 - 2 * n.z * n.z, -2 * n.z * d, 0, 0, 0, 1);
    const rot = (v) => v.applyMatrix4(R);
    const pos = rot(cam.position.clone());
    const tgt = rot(cam.getWorldDirection(new THREE.Vector3()).add(cam.position));
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion).reflect(n);
    c.position.copy(pos); c.up.copy(up); c.lookAt(tgt); c.updateMatrixWorld();
    c.projectionMatrix.copy(cam.projectionMatrix);
    obliqueClip(c, n, this.p);
    this.M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const vis = this.hide.map((o) => o.visible); this.hide.forEach((o) => (o.visible = false));
    const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    const tex = this.uniforms.tPlanar.value; this.uniforms.tPlanar.value = null;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, c);
    this.uniforms.tPlanar.value = tex;
    r.shadowMap.autoUpdate = au; this.hide.forEach((o, i) => (o.visible = vis[i]));
  }
  dispose() { this.rt.dispose(); }
}

const _pl = new THREE.Plane(), _c4 = new THREE.Vector4(), _q4 = new THREE.Vector4();
/** Lengyel oblique near plane: nothing between the virtual camera and the plane is drawn. */
export function obliqueClip(cam, n, p) {
  _pl.setFromNormalAndCoplanarPoint(n, p).applyMatrix4(cam.matrixWorldInverse);
  _c4.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
  const e = cam.projectionMatrix.elements;
  _q4.set((Math.sign(_c4.x) + e[8]) / e[0], (Math.sign(_c4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  _c4.multiplyScalar(2 / _c4.dot(_q4));
  e[2] = _c4.x; e[6] = _c4.y; e[10] = _c4.z + 1 - 0.0005; e[14] = _c4.w;
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}
