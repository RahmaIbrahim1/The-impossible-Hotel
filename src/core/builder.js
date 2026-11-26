import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();

function strip(g) {
  let n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
  n.morphAttributes = {};
  return n;
}

/** Collects architectural primitives and merges them into one mesh per material. y is always the base of a piece. */
export class Builder {
  constructor() { this.parts = new Map(); this.m = new THREE.Matrix4(); }
  /** Everything added after this call is placed inside frame `matrix` (null = reset). */
  frame(matrix) { this.m = matrix ? matrix.clone() : new THREE.Matrix4(); return this; }
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const g = strip(geo.clone ? geo.clone() : geo);
    M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), Array.isArray(s) ? S.set(...s) : S.set(s, s, s));
    g.applyMatrix4(M); g.applyMatrix4(this.m);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
    return this;
  }
  box(mat, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) { return this.add(mat, new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, rx, ry, rz); }
  soft(mat, x, y, z, w, h, d, r = 0.06, ry = 0, rx = 0, rz = 0) {
    return this.add(mat, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), x, y + h / 2, z, rx, ry, rz);
  }
  cyl(mat, x, y, z, r, h, r2 = r, seg = 32) { return this.add(mat, new THREE.CylinderGeometry(r2, r, h, seg), x, y + h / 2, z); }
  sphere(mat, x, y, z, r) { return this.add(mat, new THREE.SphereGeometry(r, 32, 20), x, y, z); }
  torus(mat, x, y, z, R, r, rx = 0, ry = 0) { return this.add(mat, new THREE.TorusGeometry(R, r, 14, 80), x, y, z, rx, ry); }
  lathe(mat, x, y, z, pts, seg = 48) { return this.add(mat, new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg), x, y, z); }
  /** Fluted monumental column. */
  column(mat, x, y, z, r, h, flutes = 20) {
    const g = new THREE.CylinderGeometry(r * 0.93, r, h, flutes * 6, 1, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)), f = 1 - 0.055 * Math.abs(Math.sin((a * flutes) / 2)) ** 0.6;
      p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f);
    }
    g.computeVertexNormals();
    this.add(mat, g, x, y + h / 2, z);
    this.box(mat, x, y, z, r * 2.5, 0.5, r * 2.5);
    return this.box(mat, x, y + h - 0.6, z, r * 2.5, 0.6, r * 2.5);
  }
  /** Vertical slab (w×h, thickness d, centred on z) pierced by THREE.Path holes; origin bottom-centre. */
  wall(mat, w, h, d, holes, x = 0, y = 0, z = 0, ry = 0, rx = 0) {
    const s = new THREE.Shape().moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(w / 2, h).lineTo(-w / 2, h).closePath();
    s.holes.push(...holes);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, -d / 2);
    return this.add(mat, g, x, y, z, rx, ry);
  }
  stairs(mat, x, y, z, width, n, rise, run, ry = 0, slab = 0) {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let i = 0; i < n; i++) {
      const dz = -(i + 0.5) * run;
      if (slab) this.box(mat, x + s * dz, y + rise * (i + 1) - slab, z + c * dz, width, slab, run * 1.02, ry);
      else this.box(mat, x + s * dz, y, z + c * dz, width, rise * (i + 1), run, ry);
    }
    return this;
  }
  finish(parent, { cast = true, receive = true } = {}) {
    const out = [];
    for (const [mat, geos] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
      const ns = mat.userData.noShadow;
      mesh.castShadow = cast && !ns; mesh.receiveShadow = receive && !ns;
      geos.forEach((g) => g.dispose());
      parent.add(mesh); out.push(mesh);
    }
    this.parts.clear();
    return out;
  }
}

export const path = {
  rect: (x, y, w, h) => new THREE.Path().moveTo(x - w / 2, y).lineTo(x - w / 2, y + h).lineTo(x + w / 2, y + h).lineTo(x + w / 2, y).closePath(),
  arch: (x, y, w, h) => { const r = w / 2; const p = new THREE.Path().moveTo(x + r, y).lineTo(x + r, y + h - r); p.absarc(x, y + h - r, r, 0, Math.PI, false); p.lineTo(x - r, y); return p.closePath(); },
  circle: (x, y, r) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); return p; },
};

export function instanced(geo, mat, matrices, parent, { cast = true, receive = true } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((m, i) => im.setMatrixAt(i, m));
  im.castShadow = cast; im.receiveShadow = receive;
  im.computeBoundingSphere();
  parent.add(im);
  return im;
}
export const mat4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

/** Warm studio-style image-based light built from emissive panels: gives stone and bronze something to reflect. */
export function interiorEnv(renderer, { base = 0x8a7a66, ceil = 0xfff0dc, side = 0xffd9a8, win = 0xcfe0ee, k = 1 } = {}) {
  const s = new THREE.Scene();
  const b = (c, i) => { const m = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }); m.color.multiplyScalar(i * k); return m; };
  s.add(new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(base).multiplyScalar(0.55 * k), side: THREE.BackSide })));
  const p = (w, h, c, i, x, y, z, rx = 0, ry = 0) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), b(c, i)); q.position.set(x, y, z); q.rotation.set(rx, ry, 0); s.add(q); };
  p(6, 6, ceil, 2.2, 0, 5.9, 0, Math.PI / 2);
  p(8, 5, win, 3, -9.8, 1, -2, 0, Math.PI / 2);
  p(1.5, 8, side, 3.4, 9.8, 1, 4, 0, -Math.PI / 2);
  p(1.5, 8, side, 3.4, 4, 1, -9.8);
  p(10, 1, side, 2, 0, -3, 9.8, 0, Math.PI);
  p(20, 20, base, 0.5, 0, -5.9, 0, -Math.PI / 2);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0.03).texture;
  pm.dispose();
  s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return t;
}
