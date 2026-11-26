import * as THREE from 'three';

const $ = (s, r = document) => r.querySelector(s);
export const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
};
const _v = new THREE.Vector3();

/** Everything drawn in HTML over the scene: captions, hotspots, controls, sheets. */
export class UI {
  constructor(ctx) {
    this.ctx = ctx; this.sheets = {}; this.spotEls = new Map(); this.current = null;
    this.el = { place: $('#place'), kicker: $('#place-kicker'), title: $('#place-title'), line: $('#place-line'), hint: $('#place-hint'), actions: $('#place-actions'), controls: $('#controls'), spots: $('#spots'), sheet: $('#sheet'), body: $('#sheet-body'), stitle: $('#sheet-title'), skicker: $('#sheet-kicker'), toast: $('#toast'), chapter: $('#chapter'), busy: $('#busy') };
    document.addEventListener('click', (e) => {
      const o = e.target.closest('[data-open]'); if (o) { e.preventDefault(); this.menu(false); this.open(o.dataset.open); }
      const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); this.close(); this.menu(false); ctx.world.travel(g.dataset.go); }
      if (e.target.closest('[data-close]')) this.close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { if (!this.el.sheet.hidden) this.close(); else this.menu(false); }
      if (e.key === 'Tab' && !this.el.sheet.hidden) this.trap(e);
    });
    $('#menu-btn').addEventListener('click', () => this.menu(!document.body.classList.contains('menu-open')));
  }
  register(name, render) { this.sheets[name] = render; }
  menu(on) { document.body.classList.toggle('menu-open', on); $('#menu-btn').setAttribute('aria-expanded', on); $('#menu-btn').textContent = on ? 'Close' : 'Menu'; }
  /** Caption, actions, controls and hotspots for the zone you are in. */
  refresh(zone) {
    if (!zone) return;
    const fresh = this.current !== zone; this.current = zone;
    document.body.classList.toggle('tone-light', zone.tone === 'light');
    const i = zone.info, e = this.el;
    e.kicker.textContent = i.kicker || i.chapter || ''; e.title.textContent = i.title || ''; e.line.textContent = i.line || ''; e.hint.textContent = i.hint || '';
    e.actions.replaceChildren(...(zone.actions?.() ?? []).map((a) => h('button', { class: 'link link--arrow', onclick: a.fn, disabled: this.ctx.world?.travelling }, a.label)));
    if (fresh) { e.controls.replaceChildren(); zone.buildControls?.(e.controls, h); this.spots(zone); }
    zone.syncControls?.();
    document.querySelectorAll('.nav [data-open]').forEach((b) => b.removeAttribute('aria-current'));
  }
  /** (Re)build the hotspot buttons for a zone. */
  spots(zone) {
    if (zone !== this.current) return;
    const e = this.el; e.spots.replaceChildren(); this.spotEls.clear();
    for (const s of zone.hotspots) {
      const b = h('button', { class: 'spot', hidden: true, onclick: () => !this.ctx.world.travelling && s.action() }, s.num ? h('span', { class: 'spot__num' }, s.num) : null, h('span', { class: 'spot__name' }, s.label));
      b.setAttribute('aria-label', (s.num ? `Suite ${s.num}, ` : '') + s.label);
      this.spotEls.set(s, b); e.spots.append(b);
    }
  }
  /** Project hotspot anchors to screen space; hide ones behind or off-screen. */
  update(cam) {
    const W = innerWidth, H = innerHeight, busy = this.ctx.world.travelling;
    for (const [s, el] of this.spotEls) {
      _v.copy(s.pos).project(cam);
      const d = cam.position.distanceTo(s.pos);
      const ok = !busy && (!s.when || s.when()) && _v.z < 1 && Math.abs(_v.x) < 0.92 && Math.abs(_v.y) < 0.86 && d < (s.range ?? 60);
      if (el.hidden === ok) el.hidden = !ok;
      if (ok) { el.style.transform = `translate(${((_v.x + 1) / 2) * W}px, ${((1 - _v.y) / 2) * H}px) translate(-12px, -50%)`; el.style.opacity = Math.min(1, (60 - d) / 18).toFixed(2); }
    }
  }
  chapter(title, kicker = '') {
    if (!title) return; const c = this.el.chapter;
    $('#chapter-title').textContent = title; $('#chapter-kicker').textContent = kicker;
    c.classList.add('on'); clearTimeout(this._ch); this._ch = setTimeout(() => c.classList.remove('on'), 2600);
  }
  busy(on) { this.el.busy.classList.toggle('on', on); }
  toast(msg) { const t = this.el.toast; t.textContent = msg; t.classList.add('on'); clearTimeout(this._t); this._t = setTimeout(() => t.classList.remove('on'), 3600); }

  open(name, arg) {
    const r = this.sheets[name]; if (!r) return;
    const s = this.el.sheet, { title, kicker, body, size = '' } = r(arg, this);
    this.lastFocus = document.activeElement;
    s.className = 'sheet ' + (size ? 'sheet--' + size : '');
    this.el.stitle.textContent = title; this.el.skicker.textContent = kicker || '';
    this.el.body.replaceChildren(body); this.el.body.scrollTop = 0;
    s.hidden = false; document.body.classList.add('sheet-open');
    requestAnimationFrame(() => { s.classList.add('open'); this.el.stitle.focus({ preventScroll: true }); });
    document.querySelectorAll('.nav [data-open]').forEach((b) => b.setAttribute('aria-current', b.dataset.open === name));
    this.sheetName = name; this.ctx.audio?.cue('page');
  }
  /** Replace the body of the open sheet without closing it. */
  swap(body, title) { this.el.body.replaceChildren(body); if (title) this.el.stitle.textContent = title; this.el.body.scrollTop = 0; }
  close() {
    const s = this.el.sheet; if (s.hidden) return;
    s.classList.remove('open'); document.body.classList.remove('sheet-open');
    document.querySelectorAll('.nav [data-open]').forEach((b) => b.removeAttribute('aria-current'));
    setTimeout(() => { if (!s.classList.contains('open')) s.hidden = true; }, 500);
    this.lastFocus?.focus?.({ preventScroll: true }); this.sheetName = null;
  }
  trap(e) {
    const f = [...this.el.sheet.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent);
    if (!f.length) return; const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
}

/** Shared control builders for zones. */
export const controls = {
  buttons(label, items, onPick, current) {
    const row = h('div', { class: 'ctl-row', role: 'group', 'aria-label': label });
    const btns = items.map(([id, text]) => h('button', { class: 'ctl', 'aria-pressed': id === current, onclick: () => onPick(id) }, text));
    row.append(...btns);
    row.set = (id) => btns.forEach((b, i) => b.setAttribute('aria-pressed', items[i][0] === id));
    return [h('span', { class: 'ctl-label' }, label), row];
  },
  range(label, { min, max, step, value, ticks, format, onInput }) {
    const out = h('output', {}, format(value));
    const r = h('input', { type: 'range', class: 'ctl-slider', min, max, step, value, 'aria-label': label });
    r.addEventListener('input', () => { out.textContent = format(+r.value); onInput(+r.value); });
    const wrap = h('div', { class: 'ctl-range' }, h('span', { class: 'ctl-label' }, label), out, r, ticks ? h('div', { class: 'ctl-ticks' }, ...ticks.map((t) => h('span', {}, t))) : null);
    wrap.set = (v) => { r.value = v; out.textContent = format(v); };
    return wrap;
  },
};
