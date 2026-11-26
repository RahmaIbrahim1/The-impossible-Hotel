import * as THREE from 'three';
import { noiseTexture } from './noise.js';

/**
 * Procedural architectural materials.
 * Every finish is evaluated in object space (dominant-axis projection), so no UVs or
 * bitmap downloads are needed and joints stay crisp at any distance.
 */
const KIND = { plaster: 0, limestone: 1, travertine: 2, concrete: 3, walnut: 4, marble: 5, metal: 6, fabric: 7 };

const FRAG_HEAD = /* glsl */ `
uniform sampler2D tNoise;
uniform vec4 uStone;      // scale, contrast, panel w, panel h
uniform vec3 uTint;
uniform vec4 uWash;       // y, reach, intensity, direction
uniform vec3 uWashCol;
varying vec3 vSP;
varying vec3 vSN;
varying vec3 vWP;
float sBump; float sRough;
#ifdef DISSOLVE
uniform float uDissolve;
#endif
#ifdef PLANAR
uniform sampler2D tPlanar; uniform mat4 uPlanarM; uniform vec4 uPlanar; // strength, distort, blur, f0
#endif
#ifdef CAUSTICS
uniform vec4 uCaustic; // waterY, time, strength, -
#endif
float grid(vec2 q, vec2 size, float shift, out vec2 id){
  q /= size; q.x += shift*0.5*mod(floor(q.y),2.0);
  id = floor(q); vec2 f = fract(q); vec2 e = min(f,1.0-f)*size;
  float w = 0.012 + fwidth(q.x*size.x)*0.6 ; float w2 = 0.012 + fwidth(q.y*size.y)*0.6;
  float k = 0.012/ max(w,0.012), k2 = 0.012/max(w2,0.012);
  return max((1.0-smoothstep(0.0,w,e.x))*mix(1.0,k,.75), (1.0-smoothstep(0.0,w2,e.y))*mix(1.0,k2,.75));
}
float h21(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*4375.85); }
`;

const FRAG_COLOR = /* glsl */ `
#include <color_fragment>
{
  vec3 an = abs(vSN);
  vec2 q = an.y>an.x && an.y>an.z ? vSP.xz : (an.x>an.z ? vSP.zy : vSP.xy);
  bool flatUp = an.y>an.x && an.y>an.z;
  float s = uStone.x;
  vec4 n1 = texture2D(tNoise, q*0.043*s);
  vec4 n2 = texture2D(tNoise, q*0.31*s+0.37);
  float con = uStone.y; vec3 c = diffuseColor.rgb; sBump=0.0; sRough=0.0;
  #if KIND==0
    float v = (n1.r-.5)*.5+(n2.g-.5)*.3; c *= 1.0+v*con; sBump = n2.g*.006+n2.b*.002; sRough=(n2.r-.5)*.12;
  #elif KIND==1
    vec2 id; float j = grid(q, uStone.zw, flatUp?0.0:1.0, id);
    float tone = h21(id)-.5; float v = tone*.22+(n1.r-.5)*.5+(n2.r-.5)*.3+(n2.b-.5)*.16;
    c *= 1.0+v*con; c = mix(c, c*uTint, n1.a*.5); c *= 1.0-j*.45;
    sBump = n2.r*.008+n2.b*.004-j*.02; sRough = (n2.g-.5)*.25+tone*.12;
  #elif KIND==2
    vec2 qq = flatUp ? q : q; vec4 st = texture2D(tNoise, vec2(qq.x*.02, qq.y*.34+n1.r*.10)*s);
    vec4 st2 = texture2D(tNoise, vec2(qq.x*.09, qq.y*1.5+n1.r*.2)*s);
    vec2 id; float j = grid(q, uStone.zw, 0.0, id);
    float pit = smoothstep(.60,.72,st2.g)*smoothstep(.45,.65,n2.r);
    float v = (st.r-.5)*.75+(st2.r-.5)*.35+(h21(id)-.5)*.1; c *= 1.0+v*con; c = mix(c,c*uTint,smoothstep(.4,.7,st.a)*.7);
    c *= 1.0-pit*.35; c *= 1.0-j*.4; sBump = -pit*.012-j*.02+st2.r*.004; sRough = pit*.3+(st.g-.5)*.2;
  #elif KIND==3
    vec2 id; float j = grid(q, uStone.zw, 0.0, id);
    vec2 f = (fract(q/uStone.zw)-.5)*uStone.zw; vec2 tq = abs(abs(f)-uStone.zw*.3);
    float hole = 1.0-smoothstep(.06,.09+fwidth(f.x),length(tq)); hole *= 1.0-smoothstep(.02,.12,fwidth(f.x));
    float streak = texture2D(tNoise, vec2(q.x*.11, q.y*.008)*s).r;
    float v = (n1.r-.5)*.6+(n2.r-.5)*.22+(streak-.5)*(flatUp?0.:.5)+(h21(id)-.5)*.16;
    c *= 1.0+v*con; c *= 1.0-j*.35; c *= 1.0-hole*.5; sBump=n2.g*.006-j*.015-hole*.03; sRough=(n2.r-.5)*.2;
  #elif KIND==4
    vec2 w = vec2(q.x*.35, q.y*3.2)*s; if(flatUp) w = vec2(q.y*.35,q.x*3.2)*s;
    float pl = floor(w.y*.35); float g = texture2D(tNoise, w*vec2(.12,.35)+h21(vec2(pl,3.))+n1.r*.05).r;
    float g2 = texture2D(tNoise, w*vec2(.3,1.6)).g; float v=(g-.5)*1.1+(g2-.5)*.5+(h21(vec2(pl,1.))-.5)*.16;
    c *= 1.0+v*con; sBump=g2*.002; sRough=(g2-.5)*.25;
  #elif KIND==5
    vec2 wq = q*.06*s + (n1.rg-.5)*.25; float ve = abs(texture2D(tNoise,wq).a-.5); float ve2=abs(texture2D(tNoise,wq*2.3+.3).r-.5);
    float vein = (1.0-smoothstep(0.,.022,ve))*.9+(1.0-smoothstep(0.,.02,ve2))*.35;
    vec2 id; float j = grid(q, uStone.zw, 0.0, id);
    c *= 1.0+((n1.r-.5)*.9+(n2.r-.5)*.4)*con; c = mix(c,uTint,vein*con*.55); c*=1.0-j*.4; sRough=(n2.r-.5)*.08; sBump=-j*.008;
  #elif KIND==6
    float br = texture2D(tNoise, vec2(q.x*.15, q.y*7.)).b; c *= 1.0+(br-.5)*.25+(n1.r-.5)*.35; sRough=(br-.5)*.15+(n1.g-.5)*.22;
  #else
    vec2 wv = q*90.; float weave = sin(wv.x)*sin(wv.y)*(1.0-smoothstep(.4,2.,fwidth(wv.x)));
    c *= 1.0+((n1.r-.5)*.3+(n2.r-.5)*.3+weave*.12)*con; sBump = n2.r*.01+weave*.0012;
  #endif
  diffuseColor.rgb = c;
  #ifdef DISSOLVE
    float dn = texture2D(tNoise, vSP.xy*.21+vSP.z*.17).r*.6+texture2D(tNoise, vSP.zy*.9).g*.4;
    if(dn < uDissolve*1.2-.1) discard;
  #endif
}`;

const FRAG_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
{
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
  float dhx = dFdx(sBump), dhy = dFdy(sBump);
  vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
  vec3 g = sign(det)*(dhx*r1+dhy*r2); float fade = 1.0-smoothstep(12.,60.,length(vViewPosition));
  normal = normalize(mix(normal, normalize(abs(det)*normal - g), fade*.9));
}`;

const FRAG_EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
{
  float wd = (vWP.y-uWash.x)*uWash.w; float wa = wd>0.0 ? exp(-wd/uWash.y) : exp(wd*4.0);
  totalEmissiveRadiance += diffuseColor.rgb*uWashCol*wa*uWash.z;
  #ifdef DISSOLVE
    totalEmissiveRadiance += vec3(1.,.6,.28)*smoothstep(.04,.0,dn_edge(vSP,uDissolve))*2.;
  #endif
  #ifdef CAUSTICS
    float cd = uCaustic.x - vWP.y; if(cd>-6.0){
      vec2 cq = vWP.xz*.16 + vWP.y*.07; float ct = uCaustic.y;
      float c1 = texture2D(tNoise, cq+vec2(ct*.016,ct*.011)).r; float c2 = texture2D(tNoise, cq*1.35-vec2(ct*.013,-ct*.018)).a;
      float ca = pow(1.0-abs(c1-c2)*2.2, 9.0);
      totalEmissiveRadiance += diffuseColor.rgb*vec3(.55,.95,.9)*ca*uCaustic.z*(cd>0.0?1.0:exp(cd*.55)*.6);
    }
  #endif
}`;

const FRAG_OPAQUE = /* glsl */ `
#ifdef PLANAR
{
  vec4 pp = uPlanarM*vec4(vWP,1.0); vec2 puv = pp.xy/pp.w;
  puv += (normal.xy - normalize(vNormal).xy)*uPlanar.y;
  vec3 rc = vec3(0.); float ds = 0.0;
  if(uPlanar.z>0.0){ for(int i=0;i<6;i++){ float a=float(i)*2.4+fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)*6.28; float r=sqrt((float(i)+.5)/6.)*uPlanar.z*(1.0+sRough*3.); rc += texture2D(tPlanar, puv+vec2(cos(a),sin(a)*2.2)*r).rgb; } rc/=6.; }
  else rc = texture2D(tPlanar,puv).rgb;
  float fr = uPlanar.w + (1.0-uPlanar.w)*pow(1.0-saturate(dot(normalize(vViewPosition),normal)),5.0);
  outgoingLight = mix(outgoingLight, rc, saturate(fr*uPlanar.x));
}
#endif
#include <opaque_fragment>`;

export const finishes = {
  limestone:  { kind: 'limestone',  color: 0xd8ccb6, roughness: 0.82, tint: 0xe6d2b4, panel: [3.2, 1.6] },
  palestone:  { kind: 'limestone',  color: 0xe4dccd, roughness: 0.7,  tint: 0xf0e0c6, panel: [2.4, 1.2] },
  travertine: { kind: 'travertine', color: 0xd9c8ab, roughness: 0.55, tint: 0xe0b98a, panel: [2.4, 1.2] },
  concrete:   { kind: 'concrete',   color: 0xbab2a5, roughness: 0.88, tint: 0xffffff, panel: [3.6, 2.4] },
  warmconcrete:{kind: 'concrete',   color: 0xc9baa3, roughness: 0.85, tint: 0xffffff, panel: [4.8, 2.4] },
  plaster:    { kind: 'plaster',    color: 0xe8dfcf, roughness: 0.92 },
  walnut:     { kind: 'walnut',     color: 0x4a2e1c, roughness: 0.48, contrast: 0.75 },
  oak:        { kind: 'walnut',     color: 0x8f6a44, roughness: 0.55, contrast: 0.6 },
  blackstone: { kind: 'marble',     color: 0x1b1a19, roughness: 0.22, tint: 0x8c8378, panel: [2.4, 2.4], contrast: .5 },
  greenstone: { kind: 'marble',     color: 0x1c3229, roughness: 0.2,  tint: 0x8fb09a, panel: [2.4, 2.4], contrast: .8 },
  creammarble:{ kind: 'marble',     color: 0xd9cfbd, roughness: 0.18, tint: 0x9d8b72, panel: [2.4, 2.4], contrast: .5 },
  bronze:     { kind: 'metal',      color: 0x8a6640, roughness: 0.34, metalness: 1 },
  darkbronze: { kind: 'metal',      color: 0x3c2f24, roughness: 0.38, metalness: 1 },
  linen:      { kind: 'fabric',     color: 0xe9e1d3, roughness: 1 },
  burgundy:   { kind: 'fabric',     color: 0x4b1720, roughness: 1 },
  olive:      { kind: 'fabric',     color: 0x4a4a32, roughness: 1 },
  mutedblue:  { kind: 'fabric',     color: 0x5c6f80, roughness: 1 },
};

/** Create a finish. `o` may override any preset field plus: wash, dissolve, planar, caustics. */
export function stone(name, o = {}) {
  const f = { contrast: 1, scale: 1, panel: [2.4, 1.2], tint: 0xffffff, metalness: 0, ...finishes[name], ...o };
  const m = new THREE.MeshStandardMaterial({
    color: f.color, roughness: f.roughness, metalness: f.metalness, side: f.side ?? THREE.FrontSide,
    envMapIntensity: f.env ?? 1, transparent: !!f.transparent, opacity: f.opacity ?? 1,
  });
  if (f.emissive) { m.emissive.set(f.emissive); m.emissiveIntensity = f.emissiveIntensity ?? 1; }
  const w = f.wash;
  const u = (m.userData.u = {
    tNoise: { value: noiseTexture() },
    uStone: { value: new THREE.Vector4(f.scale, f.contrast, f.panel[0], f.panel[1]) },
    uTint: { value: new THREE.Color(f.tint) },
    uWash: { value: new THREE.Vector4(w?.y ?? 0, w?.reach ?? 1, w?.intensity ?? 0, w?.down ? -1 : 1) },
    uWashCol: { value: new THREE.Color(w?.color ?? 0xffb877) },
  });
  if (f.dissolve) u.uDissolve = f.dissolve;
  if (f.planar) Object.assign(u, f.planar);
  if (f.caustics) u.uCaustic = f.caustics;
  const defs = { KIND: KIND[f.kind] };
  if (f.dissolve) defs.DISSOLVE = 1;
  if (f.planar) defs.PLANAR = 1;
  if (f.caustics) defs.CAUSTICS = 1;
  m.defines = { ...m.defines, ...defs };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN; varying vec3 vWP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 sp4 = vec4(position,1.0); vec3 sn3 = normal;
        #ifdef USE_INSTANCING
          sp4 = instanceMatrix*sp4; sn3 = mat3(instanceMatrix)*sn3;
        #endif
        vSP = sp4.xyz; vSN = normalize(sn3); vWP = (modelMatrix*sp4).xyz;`);
    const edge = f.dissolve ? `float dn_edge(vec3 p,float d){ float n=texture2D(tNoise,p.xy*.21+p.z*.17).r*.6+texture2D(tNoise,p.zy*.9).g*.4; return d<=.001?1.:n-(d*1.2-.1);}` : '';
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_HEAD + edge)
      .replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor+sRough,0.04,1.0);')
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
      .replace('#include <emissivemap_fragment>', FRAG_EMISSIVE)
      .replace('#include <opaque_fragment>', FRAG_OPAQUE);
  };
  m.customProgramCacheKey = () => JSON.stringify(defs);
  return m;
}

/** Lazily-created, zone-scoped material library. `lib('walnut')` / `lib('walnut', {..}, 'key')`. */
export function library(defaults = {}) {
  const cache = new Map();
  const lib = (name, o, key = name) => {
    if (!cache.has(key)) cache.set(key, stone(name, { ...defaults, ...o }));
    return cache.get(key);
  };
  lib.dispose = () => { cache.forEach((m) => m.dispose()); cache.clear(); };
  return lib;
}

export function glow(color, intensity = 2) {
  const m = new THREE.MeshBasicMaterial({ color });
  m.color.multiplyScalar(intensity);
  m.userData.noShadow = true;
  return m;
}

export function glass(o = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color: o.color ?? 0x8d9894, roughness: o.roughness ?? 0.06, metalness: 0, transparent: true,
    opacity: o.opacity ?? 0.16, envMapIntensity: o.env ?? 1.6, side: o.side ?? THREE.DoubleSide, depthWrite: false,
    specularIntensity: 1, ior: 1.5,
  });
  m.userData.noShadow = true;
  return m;
}
