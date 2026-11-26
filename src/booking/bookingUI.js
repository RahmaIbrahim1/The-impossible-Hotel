import { h } from '../ui/overlay.js';
import { SUITES, suiteById, POLICY } from './bookingData.js';
import { BookingService } from './bookingService.js';
import { occupiedNights } from './availability.js';
import { money } from './pricing.js';
import { today, addDays, parse, fmt, monthName, nightsBetween } from './dates.js';
import { PALETTES } from '../ui/suiteDirectory.js';

export const service = new BookingService();
const STEPS = ['Dates & guests', 'Suite', 'Details', 'Confirmed'];

/** Reservation flow. All rules live in the service; this file only presents them. */
export function bookingSheet(arg = {}, ui) {
  const st = { step: 0, checkIn: null, checkOut: null, guests: 2, suiteId: arg.suiteId ?? null, results: null, guest: { name: '', email: '', phone: '', requests: '' }, month: null, occ: new Set(), res: [] };
  const root = h('div');
  const tabs = h('div', { class: 'tabs', role: 'tablist' },
    h('button', { role: 'tab', 'aria-selected': 'true', onclick: () => { sel(0); render(); } }, 'Reserve a suite'),
    h('button', { role: 'tab', 'aria-selected': 'false', onclick: () => { sel(1); renderFind(); } }, 'Your reservations'));
  const sel = (i) => [...tabs.children].forEach((b, j) => b.setAttribute('aria-selected', i === j));
  const view = h('div', { 'aria-live': 'polite' });
  root.append(tabs, view);
  if (arg.find) { sel(1); queueMicrotask(renderFind); }

  const t0 = today();
  st.month = (() => { const d = parse(t0); return [d.getUTCFullYear(), d.getUTCMonth()]; })();
  service.reservations().then((r) => { st.res = r; shade(); if (!arg.find && st.step === 0) render(); });
  const shade = () => { st.occ = st.suiteId ? occupiedNights(st.res, st.suiteId) : occupiedNights(st.res, null, SUITES); };

  const stepper = () => h('ol', { class: 'steps' }, ...STEPS.map((s, i) => h('li', { 'aria-current': i === st.step ? 'step' : null, class: i < st.step ? 'done' : '' }, s)));

  function calendar() {
    const [y, m] = st.month;
    const month = (yy, mm) => {
      const first = new Date(Date.UTC(yy, mm, 1)), days = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate(), off = (first.getUTCDay() + 6) % 7;
      const grid = h('div', { class: 'cal__grid', role: 'grid' }, ...['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => h('span', { class: 'cal__dow' }, d)));
      for (let i = 0; i < off; i++) grid.append(h('span'));
      for (let d = 1; d <= days; d++) {
        const iso = `${yy}-${String(mm + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const past = iso < t0, beyond = iso > addDays(t0, POLICY.horizonDays);
        const inR = st.checkIn && st.checkOut && iso > st.checkIn && iso < st.checkOut;
        const edge = iso === st.checkIn || iso === st.checkOut;
        const full = st.occ.has(iso);
        const b = h('button', { class: `day${inR ? ' in-range' : ''}${edge ? ' edge' : ''}${full && !past ? ' full' : ''}${iso === t0 ? ' today' : ''}`, disabled: past || beyond, 'aria-label': `${fmt(iso, true)}${full ? ', fully reserved' : ''}${edge ? ', selected' : ''}`, 'aria-pressed': edge, onclick: () => pick(iso) }, String(d));
        grid.append(b);
      }
      return h('div', { class: 'cal__month' }, h('h4', {}, monthName(yy, mm)), grid);
    };
    const n = m === 11 ? [y + 1, 0] : [y, m + 1];
    const atStart = st.month[0] === parse(t0).getUTCFullYear() && st.month[1] === parse(t0).getUTCMonth();
    return h('div', { class: 'cal' },
      h('div', { class: 'cal__head' },
        h('button', { class: 'cal__nav', 'aria-label': 'Previous month', disabled: atStart, onclick: () => { st.month = m === 0 ? [y - 1, 11] : [y, m - 1]; render(); } }, '←'),
        h('span', { class: 'label', style: 'color:var(--taupe)' }, st.checkIn && !st.checkOut ? 'Now choose departure' : 'Choose arrival'),
        h('button', { class: 'cal__nav', 'aria-label': 'Next month', onclick: () => { st.month = n; render(); } }, '→')),
      h('div', { class: 'cal__months' }, month(y, m), month(...n)),
      h('p', { class: 'cal__legend' }, h('span', {}, st.suiteId ? `Nights ${suiteById(st.suiteId).short} is reserved` : 'Nights the whole house is reserved')));
  }
  function pick(iso) {
    if (!st.checkIn || st.checkOut || iso <= st.checkIn) { st.checkIn = iso; st.checkOut = null; }
    else st.checkOut = iso;
    render();
  }
  const errList = (errs) => h('ul', { class: 'errors', role: 'alert' }, ...errs.map((e) => h('li', {}, e.message)));

  function stepStay() {
    const errs = h('div');
    const guests = h('output', {}, `${st.guests} ${st.guests === 1 ? 'guest' : 'guests'}`);
    const set = (d) => { st.guests = Math.min(POLICY.maxGuests, Math.max(1, st.guests + d)); guests.textContent = `${st.guests} ${st.guests === 1 ? 'guest' : 'guests'}`; };
    const suitePick = h('select', { 'aria-label': 'Suite', onchange: (e) => { st.suiteId = e.target.value || null; shade(); render(); } },
      h('option', { value: '' }, 'Any suite'), ...SUITES.map((s) => h('option', { value: s.id, selected: s.id === st.suiteId }, `${s.num} · ${s.short}`)));
    const n = st.checkIn && st.checkOut ? nightsBetween(st.checkIn, st.checkOut) : 0;
    const go = h('button', { class: 'btn btn--wide', disabled: !(st.checkIn && st.checkOut), onclick: async () => {
      go.disabled = true; go.textContent = 'Searching';
      const r = await service.search({ checkIn: st.checkIn, checkOut: st.checkOut, guests: st.guests });
      if (!r.ok) { errs.replaceChildren(errList(r.errors)); go.disabled = false; go.textContent = 'Search availability'; return; }
      st.results = r.results; st.step = 1; if (st.suiteId && !r.results.find((x) => x.suite.id === st.suiteId)?.available) st.suiteId = null; render();
    } }, 'Search availability');
    return h('div', { class: 'bk' }, calendar(),
      h('aside', { class: 'summary' },
        h('dl', {}, h('dt', {}, 'Arrival'), h('dd', {}, st.checkIn ? fmt(st.checkIn, true) : '—'), h('dt', {}, 'Departure'), h('dd', {}, st.checkOut ? fmt(st.checkOut, true) : '—'), h('dt', {}, 'Nights'), h('dd', {}, n || '—')),
        h('div', { class: 'field' }, h('label', {}, 'Guests'), h('div', { class: 'stepper' }, h('button', { 'aria-label': 'Fewer guests', onclick: () => set(-1) }, '−'), guests, h('button', { 'aria-label': 'More guests', onclick: () => set(1) }, '+'))),
        h('div', { class: 'field' }, h('label', {}, 'Suite'), suitePick),
        errs, go,
        h('p', { class: 'notice' }, 'Arrival from 15:00 by threshold. Departure by noon, though in the Time Suite this is negotiable.')));
  }

  function stepSuites() {
    const list = h('ul', { class: 'results' }, ...st.results.map((r) => {
      const s = r.suite, chosen = st.suiteId === s.id;
      const bar = h('span', { class: 'result__bar' }); bar.style.background = PALETTES[s.id][1];
      return h('li', { class: `result${r.available ? '' : ' unavailable'}${chosen ? ' selected' : ''}` }, bar,
        h('div', {}, h('span', { class: 'label', style: 'color:var(--taupe)' }, `Suite ${s.num} · sleeps ${s.capacity} · ${s.size} m²`), h('h4', {}, s.name), h('p', {}, r.available ? s.law : r.reason)),
        h('div', { class: 'result__price' }, h('strong', {}, money(s.price)), h('small', {}, `per night · ${money(r.quote.total)} total`),
          r.available ? h('button', { class: chosen ? 'btn' : 'btn btn--ghost', onclick: () => { st.suiteId = s.id; render(); } }, chosen ? 'Selected' : 'Select') : null));
    }));
    const avail = st.results.filter((r) => r.available);
    const row = (label, f) => h('tr', {}, h('th', { scope: 'row' }, label), ...avail.map((r) => h('td', {}, f(r.suite, r))));
    const compare = avail.length > 1 ? h('div', { class: 'compare-wrap' }, h('table', { class: 'compare' }, h('caption', {}, 'Compare what is open'),
      h('thead', {}, h('tr', {}, h('th', {}), ...avail.map((r) => h('th', { scope: 'col' }, r.suite.short)))),
      h('tbody', {}, row('The law', (s) => s.law), row('Bed', (s) => s.bed), row('Size', (s) => `${s.size} m²`), row('Sleeps', (s) => s.capacity), row('View', (s) => s.view), row('Includes', (s) => s.amenities.slice(0, 3).join(' · ')), row('Stay total', (_, r) => money(r.quote.total))))) : null;
    const s = st.suiteId && suiteById(st.suiteId);
    return h('div', {},
      h('p', { class: 'label', style: 'color:var(--taupe);margin:0 0 16px' }, `${fmt(st.checkIn)} — ${fmt(st.checkOut)} · ${st.guests} ${st.guests === 1 ? 'guest' : 'guests'}`),
      avail.length ? null : h('p', { class: 'errors' }, 'Nothing is open for those dates and guests. Try other nights.'),
      list, compare,
      s ? h('section', { style: 'margin-top:40px' }, h('h3', { style: 'font:300 30px/1 var(--serif);margin:0 0 12px' }, `In the ${s.short} Suite`), h('ul', { class: 'requests' }, ...s.amenities.map((a) => h('li', {}, a)))) : null,
      h('div', { style: 'display:flex;gap:16px;margin-top:36px;flex-wrap:wrap' },
        h('button', { class: 'btn btn--ghost', onclick: () => { st.step = 0; render(); } }, 'Change dates'),
        h('button', { class: 'btn', disabled: !s, onclick: () => { st.step = 2; render(); } }, s ? `Continue with ${s.short}` : 'Select a suite'),
        s ? h('button', { class: 'link link--arrow', 'data-go': s.id }, 'See it first') : null));
  }

  function priceBlock(q) {
    return h('dl', {}, h('dt', {}, `${money(q.pricePerNight)} × ${q.nights}`), h('dd', {}, money(q.subtotal)), h('dt', {}, POLICY.feeLabel), h('dd', {}, money(q.fees)), h('dt', {}, POLICY.taxLabel), h('dd', {}, money(q.taxes)), h('dt', { style: 'color:var(--ink)' }, 'Total'), h('dd', { style: 'font-size:24px' }, money(q.total)));
  }

  function stepDetails() {
    const s = suiteById(st.suiteId), q = service.quote(s.id, st.checkIn, st.checkOut), errs = h('div');
    const f = (name, label, type = 'text', auto = '') => {
      const inp = h(type === 'area' ? 'textarea' : 'input', { id: 'g-' + name, name, type: type === 'area' ? null : type, autocomplete: auto || null, value: type === 'area' ? null : st.guest[name], 'aria-describedby': 'e-' + name, oninput: (e) => (st.guest[name] = e.target.value) });
      if (type === 'area') inp.value = st.guest[name];
      return h('div', { class: `field${type === 'area' ? ' span' : ''}`, 'data-f': name }, h('label', { for: 'g-' + name }, label), inp, h('span', { class: 'err', id: 'e-' + name }));
    };
    const form = h('form', { class: 'form form--2', novalidate: true },
      f('name', 'Full name', 'text', 'name'), f('email', 'Email', 'email', 'email'), f('phone', 'Phone', 'tel', 'tel'), h('div'), f('requests', 'Anything we should prepare (optional)', 'area'));
    const submit = h('button', { class: 'btn btn--wide', type: 'submit' }, `Reserve · ${money(q.total)}`);
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); submit.disabled = true; submit.textContent = 'Reserving';
      form.querySelectorAll('.field').forEach((x) => { x.removeAttribute('aria-invalid'); x.querySelector('.err').textContent = ''; });
      const r = await service.reserve({ suiteId: s.id, checkIn: st.checkIn, checkOut: st.checkOut, guests: st.guests, guest: st.guest });
      if (!r.ok) {
        let first;
        for (const er of r.errors) { const fe = form.querySelector(`[data-f="${er.field}"]`); if (fe) { fe.setAttribute('aria-invalid', 'true'); fe.querySelector('.err').textContent = er.message; first ??= fe.querySelector('input,textarea'); } }
        errs.replaceChildren(errList(r.errors.filter((x) => !form.querySelector(`[data-f="${x.field}"]`))));
        first?.focus(); submit.disabled = false; submit.textContent = `Reserve · ${money(q.total)}`; return;
      }
      st.reservation = r.reservation; st.step = 3; render(); ui.ctx.audio?.cue('chime');
    });
    form.append(h('div', { class: 'span' }, errs), h('p', { class: 'notice span' }, 'This is a demonstration. No payment is taken and no hotel receives this request; the reservation is kept only in this browser.'), h('div', { class: 'span' }, submit));
    return h('div', { class: 'bk' }, form,
      h('aside', { class: 'summary' }, h('span', { class: 'label', style: 'color:var(--taupe)' }, `Suite ${s.num}`), h('h4', { style: 'font:300 30px/1 var(--serif);margin:0' }, s.name),
        h('p', { style: 'margin:0;color:#5b544b' }, `${fmt(st.checkIn, true)} — ${fmt(st.checkOut, true)}`, h('br'), `${q.nights} ${q.nights === 1 ? 'night' : 'nights'} · ${st.guests} ${st.guests === 1 ? 'guest' : 'guests'}`),
        priceBlock(q), h('button', { class: 'link', onclick: () => { st.step = 1; render(); } }, 'Change suite')));
  }

  function ticket(r) {
    const cell = (k, v) => h('div', {}, h('dt', {}, k), h('dd', {}, v));
    return h('dl', { class: 'ticket' }, cell('Suite', r.suiteName), cell('Guest', r.guestName), cell('Guests', String(r.guests)), cell('Arrival', fmt(r.checkIn, true)), cell('Departure', fmt(r.checkOut, true)), cell('Nights', String(r.nights)),
      cell('Room', money(r.subtotal)), cell('Fee & taxes', money(r.fees + r.taxes)), cell('Total', money(r.total)), cell('Status', h('span', { class: 'status' }, r.status === 'confirmed' ? 'Confirmed · demo' : r.status)), cell('Email', r.email), cell('Reserved', new Date(r.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })));
  }
  function stepDone() {
    const r = st.reservation;
    return h('div', { class: 'confirm' },
      h('span', { 'aria-hidden': 'true', html: '<svg class="mark" viewBox="0 0 64 64"><use href="#mark"/></svg>' }),
      h('div', {}, h('p', { class: 'label', style: 'color:var(--taupe);margin:0 0 14px' }, 'Your reservation'), h('h3', {}, 'We will be expecting you.')),
      h('p', { class: 'confirm__ref', 'aria-label': 'Booking reference ' + r.reference.split('').join(' ') }, r.reference),
      ticket(r),
      h('p', { class: 'notice', style: 'text-align:left' }, 'Demonstration only: nothing was charged and no hotel was contacted. Keep the reference to view this reservation again in this browser.'),
      h('div', { style: 'display:flex;gap:16px;justify-content:center;flex-wrap:wrap' },
        h('button', { class: 'btn', 'data-go': r.suiteId }, 'Visit your suite'),
        h('button', { class: 'btn btn--ghost', onclick: () => { sel(1); renderFind(r.reference); } }, 'View reservations')));
  }

  function render() {
    shade();
    const body = [stepStay, stepSuites, stepDetails, stepDone][st.step]();
    view.replaceChildren(st.step < 3 ? stepper() : '', body);
    view.closest('.sheet__body')?.scrollTo({ top: 0 });
  }
  async function renderFind(prefill = '') {
    const out = h('div', { 'aria-live': 'polite' });
    const inp = h('input', { id: 'find-ref', placeholder: 'IH-XXXXXX', value: prefill, autocomplete: 'off', style: 'text-transform:uppercase;letter-spacing:.12em' });
    const form = h('form', { class: 'form', style: 'max-width:420px' }, h('div', { class: 'field' }, h('label', { for: 'find-ref' }, 'Booking reference'), inp), h('button', { class: 'btn' }, 'Find reservation'));
    const show = async (ref) => { const r = await service.find(ref); out.replaceChildren(r ? h('div', { style: 'margin-top:32px' }, h('p', { class: 'confirm__ref' }, r.reference), ticket(r)) : h('p', { class: 'errors', style: 'margin-top:20px' }, 'No reservation with that reference in this browser.')); };
    form.addEventListener('submit', (e) => { e.preventDefault(); show(inp.value); });
    const mine = await service.mine();
    const list = mine.length ? h('ul', { class: 'requests' }, ...mine.map((r) => h('li', {}, h('span', {}, `${r.reference} · ${r.suiteName}`), h('button', { class: 'link', onclick: () => { inp.value = r.reference; show(r.reference); } }, `${fmt(r.checkIn)} →`)))) : h('p', { class: 'notice' }, 'No reservations made in this browser yet.');
    view.replaceChildren(h('div', { class: 'cols' }, h('div', {}, form, out), h('div', {}, h('p', { class: 'label', style: 'color:var(--taupe)' }, 'Made in this browser'), list)));
    if (prefill) show(prefill);
  }
  if (!arg.find) render();
  return { title: 'Reservations', kicker: 'Reserve a different reality', body: root, size: 'wide' };
}
