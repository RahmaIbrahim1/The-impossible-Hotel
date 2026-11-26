import '@fontsource-variable/cormorant-garamond';
import '@fontsource-variable/cormorant-garamond/wght-italic.css';
import '@fontsource-variable/manrope';
import './styles/main.css';
import * as THREE from 'three';
import { Pipeline } from './core/renderer.js';
import { quality, Governor, reducedMotion } from './core/performance.js';
import { Rig, lookQ } from './camera/rig.js';
import { Interaction } from './interaction/interactionManager.js';
import { Director } from './core/director.js';
import { UI } from './ui/overlay.js';
import { suitesSheet, exploreSheet } from './ui/suiteDirectory.js';
import { bookingSheet } from './booking/bookingUI.js';
import { hotelSheet } from './ui/story.js';
import { conciergeSheet } from './hospitality/services.js';
import { Audio } from './audio/sound.js';
import { updateAtmosphere, ATMO } from './environment/atmosphere.js';

const $ = (s) => document.querySelector(s);
const bar = $('#loader-bar'), note = $('#loader-note');
const progress = (k, msg) => { bar.style.width = `${Math.round(k * 100)}%`; if (msg) note.textContent = msg; };
const frame = () => new Promise((r) => { const d = () => { clearTimeout(k); setTimeout(r, 0); }; const k = setTimeout(d, 60); requestAnimationFrame(d); });

async function boot() {
  document.body.classList.add('pre');
  const canvas = $('#scene');
  const ctx = { quality, canvas, rig: new Rig(), audio: new Audio() };
  // the editorial layer works with or without WebGL: reservations must never depend on the 3D
  const ui = (ctx.ui = new UI(ctx));
  ui.register('suites', suitesSheet); ui.register('explore', exploreSheet); ui.register('book', bookingSheet);
  ui.register('hotel', hotelSheet); ui.register('concierge', conciergeSheet);
  let pipeline;
  try { pipeline = new Pipeline(canvas); if (!pipeline.r.capabilities.isWebGL2) throw new Error('WebGL2 unavailable'); } catch (e) { return fatal(e, ctx); }
  const renderer = pipeline.r;
  Object.assign(ctx, { renderer, pipeline });
  progress(0.15, 'Weathering the stone'); await frame();
  updateAtmosphere(0);
  progress(0.3, 'Raising the towers'); await frame();
  const { default: HotelZone } = await import('./environment/world.js');
  const hotel = new HotelZone(ctx);
  ctx.world = new Director(ctx, hotel);
  ctx.input = new Interaction(canvas, ctx.world);
  progress(0.6, 'Filling the cloud sea'); await frame();

  const rig = ctx.rig;
  const resize = () => { const w = innerWidth, h = innerHeight; pipeline.resize(w, h); rig.cam.aspect = w / h; rig.cam.fov = w / h < 1 ? 62 : 48; rig.cam.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();
  const gov = new Governor(resize);
  rig.snap(new THREE.Vector3(-8, 47, 400), lookQ(new THREE.Vector3(-8, 47, 400), new THREE.Vector3(0, 74, 0)));
  try { await renderer.compileAsync(hotel.scene, rig.cam); } catch { /* compiled on first draw */ }
  progress(0.85, 'Lighting the lobby'); await frame();

  ui.refresh(hotel); ctx.audio.zone(hotel);
  // in-page links such as #gravity or #book work after load too
  addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (['book', 'suites', 'hotel', 'concierge', 'explore'].includes(id)) { ctx.leaveArrival(); ui.open(id); }
    else if (id && id !== ctx.world.active.id && ['gravity', 'infinity', 'sky', 'tidal', 'time', 'elevator', 'restaurant', 'spa'].includes(id)) ctx.world.travel(id);
  });

  const snd = $('#sound');
  snd.addEventListener('click', () => { const on = ctx.audio.toggle(); snd.setAttribute('aria-pressed', on); snd.setAttribute('aria-label', on ? 'Sound on. Turn off ambient sound.' : 'Sound off. Turn on ambient sound.'); if (on) ctx.audio.zone(ctx.world.active); });

  // main loop
  const clock = new THREE.Timer(); let t = 0;
  const tick = (dt, draw = true) => {
    t += dt;
    updateAtmosphere(t + 40);
    ctx.input.update(dt);
    const w = ctx.world, a = w.active;
    if (!rig.path && !document.body.classList.contains('sheet-open')) a.camera(rig, ctx.input.input, dt);
    rig.update(dt, ctx.input.pointer);
    w.update(dt, t);
    w.active.update(dt, t, true);
    pipeline.fx.settle = Math.min(1, pipeline.fx.settle + dt * 0.9);
    if (!draw) return;
    w.render();
    pipeline.render(w.active, rig.cam, t);
    ui.update(rig.cam);
    ctx.audio.update();
  };
  const loop = (now) => {
    clock.update(now); const dt = Math.min(clock.getDelta(), 0.1);
    gov.tick(dt); tick(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  progress(1, 'Ready');
  /** Inspection hook for automated testing: advance the simulation without waiting for frames. */
  if (import.meta.env.DEV || new URLSearchParams(location.search).has("debug")) window.__hotel = ctx;
  ctx.step = async (seconds, fps = 30) => { for (let i = 0, n = Math.round(seconds * fps); i < n; i++) { tick(1 / fps, i === n - 1); if (i % 10 === 9) await new Promise((r) => setTimeout(r, 0)); } };

  setTimeout(() => { $('#loader').classList.add('done'); document.body.classList.add('ready'); }, 400);
  const enter = async () => {
    if (hotel.mode !== 'arrival' || hotel.entering) return;
    $('#arrival').classList.add('gone'); document.body.classList.remove('pre'); document.body.classList.add('arriving');
    ctx.world.travelling = true;
    await hotel.enterHotel();
    ctx.world.travelling = false; document.body.classList.remove('arriving'); ui.refresh(hotel);
    ctx.world.get('gravity'); // start warming the nearest doors
  };
  /** Leaving the opening view by any route other than the arrival flight (menu, deep link). */
  ctx.leaveArrival = () => { if ($('#arrival').classList.contains('gone')) return; $('#arrival').classList.add('gone'); document.body.classList.remove('pre'); };
  $('#enter').addEventListener('click', enter);
  canvas.addEventListener('keydown', (e) => { if (e.key === 'Enter' && hotel.mode === 'arrival') enter(); });

  // deep link: #gravity, #book …
  const hash = location.hash.slice(1);
  if (hash) {
    const sheets = ['book', 'suites', 'hotel', 'concierge', 'explore'];
    if (sheets.includes(hash)) setTimeout(() => { ctx.leaveArrival(); ui.open(hash); }, 1200);
    else if (['gravity', 'infinity', 'sky', 'tidal', 'time', 'elevator', 'restaurant', 'spa'].includes(hash)) {
      setTimeout(() => ctx.world.travel(hash), 900);
    }
  }
  if (reducedMotion) ui.toast('Reduced motion is on: camera moves are shortened.');
  void ATMO;
}

/** No WebGL: keep the house open in print. */
function fatal(e, ctx) {
  console.warn('3D unavailable:', e);
  $('#loader').classList.add('done'); $('#arrival').classList.add('gone');
  document.body.classList.remove('pre'); document.body.classList.add('tone-light', 'no-webgl');
  ctx.world = { travelling: false, active: { id: 'hotel' }, travel: () => ctx.ui.toast('The spaces need WebGL; the suites and reservations are all here.') };
  ctx.ui.open('suites');
  ctx.ui.toast('This device could not start the 3D house. Suites, reservations and the concierge remain available.');
}

boot();
