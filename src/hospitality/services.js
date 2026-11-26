import { h } from '../ui/overlay.js';
import { today, addDays, fmt, parse } from '../booking/dates.js';
import { money } from '../booking/pricing.js';

/** Demo request desk for dining, spa and concierge. Same adapter idea as the booking service. */
export class ServiceDesk {
  constructor(key = 'impossible-hotel.requests') { this.key = key; }
  all() { try { return JSON.parse(localStorage.getItem(this.key) ?? '[]'); } catch { return this.mem ?? []; } }
  add(kind, data) {
    const r = { id: kind.slice(0, 2).toUpperCase() + '-' + Math.random().toString(36).slice(2, 7).toUpperCase(), kind, ...data, status: 'received', createdAt: new Date().toISOString() };
    const all = [...this.all(), r]; this.mem = all;
    try { localStorage.setItem(this.key, JSON.stringify(all)); } catch { /* memory only */ }
    return r;
  }
}
export const desk = new ServiceDesk();

const field = (id, label, input) => h('div', { class: 'field', 'data-f': id }, h('label', { for: id }, label), input, h('span', { class: 'err' }));
const chips = (name, opts, value, on) => {
  const row = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': name });
  const bs = opts.map((o) => h('button', { type: 'button', class: 'chip', role: 'radio', 'aria-checked': o === value, 'aria-pressed': o === value, onclick: () => { bs.forEach((b) => { b.setAttribute('aria-pressed', b === bb(o)); b.setAttribute('aria-checked', b === bb(o)); }); on(o); } }, o));
  const bb = (o) => bs[opts.indexOf(o)];
  row.append(...bs); return row;
};
const fail = (form, id, msg) => { const f = form.querySelector(`[data-f="${id}"]`); f.setAttribute('aria-invalid', 'true'); f.querySelector('.err').textContent = msg; return false; };
const clear = (form) => form.querySelectorAll('.field').forEach((f) => { f.removeAttribute('aria-invalid'); f.querySelector('.err').textContent = ''; });
const dateInput = (id, v) => h('input', { id, type: 'date', min: today(), max: addDays(today(), 180), value: v });

export const MENU = [
  ['Cloud', 'Smoked butter whipped until it holds no weight; rye cracker baked against the oven ceiling', 34],
  ['Langoustine, inverted', 'Raw tail, set brown butter, a sauce poured upward through a glass funnel', 68],
  ['Garden at four hours', 'One plate served twice: the same vegetables at noon and at dusk', 52],
  ['Turbot on limestone', 'Cooked on a heated slab cut from the lintel; brown shrimp, sea fennel', 92],
  ['Lamb, two gravities', 'Saddle roasted on its side; jus reduced in a pan turned over halfway', 88],
  ['The last course first', 'Burnt honey, cream, a crumb of oats. Served when you sit down', 28],
];
export const TREATMENTS = [
  ['Floating Hour', 'Sixty minutes in a pool hung above the floor, suspended in warm mineral water', 60, 240],
  ['Stone Weight', 'Heated travertine placed along the spine, then slowly removed in reverse order', 75, 280],
  ['Cloud Steam', 'A hammam fed by the cloud sea outside; eucalyptus, cold rain at the end', 45, 190],
  ['Slow Water Massage', 'Deep tissue under a fall of water moving at a quarter of its usual speed', 90, 340],
  ['The Long Rest', 'A sleep ritual in a dark room with no clocks. You leave when you wake', 120, 420],
];

export function restaurantSection() {
  const st = { date: addDays(today(), 1), time: '20:00', party: 2 };
  const out = h('div', { 'aria-live': 'polite' });
  const form = h('form', { class: 'form', novalidate: true },
    field('r-date', 'Date', dateInput('r-date', st.date)),
    h('div', { class: 'field' }, h('label', {}, 'Seating'), chips('Seating', ['18:30', '19:15', '20:00', '20:45', '21:30'], st.time, (v) => (st.time = v))),
    h('div', { class: 'field' }, h('label', {}, 'Guests'), chips('Party size', ['1', '2', '3', '4', '6'], '2', (v) => (st.party = +v))),
    field('r-name', 'Name for the table', h('input', { id: 'r-name', autocomplete: 'name' })),
    field('r-note', 'Allergies or occasion', h('input', { id: 'r-note' })),
    h('button', { class: 'btn' }, 'Request a table'));
  form.addEventListener('submit', (e) => {
    e.preventDefault(); clear(form);
    const d = form.querySelector('#r-date').value, n = form.querySelector('#r-name').value.trim();
    let ok = true;
    if (!parse(d) || d < today()) ok = fail(form, 'r-date', 'Choose a date from today.');
    if (n.length < 2) ok = fail(form, 'r-name', 'Who should we seat?');
    if (!ok) return;
    const r = desk.add('dining', { date: d, time: st.time, party: st.party, name: n, note: form.querySelector('#r-note').value.trim() });
    out.replaceChildren(h('p', { class: 'notice', style: 'margin-top:20px' }, `Request ${r.id}: a table for ${st.party} on ${fmt(d, true)} at ${st.time}. Demonstration only; no restaurant receives this.`));
  });
  return h('div', { class: 'cols' },
    h('div', { class: 'essay' }, h('span', { class: 'num' }, 'Dining'), h('h3', {}, 'Meridian'),
      h('p', { class: 'lede' }, 'The dining room is set inside the lintel that joins the two towers, two hundred metres up, with the cloud sea on both sides and a second room laid upside down on the ceiling.'),
      h('p', {}, 'One long table, eighteen seats, and a kitchen that treats the direction of gravity as an ingredient. The menu follows what the clouds are doing.'),
      h('ul', { class: 'menu' }, ...MENU.map(([a, b, p]) => h('li', {}, h('b', {}, a), h('em', {}, money(p)), h('span', {}, b)))),
      h('button', { class: 'link link--arrow', 'data-go': 'restaurant' }, 'Visit Meridian')),
    h('div', {}, h('p', { class: 'label', style: 'color:var(--taupe)' }, 'Reserve a table'), form, out));
}

export function spaSection() {
  const st = { t: TREATMENTS[0][0], time: '10:00' };
  const out = h('div', { 'aria-live': 'polite' });
  const list = h('ul', { class: 'menu' }, ...TREATMENTS.map(([a, b, m, p]) => h('li', {}, h('b', {}, a), h('em', {}, money(p)), h('span', {}, `${b}. ${m} minutes.`))));
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'field' }, h('label', {}, 'Treatment'), chips('Treatment', TREATMENTS.map((t) => t[0]), st.t, (v) => (st.t = v))),
    field('s-date', 'Date', dateInput('s-date', addDays(today(), 1))),
    h('div', { class: 'field' }, h('label', {}, 'Time'), chips('Time', ['08:00', '10:00', '12:30', '15:00', '17:30'], st.time, (v) => (st.time = v))),
    field('s-name', 'Name', h('input', { id: 's-name', autocomplete: 'name' })),
    h('button', { class: 'btn' }, 'Book treatment'));
  form.addEventListener('submit', (e) => {
    e.preventDefault(); clear(form);
    const d = form.querySelector('#s-date').value, n = form.querySelector('#s-name').value.trim(); let ok = true;
    if (!parse(d) || d < today()) ok = fail(form, 's-date', 'Choose a date from today.');
    if (n.length < 2) ok = fail(form, 's-name', 'Please give a name.');
    if (!ok) return;
    const r = desk.add('spa', { treatment: st.t, date: d, time: st.time, name: n });
    out.replaceChildren(h('p', { class: 'notice', style: 'margin-top:20px' }, `Request ${r.id}: ${st.t}, ${fmt(d, true)} at ${st.time}. Demonstration only.`));
  });
  return h('div', { class: 'cols' },
    h('div', { class: 'essay' }, h('span', { class: 'num' }, 'Wellness'), h('h3', {}, 'The Still'),
      h('p', { class: 'lede' }, 'Seven thermal pools, stacked in the air inside a travertine drum. Each sits a little above the last; the water does not seem to mind.'),
      h('p', {}, 'Temperatures run from 14 to 41 degrees. Bathing is unhurried and largely silent. The oculus is open to the weather.'),
      list, h('button', { class: 'link link--arrow', 'data-go': 'spa' }, 'Visit The Still')),
    h('div', {}, h('p', { class: 'label', style: 'color:var(--taupe)' }, 'Book a treatment'), form, out));
}

const REQUESTS = [
  ['Transport', 'Arrange arrival or departure by threshold, at any hour.'],
  ['Room service', 'Order to your suite; in Gravity, say which surface.'],
  ['Spa', 'Schedule a treatment at The Still.'],
  ['Wake-up call', 'Choose the hour. In the Time Suite, choose the day too.'],
  ['Room setup', 'Flowers, a second desk, a piano, the bed on another wall.'],
  ['An experience', 'A walk on the lintel, the inverted lobby after dark, the cloud sea at dawn.'],
];
export function conciergeSheet() {
  const st = { type: REQUESTS[0][0] };
  const out = h('div', { 'aria-live': 'polite' });
  const log = h('ul', { class: 'requests' });
  const paint = () => { const all = desk.all().filter((r) => r.kind === 'concierge').slice(-6).reverse(); log.replaceChildren(...(all.length ? all.map((r) => h('li', {}, h('span', {}, `${r.id} · ${r.type}`), h('span', { class: 'status' }, 'Received'))) : [h('li', {}, h('span', { style: 'color:var(--taupe)' }, 'No requests yet.'))])); };
  paint();
  const help = h('p', { class: 'notice' }, REQUESTS[0][1]);
  const form = h('form', { class: 'form form--2', novalidate: true },
    h('div', { class: 'field span' }, h('label', {}, 'What can we arrange'), chips('Request type', REQUESTS.map((r) => r[0]), st.type, (v) => { st.type = v; help.textContent = REQUESTS.find((r) => r[0] === v)[1]; })),
    h('div', { class: 'span' }, help),
    field('c-when', 'When', h('input', { id: 'c-when', type: 'datetime-local', min: today() + 'T00:00' })),
    field('c-where', 'Suite or reference (optional)', h('input', { id: 'c-where' })),
    h('div', { class: 'span' }, field('c-detail', 'Details', h('textarea', { id: 'c-detail', maxlength: 600 }))),
    field('c-name', 'Your name', h('input', { id: 'c-name', autocomplete: 'name' })),
    field('c-contact', 'Email or phone', h('input', { id: 'c-contact', autocomplete: 'email' })),
    h('div', { class: 'span' }, h('button', { class: 'btn' }, 'Send to the concierge')));
  form.addEventListener('submit', (e) => {
    e.preventDefault(); clear(form);
    const v = (id) => form.querySelector('#' + id).value.trim(); let ok = true;
    if (!v('c-when')) ok = fail(form, 'c-when', 'When should this happen?');
    else if (v('c-when').slice(0, 10) < today()) ok = fail(form, 'c-when', 'Choose a time from today.');
    if (v('c-detail').length < 4) ok = fail(form, 'c-detail', 'A few words, please.');
    if (v('c-name').length < 2) ok = fail(form, 'c-name', 'Please give a name.');
    if (!/@|\d{6,}/.test(v('c-contact').replace(/\s/g, ''))) ok = fail(form, 'c-contact', 'An email or a phone number.');
    if (!ok) return;
    const r = desk.add('concierge', { type: st.type, when: v('c-when'), where: v('c-where'), detail: v('c-detail'), name: v('c-name'), contact: v('c-contact') });
    out.replaceChildren(h('p', { class: 'notice', style: 'margin-top:16px' }, `${r.id} received: ${st.type.toLowerCase()}. In a real stay the concierge would confirm within the hour. This demonstration sends nothing.`));
    form.reset(); paint();
  });
  return { title: 'Concierge', kicker: 'At the desk, at any hour', size: 'wide', body: h('div', { class: 'cols' },
    h('div', {}, form, out),
    h('div', { class: 'essay' }, h('p', { class: 'lede', style: 'font-size:22px' }, 'Requests are read by a person, not a programme. Write as you would to someone who knows the building.'), h('p', { class: 'label', style: 'color:var(--taupe);margin-top:32px' }, 'Your recent requests'), log)) };
}
