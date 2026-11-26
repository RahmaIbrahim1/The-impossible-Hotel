import * as THREE from 'three';
import { Builder } from './builder.js';
import { library } from './materials.js';

/** A self-contained space: own scene, lights, look, camera behaviour and interactions. */
export class Zone {
  constructor(ctx) {
    this.ctx = ctx; this.scene = new THREE.Scene(); this.b = new Builder();
    this.lib = library(); this.portals = []; this.hotspots = []; this.planars = []; this.disposables = [];
    this.look = { exposure: 1, aoRadius: 0.9, ao: 1, bloom: 0.12 };
    this.tone = 'dark';      // dark scene → light UI
    this.info = { chapter: '', title: '', line: '', hint: '' };
    this.sound = {};
    this.controls = null;    // optional control strip descriptor for the UI
  }
  addPortal(p, parent = this.scene) { parent.add(p.anchor); p.anchor.updateMatrixWorld(true); this.portals.push(p); return p; }
  spot(label, pos, action, o = {}) { const h = { label, pos, action, ...o }; this.hotspots.push(h); return h; }
  shadowed(light, size = 2048, ext = 14, near = 0.5, far = 60) {
    light.castShadow = true; light.shadow.mapSize.setScalar(Math.min(size, this.ctx.quality.shadow));
    light.shadow.bias = -0.0004; light.shadow.normalBias = 0.03; light.shadow.radius = 3;
    const c = light.shadow.camera; c.near = near; c.far = far;
    if (c.isOrthographicCamera) { c.left = c.bottom = -ext; c.right = c.top = ext; }
    c.updateProjectionMatrix();
    return light;
  }
  asView() {}
  prerender(r, cam, w, h) { for (const p of this.planars) p.render(r, this.scene, cam, w, h); }
  update() {}
  camera() {}
  onEnter() {}
  onLeave() {}
  dispose() {
    this.scene.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m?.dispose?.()); o.shadow?.map?.dispose?.(); });
    this.planars.forEach((p) => p.dispose()); this.portals.forEach((p) => p.release()); this.disposables.forEach((d) => d.dispose());
    this.lib.dispose();
  }
}
