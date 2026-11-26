import { h } from './overlay.js';
import { SUITES } from '../booking/bookingData.js';
import { money } from '../booking/pricing.js';

export const PALETTES = {
  gravity: ['#e6dccb', '#c9b89c', '#8b6942'], infinity: ['#2a2826', '#5d5a55', '#a49a8c'], sky: ['#dfe7ec', '#f3f0ea', '#a9bccb'],
  tidal: ['#1d3a30', '#3f6b61', '#9fc3bb'], time: ['#5a3b24', '#e2d4bd', '#b9773e'],
};
const swatch = (id) => h('span', { class: 'entry__swatch', 'aria-hidden': 'true' }, ...PALETTES[id].map((c) => { const i = h('i'); i.style.background = c; return i; }));

/** The suite directory: every room on one page, each with a way in and a way to book. */
export function suitesSheet(_, ui) {
  const list = h('ol', { class: 'index' }, ...SUITES.map((s) => h('li', {},
    h('article', { class: 'entry' },
      h('span', { class: 'entry__num' }, s.num),
      h('h3', { class: 'entry__name' }, s.short),
      h('p', { class: 'entry__price' }, money(s.price), h('small', {}, 'per night')),
      h('p', { class: 'entry__law' }, s.law),
      h('p', { class: 'entry__line' }, s.line),
      h('div', { class: 'entry__meta label' }, h('span', {}, `Sleeps ${s.capacity}`), h('span', {}, `${s.size} m²`), h('span', {}, s.bed), swatch(s.id)),
      h('div', { class: 'entry__go' },
        h('button', { class: 'link link--arrow', 'data-go': s.id }, 'Enter the suite'),
        h('button', { class: 'link', onclick: () => ui.open('book', { suiteId: s.id }) }, 'Check dates'))))));
  return { title: 'Five suites', kicker: 'Suite directory · five realities', body: h('div', {}, list, h('p', { class: 'notice', style: 'margin-top:32px' }, 'Rates are per night before the threshold fee and taxes. Each suite exists once; when it is taken, it is taken.')) };
}

const PLACES = [
  ['hotel', '—', 'The Grand Lobby', 'The atrium, the turning stair, the five doors.'],
  ['gravity', '01', 'The Gravity Suite', 'Any surface may be the floor.'],
  ['infinity', '02', 'The Infinity Suite', 'A room that does not end.'],
  ['sky', '03', 'The Sky Suite', 'Hung outside the building, over the clouds.'],
  ['tidal', '04', 'The Tidal Suite', 'Water that keeps its own rules.'],
  ['time', '05', 'The Time Suite', 'Set the hour, and the room follows.'],
  ['elevator', '—', 'The Lift', 'It goes up, sideways, and elsewhere.'],
  ['restaurant', '—', 'Meridian', 'The dining room under the lintel.'],
  ['spa', '—', 'The Still', 'Thermal pools that float.'],
];
export function exploreSheet(_, ui) {
  const here = ui.ctx.world.active.id;
  const list = h('ol', { class: 'index' }, ...PLACES.map(([id, n, name, line]) => h('li', {},
    h('div', { class: 'entry' }, h('span', { class: 'entry__num' }, n), h('h3', { class: 'entry__name' }, name),
      h('p', { class: 'entry__law' }, line),
      h('div', { class: 'entry__go' }, id === here ? h('span', { class: 'label', style: 'color:var(--taupe)' }, 'You are here') : h('button', { class: 'link link--arrow', 'data-go': id }, 'Go there'))))));
  return { title: 'Explore', kicker: 'Every space in the house', body: h('div', {}, h('p', { class: 'notice', style: 'margin-bottom:24px' }, 'Choosing a place opens a threshold in front of you. You walk through it; nothing is skipped.'), list) };
}
