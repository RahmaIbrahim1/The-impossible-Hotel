import * as THREE from 'three';

/** Deterministic PRNG so the building is identical on every visit. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (t) => t * t * (3 - 2 * t);

function tileFbm(size, freq, octaves, rand) {
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const f = freq << o;
    const grid = Float32Array.from({ length: f * f }, rand);
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * f, y0 = gy | 0, fy = smooth(gy - y0), y1 = (y0 + 1) % f;
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * f, x0 = gx | 0, fx = smooth(gx - x0), x1 = (x0 + 1) % f;
        const a = grid[y0 * f + x0], b = grid[y0 * f + x1], c = grid[y1 * f + x0], d = grid[y1 * f + x1];
        out[y * size + x] += amp * (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy);
      }
    }
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

let tex2D;
/** RGBA tiling noise: R broad fbm, G medium fbm, B fine grain, A independent fbm. */
export function noiseTexture() {
  if (tex2D) return tex2D;
  const n = 256, r = rng(7);
  const ch = [tileFbm(n, 4, 5, r), tileFbm(n, 8, 4, r), tileFbm(n, 64, 2, r), tileFbm(n, 4, 6, r)];
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) for (let c = 0; c < 4; c++) data[i * 4 + c] = ch[c][i] * 255;
  tex2D = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex2D.wrapS = tex2D.wrapT = THREE.RepeatWrapping;
  tex2D.minFilter = THREE.LinearMipmapLinearFilter;
  tex2D.magFilter = THREE.LinearFilter;
  tex2D.generateMipmaps = true;
  tex2D.anisotropy = 8;
  tex2D.needsUpdate = true;
  return tex2D;
}

let tex3D;
/** 64³ tiling volume. R = perlin-worley cloud shape, G = high-frequency worley erosion. */
export function cloudTexture() {
  if (tex3D) return tex3D;
  const n = 64, r = rng(21);
  const worley = (f) => {
    const px = new Float32Array(f * f * f * 3).map(() => r());
    const out = new Float32Array(n * n * n);
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const gx = (x / n) * f, gy = (y / n) * f, gz = (z / n) * f;
      const cx = gx | 0, cy = gy | 0, cz = gz | 0;
      let m = 9;
      for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let h = -1; h < 2; h++) {
        const wx = (cx + h + f) % f, wy = (cy + j + f) % f, wz = (cz + k + f) % f;
        const o = (wz * f * f + wy * f + wx) * 3;
        const dx = cx + h + px[o] - gx, dy = cy + j + px[o + 1] - gy, dz = cz + k + px[o + 2] - gz;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < m) m = d;
      }
      out[i] = 1 - Math.min(1, Math.sqrt(m));
    }
    return out;
  };
  const value = (f) => {
    const g = new Float32Array(f * f * f).map(() => r());
    const at = (x, y, z) => g[(z % f) * f * f + (y % f) * f + (x % f)];
    const out = new Float32Array(n * n * n);
    for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const gx = (x / n) * f, gy = (y / n) * f, gz = (z / n) * f;
      const X = gx | 0, Y = gy | 0, Z = gz | 0, u = smooth(gx - X), v = smooth(gy - Y), w = smooth(gz - Z);
      const l = (a, b, t) => a + (b - a) * t;
      out[i] = l(
        l(l(at(X, Y, Z), at(X + 1, Y, Z), u), l(at(X, Y + 1, Z), at(X + 1, Y + 1, Z), u), v),
        l(l(at(X, Y, Z + 1), at(X + 1, Y, Z + 1), u), l(at(X, Y + 1, Z + 1), at(X + 1, Y + 1, Z + 1), u), v), w);
    }
    return out;
  };
  const w1 = worley(4), w2 = worley(8), w3 = worley(16), p1 = value(4), p2 = value(8), p3 = value(16);
  const data = new Uint8Array(n * n * n * 2);
  for (let i = 0; i < n * n * n; i++) {
    const perlin = p1[i] * 0.55 + p2[i] * 0.3 + p3[i] * 0.15;
    const w = w1[i] * 0.6 + w2[i] * 0.28 + w3[i] * 0.12;
    data[i * 2] = Math.max(0, Math.min(255, (perlin * 0.5 + w * 0.62 - 0.08) * 255));
    data[i * 2 + 1] = (w2[i] * 0.55 + w3[i] * 0.45) * 255;
  }
  tex3D = new THREE.Data3DTexture(data, n, n, n);
  tex3D.format = THREE.RGFormat;
  tex3D.minFilter = tex3D.magFilter = THREE.LinearFilter;
  tex3D.wrapS = tex3D.wrapT = tex3D.wrapR = THREE.RepeatWrapping;
  tex3D.unpackAlignment = 1;
  tex3D.needsUpdate = true;
  return tex3D;
}
