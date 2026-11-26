import * as THREE from 'three';
import { obliqueClip } from '../core/renderer.js';
import { quality } from '../core/performance.js';
import { noiseTexture } from '../core/noise.js';

/** Doorway silhouettes. Origin is bottom-centre of the opening; +Z faces whoever is about to walk through. */
export const doorShape = {
  rect: (w, h) => new THREE.Shape().moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(w / 2, h).lineTo(-w / 2, h).closePath(),
  arch: (w, h) => { const r = w / 2, s = new THREE.Shape().moveTo(-r, 0).lineTo(r, 0).lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); return s.closePath(); },
  circle: (w, h) => { const s = new THREE.Shape(); const r = h / 2, a = Math.asin(0.86); s.absarc(0, r * 0.86, r, -a, Math.PI + a, false); return s.closePath(); },
  tilt: (w, h) => new THREE.Shape().moveTo(-w / 2, 0).lineTo(w * 0.62, 0).lineTo(w * 0.36, h).lineTo(-w * 0.72, h * 0.82).closePath(),
  lancet: (w, h) => new THREE.Shape().moveTo(-w / 2, 0).lineTo(w / 2, 0).quadraticCurveTo(w * 0.5, h * 0.72, 0, h).quadraticCurveTo(-w * 0.5, h * 0.72, -w / 2, 0),
};

const FLIP = new THREE.Matrix4().makeRotationY(Math.PI);
const _inv = new THREE.Matrix4(), _n = new THREE.Vector3(), _p = new THREE.Vector3(), _l = new THREE.Vector3();

export class Portal {
  /** anchor: pose in this zone. to: {zone, anchorName}. */
  constructor({ shape, w, h, to, veil = 0xd9cdb8, id }) {
    this.id = id; this.to = to; this.w = w; this.h = h;
    this.anchor = new THREE.Group();
    this.VP = new THREE.Matrix4();
    this.u = {
      tView: { value: null }, tNoise: { value: noiseTexture() }, uVP: { value: this.VP }, uLive: { value: 0 }, uGain: { value: 1 }, uTime: { value: 0 },
      uVeil: { value: new THREE.Color(veil) }, uSize: { value: new THREE.Vector2(w, h) }, uRip: { value: 0.35 }, uOpen: { value: 1 },
    };
    this.mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 40), new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vL; varying vec4 vC; uniform mat4 uVP; void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.); vC=uVP*w; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 vL; varying vec4 vC; uniform sampler2D tView,tNoise; uniform float uLive,uGain,uTime,uRip,uOpen; uniform vec3 uVeil; uniform vec2 uSize;
      void main(){
        if(abs(vL.x)>uSize.x*.75*uOpen) discard;
        vec2 uv = vC.xy/vC.w*.5+.5; vec2 l = vec2(vL.x/uSize.x, vL.y/uSize.y-.5);
        float edge = smoothstep(.22,.56,max(abs(l.x),abs(l.y)));
        vec2 n = texture2D(tNoise, vL.xy*.07+vec2(uTime*.011,-uTime*.016)).rg-.5;
        uv += n*(.008+.05*edge)*uRip;
        vec3 live = texture2D(tView, uv).rgb*uGain;
        vec3 veil = uVeil*(.35+.9*texture2D(tNoise, vL.xy*.035+vec2(0.,uTime*.01)+n*.15).r);
        gl_FragColor = vec4(mix(veil,live,uLive),1.); }`,
    }));
    this.anchor.add(this.mesh);
    this.cam = new THREE.PerspectiveCamera();
    this.live = 0; this.last = -99; this.want = false;
  }
  place(x, y, z, ry = 0, rx = 0, rz = 0) { this.anchor.position.set(x, y, z); this.anchor.rotation.set(rx, ry, rz, 'YXZ'); this.anchor.updateMatrixWorld(true); return this; }
  center(v = new THREE.Vector3()) { return v.set(0, this.h * 0.45, 0).applyMatrix4(this.anchor.matrixWorld); }
  /** Transform taking this zone's space through the doorway. */
  through(destAnchor, out = new THREE.Matrix4()) {
    this.anchor.updateWorldMatrix(true, false); destAnchor.updateWorldMatrix(true, false);
    return out.copy(destAnchor.matrixWorld).multiply(FLIP).multiply(_inv.copy(this.anchor.matrixWorld).invert());
  }
  localOf(p) { return _l.copy(p).applyMatrix4(_inv.copy(this.anchor.matrixWorld).invert()); }
  inFront(cam) { return this.localOf(cam.position).z > -0.05; }
  ensureRT(scale, W, H) {
    const w = Math.max(8, Math.round(W * scale)), h = Math.max(8, Math.round(H * scale));
    if (!this.rt) { this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: quality.msaa ? 2 : 0 }); this.u.tView.value = this.rt.texture; }
    else if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
  }
  render(r, cam, dest, destAnchor, srcExposure, scale, W, H) {
    this.ensureRT(scale, W, H);
    const c = this.cam;
    c.matrixAutoUpdate = false;
    this.through(destAnchor, c.matrixWorld).multiply(cam.matrixWorld);
    c.matrix.copy(c.matrixWorld); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    c.position.setFromMatrixPosition(c.matrixWorld); c.quaternion.setFromRotationMatrix(c.matrixWorld);
    c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    _n.set(0, 0, 1).transformDirection(destAnchor.matrixWorld); _p.setFromMatrixPosition(destAnchor.matrixWorld);
    if (_l.copy(c.position).sub(_p).dot(_n) < -0.12) obliqueClip(c, _n, _p.addScaledVector(_n, -0.02));
    const mine = dest.portals.map((p) => [p, p.mesh.visible, p.u.uLive.value]);
    mine.forEach(([p]) => { p.u.uLive.value = 0; if (p.anchor === destAnchor) p.mesh.visible = false; });
    dest.asView?.(true);
    r.setRenderTarget(this.rt); r.clear(); r.render(dest.scene, c);
    dest.asView?.(false);
    mine.forEach(([p, v, l]) => { p.mesh.visible = v; p.u.uLive.value = l; });
    this.VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.u.uGain.value = (dest.look.exposure ?? 1) / (srcExposure ?? 1);
    this.live = 1;
  }
  release() { this.rt?.dispose(); this.rt = null; this.u.tView.value = null; this.live = 0; this.u.uLive.value = 0; }
}

/** Solid frame extruded around a door silhouette. */
export function frameGeometry(shape, thick, depth) {
  const pts = shape.getPoints(40), outer = new THREE.Shape(), c = new THREE.Vector2();
  const n = pts.length - (pts[0].distanceTo(pts[pts.length - 1]) < 1e-4 ? 1 : 0);
  const off = [];
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n], b = pts[i], d = pts[(i + 1) % n];
    const t1 = b.clone().sub(a).normalize(), t2 = d.clone().sub(b).normalize();
    c.set(t1.y + t2.y, -(t1.x + t2.x)).normalize();
    const k = Math.min(2, 1 / Math.max(0.35, c.dot(new THREE.Vector2(t1.y, -t1.x))));
    off.push(b.clone().addScaledVector(c, thick * k));
  }
  outer.setFromPoints(off);
  const hole = new THREE.Path().setFromPoints(pts.slice(0, n)); outer.holes.push(hole);
  return new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 1 }).translate(0, 0, -depth / 2);
}
