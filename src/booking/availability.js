import { POLICY } from './bookingData.js';
import { parse, today, nightsBetween, overlaps, addDays } from './dates.js';

/** Validate a stay request independent of any particular suite. Returns a list of {field, message}. */
export function validateStay({ checkIn, checkOut, guests }, now = today(), policy = POLICY) {
  const e = [];
  if (!parse(checkIn)) e.push({ field: 'checkIn', message: 'Choose a valid arrival date.' });
  if (!parse(checkOut)) e.push({ field: 'checkOut', message: 'Choose a valid departure date.' });
  if (e.length) return e;
  if (checkIn < now) e.push({ field: 'checkIn', message: 'Arrival cannot be in the past.' });
  if (checkIn > addDays(now, policy.horizonDays)) e.push({ field: 'checkIn', message: 'We take reservations up to eighteen months ahead.' });
  const n = nightsBetween(checkIn, checkOut);
  if (n < policy.minNights) e.push({ field: 'checkOut', message: 'Departure must be after arrival.' });
  else if (n > policy.maxNights) e.push({ field: 'checkOut', message: `Stays are limited to ${policy.maxNights} nights.` });
  if (!Number.isInteger(guests) || guests < 1) e.push({ field: 'guests', message: 'At least one guest is required.' });
  else if (guests > policy.maxGuests) e.push({ field: 'guests', message: `No suite accommodates more than ${policy.maxGuests} guests.` });
  return e;
}

/** Is this suite free for [checkIn, checkOut) given existing reservations? */
export function isFree(suiteId, checkIn, checkOut, reservations) {
  return !reservations.some((r) => r.suiteId === suiteId && r.status !== 'cancelled' && overlaps(checkIn, checkOut, r.checkIn, r.checkOut));
}

/** Per-suite availability for a request: {suite, available, reason}. */
export function search(stay, suites, reservations) {
  return suites.map((suite) => {
    if (stay.guests > suite.capacity) return { suite, available: false, reason: `Sleeps ${suite.capacity}` };
    if (!isFree(suite.id, stay.checkIn, stay.checkOut, reservations)) return { suite, available: false, reason: 'Reserved on these dates' };
    return { suite, available: true, reason: '' };
  });
}

/** Nights (ISO) on which a suite — or every suite, if id is null — is taken. Used to shade the calendar. */
export function occupiedNights(reservations, suiteId = null, suites = []) {
  const per = new Map();
  for (const r of reservations) {
    if (r.status === 'cancelled' || (suiteId && r.suiteId !== suiteId)) continue;
    for (let d = r.checkIn; d < r.checkOut; d = addDays(d, 1)) {
      if (!per.has(d)) per.set(d, new Set());
      per.get(d).add(r.suiteId);
    }
  }
  const out = new Set();
  const need = suiteId ? 1 : suites.length;
  for (const [d, s] of per) if (s.size >= need) out.add(d);
  return out;
}
