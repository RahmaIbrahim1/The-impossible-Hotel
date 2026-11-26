/** Suite catalogue. Prices are per night in EUR, before taxes and fees. Demo data only. */
export const SUITES = [
  { id: 'gravity', num: '01', name: 'The Gravity Suite', short: 'Gravity', law: 'Gravity has no fixed direction.',
    line: 'Six surfaces, any of them the floor. The bed keeps to its wall; the rest of the room follows you.',
    price: 2400, capacity: 2, size: 64, bed: 'One king bed, wall-mounted', view: 'Interior, all six sides',
    amenities: ['Reorientation on request', 'Cream stone bath on the ceiling', 'Library on the west wall', 'Private butler', 'Breakfast served on any surface'] },
  { id: 'infinity', num: '02', name: 'The Infinity Suite', short: 'Infinity', law: 'The room does not end.',
    line: 'Smoked mirrors that keep their own counsel. Each reflection is a room almost like yours.',
    price: 2900, capacity: 2, size: 48, bed: 'One king bed', view: 'Every direction, recursively',
    amenities: ['Black stone and smoked glass', 'Lit enfilade of nine rooms', 'Doors in some reflections', 'Rain shower', 'Silence'] },
  { id: 'sky', num: '03', name: 'The Sky Suite', short: 'Sky', law: 'Nothing holds it up.',
    line: 'A glass room hung outside the building, with eleven hundred metres of air under the floor.',
    price: 3600, capacity: 3, size: 82, bed: 'One king bed and a daybed', view: 'Clouds, below',
    amenities: ['Transparent floor', 'Freestanding tub at the edge', 'Linen that answers the wind', 'Sunrise service', 'Heated glass'] },
  { id: 'tidal', num: '04', name: 'The Tidal Suite', short: 'Tidal', law: 'Water keeps to its own rules.',
    line: 'A pool on the floor and its twin on the ceiling, joined by a fall of water going the wrong way.',
    price: 3100, capacity: 4, size: 110, bed: 'Two king beds', view: 'Interior water garden',
    amenities: ['Private thermal pool', 'Rising waterfall', 'Green stone hammam', 'Floating lanterns', 'Sunken colonnade at low tide'] },
  { id: 'time', num: '05', name: 'The Time Suite', short: 'Time', law: 'The hour is yours to set.',
    line: 'Walnut and plaster in four lights. Turn the clock and the day, the plant and the furniture go with it.',
    price: 2700, capacity: 2, size: 58, bed: 'One king bed', view: 'East to west, morning to night',
    amenities: ['Bronze clock you can turn', 'Morning, afternoon, evening, night', 'A plant that grows while you watch', 'Writing desk', 'Late checkout, by definition'] },
];
export const suiteById = (id) => SUITES.find((s) => s.id === id);

export const POLICY = {
  currency: 'EUR', taxRate: 0.12, feePerNight: 85, feeLabel: 'Threshold fee', taxLabel: 'Taxes (12%)',
  minNights: 1, maxNights: 21, maxGuests: 4, horizonDays: 540,
};

/**
 * Seeded "already reserved" ranges, relative to today so the demo always has some
 * occupied nights to work around. [suiteId, startOffsetDays, nights]
 */
export const SEED_RESERVATIONS = [
  ['gravity', 3, 4], ['gravity', 19, 6], ['infinity', 0, 2], ['infinity', 9, 5], ['sky', 5, 3], ['sky', 12, 9],
  ['sky', 30, 4], ['tidal', 2, 7], ['tidal', 24, 3], ['time', 8, 2], ['time', 14, 4], ['time', 40, 6],
];
