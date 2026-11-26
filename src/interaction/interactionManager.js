import * as THREE from 'three';

/** Pointer, wheel, touch and keyboard → one inertial input state plus zone-level grab/tap hooks. */
export class Interaction {
  constructor(canvas, world) {
    this.world = world; this.canvas = canvas;
    this.pointer = new THREE.Vector2(); this.ray = new THREE.Raycaster();
    this.input = { dx: 0, dy: 0, wheel: 0, keys: { x: 0, z: 0, y: 0, turn: 0 }, speed: 0 };
    this.vel = new THREE.Vector2(); this.wv = 0; this.held = new Set(); this.touches = new Map(); this.pinch = 0;
    const on = (t, e, f, o) => t.addEventListener(e, f, o);
    on(canvas, 'pointerdown', (e) => this.down(e));
    on(window, 'pointermove', (e) => this.move(e));
    on(window, 'pointerup', (e) => this.up(e));
    on(window, 'pointercancel', (e) => this.up(e));
    on(canvas, 'wheel', (e) => { e.preventDefault(); this.wv += THREE.MathUtils.clamp(e.deltaY, -120, 120) * 0.0011; }, { passive: false });
    on(window, 'keydown', (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.body.classList.contains('sheet-open')) return;
      if (/^(Arrow|Key[WASDQE])/.test(e.code)) { this.held.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); }
      world.active?.onKey?.(e.code);
    });
    on(window, 'keyup', (e) => this.held.delete(e.code));
    on(window, 'blur', () => this.held.clear());
  }
  ndc(e) { this.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); }
  cast() { this.ray.setFromCamera(this.pointer, this.world.rig.cam); return this.ray; }
  down(e) {
    this.ndc(e); this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.touches.size === 2) { const [a, b] = [...this.touches.values()]; this.pinch = Math.hypot(a.x - b.x, a.y - b.y); this.pinchY = (a.y + b.y) / 2; this.drag = null; return; }
    this.moved = 0; this.drag = { x: e.clientX, y: e.clientY };
    this.grab = !this.world.travelling && !!this.world.active?.onDown?.(this.cast());
    this.canvas.classList.add('dragging'); this.canvas.focus({ preventScroll: true });
  }
  move(e) {
    if (e.pointerType !== 'touch' || this.drag) this.ndc(e);
    const T = this.touches.get(e.pointerId); if (T) { T.x = e.clientX; T.y = e.clientY; }
    if (this.touches.size === 2) {
      const [a, b] = [...this.touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y), y = (a.y + b.y) / 2;
      this.wv += (this.pinch - d) * 0.0035 + (this.pinchY - y) * 0.0035; this.pinch = d; this.pinchY = y; return;
    }
    if (!this.drag) { if (e.target === this.canvas && !this.world.travelling) this.world.active?.onHover?.(this.cast()); return; }
    const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
    this.drag.x = e.clientX; this.drag.y = e.clientY; this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.grab) this.world.active?.onDrag?.(this.cast(), dx, dy);
    else { const k = e.pointerType === 'touch' ? 1.5 : 1; this.vel.x += dx * 0.28 * k; this.vel.y += dy * 0.28 * k; }
  }
  up(e) {
    this.touches.delete(e.pointerId);
    if (this.drag) {
      if (this.grab) this.world.active?.onUp?.(this.moved);
      if (this.moved < 7 && !this.world.travelling) { this.ndc(e); this.world.active?.onTap?.(this.cast()); }
    }
    this.drag = null; this.grab = false; this.canvas.classList.remove('dragging');
  }
  update(dt) {
    const i = this.input, h = this.held, f = Math.exp(-5.5 * dt);
    i.dx = this.vel.x * dt * 60 * 0.28; i.dy = this.vel.y * dt * 60 * 0.28; this.vel.multiplyScalar(f);
    i.wheel = this.wv * dt * 60 * 0.14; this.wv *= Math.exp(-6 * dt);
    const ax = (a, b) => (h.has(a) ? 1 : 0) - (h.has(b) ? 1 : 0);
    i.keys.x = ax('KeyD', 'KeyA'); i.keys.z = ax('KeyW', 'KeyS'); i.keys.y = ax('KeyE', 'KeyQ') + ax('ArrowUp', 'ArrowDown'); i.keys.turn = ax('ArrowRight', 'ArrowLeft');
    i.speed = this.vel.length();
  }
}
