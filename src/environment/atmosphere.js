import * as THREE from 'three';
import { cloudTexture } from '../core/noise.js';

/** Shared atmosphere: one set of uniforms drives the sky dome, aerial perspective and volumetric clouds. */
export const ATMO = {
  uSun: { value: new THREE.Vector3(-0.6, 0.42, 0.68).normalize() },
  uSunCol: { value: new THREE.Color(1.0, 0.83, 0.62) },
  uZenith: { value: new THREE.Color(0.23, 0.36, 0.52) },
  uHorizon: { value: new THREE.Color(0.86, 0.79, 0.70) },
  uBelow: { value: new THREE.Color(0.70, 0.68, 0.66) },
  uTime: { value: 0 },
  tCloud: { value: null },
};

export const SKY_GLSL = /* glsl */ `
uniform vec3 uSun,uSunCol,uZenith,uHorizon,uBelow;
vec3 skyColor(vec3 d){
  float h = d.y; float sd = max(dot(d,uSun),0.0);
  vec3 c = mix(uHorizon, uZenith, 1.0-exp(-max(h,0.0)*3.2));
  c = mix(c, uBelow, smoothstep(0.0,-0.25,h));
  c += uSunCol*(pow(sd,6.0)*.22 + pow(sd,48.0)*.35 + pow(sd,1800.0)*9.0*step(-.02,h));
  return c;
}`;

/** Day drift: the sun travels a slow arc between low gold and high ivory. */
const A = { z: new THREE.Color(0.23, 0.33, 0.47), h: new THREE.Color(0.95, 0.75, 0.56), s: new THREE.Color(1.0, 0.72, 0.46), b: new THREE.Color(0.72, 0.64, 0.6) };
const B = { z: new THREE.Color(0.24, 0.40, 0.58), h: new THREE.Color(0.84, 0.82, 0.78), s: new THREE.Color(1.0, 0.89, 0.74), b: new THREE.Color(0.70, 0.71, 0.72) };
export function updateAtmosphere(t) {
  ATMO.uTime.value = t;
  const k = 0.5 - 0.5 * Math.cos(t * 0.0105 + 0.9);
  const el = 0.26 + k * 0.34, az = 2.36 + Math.sin(t * 0.006) * 0.16;
  ATMO.uSun.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
  ATMO.uZenith.value.lerpColors(A.z, B.z, k);
  ATMO.uHorizon.value.lerpColors(A.h, B.h, k);
  ATMO.uSunCol.value.lerpColors(A.s, B.s, k);
  ATMO.uBelow.value.lerpColors(A.b, B.b, k);
}

/** Sky dome with a cheap cloud-sea painted below the horizon; volumetrics are layered over it for hero views. */
export function makeSky() {
  ATMO.tCloud.value ??= cloudTexture();
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true,
    uniforms: { ...ATMO },
    vertexShader: `varying vec3 vD; void main(){ vD = (modelMatrix*vec4(position,0.0)).xyz; vec4 p = projectionMatrix*vec4((viewMatrix*vec4(vD,0.0)).xyz,1.0); gl_Position = p.xyww; gl_Position.z = p.w*0.999999; }`,
    fragmentShader: `varying vec3 vD; uniform float uTime; uniform mediump sampler3D tCloud; ${SKY_GLSL}
    void main(){ vec3 d = normalize(vD); vec3 c = skyColor(d);
      float n = 0.0;
      if(d.y<-0.015){ vec2 q = d.xz/(-d.y); vec3 p = vec3(q*.11+uTime*.004, .3); n = texture(tCloud,p).r*.65+texture(tCloud,p*2.7+.2).r*.35;
        float lit = texture(tCloud,p+vec3(uSun.xz*.03,0.)).r; float s = smoothstep(.2,.8,n);
        vec3 cc = mix(uBelow*.62, uHorizon*.75+uSunCol*.42, saturate(s*.8+(n-lit)*2.2)); c = mix(c, cc, smoothstep(.015,.22,-d.y)); }
      else { vec2 q = d.xz/(d.y+.12); float n2 = texture(tCloud, vec3(q*vec2(.05,.16)+uTime*.0012,.71)).r; c += (uSunCol*.28)*smoothstep(.45,.95,n2)*smoothstep(.0,.2,d.y)*.8; }
      gl_FragColor = vec4(c,1.0); }`.replace(/saturate/g, 'sat').replace('void main', 'float sat(float x){return clamp(x,0.,1.);}\nvoid main'),
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), m);
  mesh.frustumCulled = false; mesh.renderOrder = -100;
  return mesh;
}

export function skyEnv(renderer) {
  const s = new THREE.Scene(); s.add(makeSky());
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  return t;
}
