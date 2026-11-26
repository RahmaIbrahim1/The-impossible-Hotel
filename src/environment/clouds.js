import { SKY_GLSL } from './atmosphere.js';

/** Raymarched cloud sea + drifting veils, composited against scene depth so cloud passes in front of and behind stone. */
export const CLOUD_FRAG = /* glsl */ `
precision highp float; precision highp sampler3D;
in vec2 vUv; out vec4 o;
uniform sampler2D tDepth; uniform sampler3D tCloud;
uniform mat4 uInvVP; uniform vec3 uCam; uniform float uTime, uFrame, uWind;
uniform vec4 uCloud;   // sea height, density, veil amount, veil ceiling
uniform vec3 uBoxA, uBoxB; uniform float uSteps; uniform float uNear;
${SKY_GLSL}
float box(vec3 p){ vec3 d = max(uBoxA-p, p-uBoxB); return max(d.x,max(d.y,d.z)); }
float dens(vec3 p, bool fine){
  vec3 w = vec3(uTime*1.6*uWind, 0.0, uTime*.5*uWind);
  float low = textureLod(tCloud, vec3(p.xz*.0016+w.xz*.0004, .37), 0.).r*.7+textureLod(tCloud, vec3(p.xz*.0052, .81), 0.).r*.3;
  float top = uCloud.x + (low-.42)*120.0;
  float cov = smoothstep(top+4.0, top-18.0, p.y);
  float veil = uCloud.z*smoothstep(uCloud.x,uCloud.x+25.,p.y)*smoothstep(uCloud.w,uCloud.w-50.,p.y);
  if(veil>0.0){ float vm = textureLod(tCloud, vec3(p.xz*.0021-w.xz*.0011, p.y*.0016+.6),0.).r; cov = max(cov, veil*smoothstep(.46,.74,vm)); }
  if(cov<.01) return 0.0;
  float n = textureLod(tCloud, (p+w)*.0046, 0.).r;
  float d = (n-(1.0-cov))/max(cov,.001);
  if(d<=0.0) return 0.0;
  if(fine){ float e = textureLod(tCloud, (p+w*1.6)*.026, 0.).g; d -= (1.0-e)*.34*(1.0-d); }
  d = clamp(d,0.,1.)*cov;
  d *= smoothstep(0.5, 7.0, box(p));
  return d*uCloud.y;
}
void main(){
  vec2 ndc = vUv*2.-1.; vec4 f = uInvVP*vec4(ndc,1.,1.); vec3 rd = normalize(f.xyz/f.w-uCam);
  float z = texture(tDepth,vUv).r; float far = 2600.0;
  if(z<1.0){ vec4 h = uInvVP*vec4(ndc,z*2.-1.,1.); far = min(far, length(h.xyz/h.w-uCam)); }
  float ceilY = max(uCloud.w, uCloud.x+50.); float t0=0.0, t1=far;
  if(uCam.y>ceilY){ if(rd.y>=0.){ o=vec4(0,0,0,1); return; } t0=(ceilY-uCam.y)/rd.y; }
  else if(rd.y>0.001) t1=min(t1,(ceilY-uCam.y)/rd.y);
  float ig = fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*mod(uFrame,64.),vec2(.06711056,.00583715))));
  float T=1.0; vec3 S=vec3(0.); float t=t0; float st=1.2; t += ig*max(st,t*.05);
  float mu = dot(rd,uSun); float ph = mix(.75, 1.9, pow(max(mu,0.),4.)) ; 
  vec3 sunC = uSunCol*1.5*ph, amb = mix(uZenith,uHorizon,.55)*.5, ambLow = uBelow*.22;
  for(int i=0;i<140;i++){
    if(float(i)>uSteps||t>t1||T<.02) break;
    float dt = max(st, t*.052); vec3 p = uCam+rd*t;
    float d = dens(p, t<700.);
    if(d>.001){
      d *= smoothstep(.0,uNear,t);
      float l = dens(p+uSun*7., false)*9.+dens(p+uSun*22., false)*22.;
      float b = exp(-l*.055)*.8+.2*exp(-l*.012); float pw = 1.0-exp(-d*14.);
      float hk = smoothstep(uCloud.x-60., uCloud.x+45., p.y);
      vec3 c = sunC*b*mix(1.,pw,.45)*(.3+.7*hk) + mix(ambLow,amb,hk);
      c = mix(skyColor(normalize(vec3(rd.x,max(rd.y,.005),rd.z))), c, exp(-t*.00055));
      float a = 1.0-exp(-d*dt*.16); S += T*a*c; T *= 1.0-a;
    }
    t += dt;
  }
  o = vec4(S,T);
}`;
