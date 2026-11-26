import { h } from './overlay.js';
import { SUITES } from '../booking/bookingData.js';
import { PALETTES } from './suiteDirectory.js';
import { restaurantSection, spaSection } from '../hospitality/services.js';

const P = (t, cls) => h('p', cls ? { class: cls } : {}, t);

/** The house, in prose. Kept short; the building does most of the talking. */
function story() {
  const plate = h('div', { class: 'plate', 'aria-hidden': 'true' }, ...SUITES.map((s) => { const d = h('div', {}, s.short); d.style.background = `linear-gradient(180deg, ${PALETTES[s.id][0]}, ${PALETTES[s.id][1]} 70%, ${PALETTES[s.id][2]})`; if (s.id === 'sky' || s.id === 'gravity') d.style.color = '#2b2824'; return d; }));
  return h('article', { class: 'essay' },
    h('span', { class: 'num' }, 'I'), h('h3', {}, 'Why it exists'),
    P('Every hotel sells a view of somewhere. This one sells a view of something: the idea that the rules a room obeys are a design decision, and could have been decided otherwise.', 'lede'),
    P('The building was drawn first as an exercise. Two slabs, a lintel, a stepped tower rising toward a stepped tower that hangs. The towers were meant to meet. In every drawing they stopped a few metres short, and the gap became the reason for the rest.'),
    h('span', { class: 'num' }, 'II'), h('h3', {}, 'The architecture'),
    P('It is built from ordinary materials: limestone, travertine, board-marked concrete, bronze, walnut. Nothing is decorated to look strange. The strangeness is in the arrangement, and the arrangement is consistent. Stairs are always the right height. Handrails are always where your hand goes. It is only the direction that varies.'),
    P('There is no ground. The building stands on nothing and nothing has fallen. Below the cloud sea there is more cloud. We have stopped measuring.'),
    h('span', { class: 'num' }, 'III'), h('h3', {}, 'On reality'),
    P('We do not claim the hotel is unreal. It is quite real, in the sense that you can sleep in it, and the sheets are good. What it declines is the assumption that a floor must be beneath you, that a mirror must agree with you, that water goes down and time goes forward.'),
    P('Guests describe the first night as disorienting and the second as the best sleep of their lives. We take both as compliments.'),
    h('span', { class: 'num' }, 'IV'), h('h3', {}, 'Five rooms'),
    P('Each suite keeps a single law of its own and keeps it precisely. Gravity chooses a direction. Infinity does not end. Sky is not supported. Tidal lets water decide. Time is set by hand. Everything else about them is simply a very good room.'),
    plate,
    h('span', { class: 'num' }, 'V'), h('h3', {}, 'Staying'),
    P('Arrival is by threshold; a door opens where you are and you walk through it. The house has eighteen staff and five rooms, which is the right ratio. Breakfast is served until you ask for lunch. Checkout is at noon, except in the Time Suite, where noon is a matter of opinion.'),
    P('Nothing here is where it should be. Everything is where it was meant to be.', 'lede'),
    h('div', { style: 'display:flex;gap:24px;flex-wrap:wrap;margin-top:40px' }, h('button', { class: 'btn', 'data-open': 'book' }, 'Reserve a suite'), h('button', { class: 'link link--arrow', 'data-open': 'suites' }, 'The suites')));
}

export function hotelSheet(arg = {}) {
  const tabs = [['story', 'The house', story], ['dining', 'Meridian', restaurantSection], ['spa', 'The Still', spaSection]];
  const view = h('div');
  const bar = h('div', { class: 'tabs', role: 'tablist' });
  const show = (id) => { const t = tabs.find((x) => x[0] === id) ?? tabs[0]; [...bar.children].forEach((b, i) => b.setAttribute('aria-selected', tabs[i][0] === t[0])); view.replaceChildren(t[2]()); view.closest('.sheet__body')?.scrollTo({ top: 0 }); };
  bar.append(...tabs.map(([id, label]) => h('button', { role: 'tab', onclick: () => show(id) }, label)));
  show(arg.tab ?? 'story');
  return { title: 'The Hotel', kicker: 'A house outside the laws of reality', size: 'wide', body: h('div', {}, bar, view) };
}
