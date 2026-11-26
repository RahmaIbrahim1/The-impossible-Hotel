import test from 'node:test';
import assert from 'node:assert/strict';
import { BookingService, memoryAdapter, validateGuest } from '../src/booking/bookingService.js';
import { validateStay, isFree, occupiedNights } from '../src/booking/availability.js';
import { quote } from '../src/booking/pricing.js';
import { suiteById, SUITES } from '../src/booking/bookingData.js';
import { addDays, parse } from '../src/booking/dates.js';

const T = '2027-03-01';
const svc = () => new BookingService({ adapter: memoryAdapter(), now: () => T, latency: 0 });
const guest = { name: 'Ada Lovelace', email: 'ada@example.com', phone: '+44 20 7946 0000' };

test('dates: rejects impossible calendar dates', () => { assert.equal(parse('2027-02-30'), null); assert.ok(parse('2028-02-29')); });
test('stay validation', () => {
  assert.deepEqual(validateStay({ checkIn: T, checkOut: addDays(T, 2), guests: 2 }, T), []);
  assert.equal(validateStay({ checkIn: T, checkOut: T, guests: 2 }, T)[0].field, 'checkOut');
  assert.equal(validateStay({ checkIn: addDays(T, 3), checkOut: addDays(T, 1), guests: 2 }, T)[0].message, 'Departure must be after arrival.');
  assert.equal(validateStay({ checkIn: addDays(T, -1), checkOut: addDays(T, 1), guests: 1 }, T)[0].field, 'checkIn');
  assert.equal(validateStay({ checkIn: T, checkOut: addDays(T, 22), guests: 1 }, T)[0].field, 'checkOut');
  assert.equal(validateStay({ checkIn: T, checkOut: addDays(T, 2), guests: 5 }, T)[0].field, 'guests');
  assert.equal(validateStay({ checkIn: 'soon', checkOut: addDays(T, 2), guests: 1 }, T)[0].field, 'checkIn');
});
test('pricing: nights × rate, fee per night, tax on room only', () => {
  const q = quote(suiteById('sky'), T, addDays(T, 3));
  assert.equal(q.nights, 3); assert.equal(q.subtotal, 10800); assert.equal(q.fees, 255); assert.equal(q.taxes, 1296); assert.equal(q.total, 12351);
});
test('overlap is half-open: checkout day can be next check-in', () => {
  const rs = [{ suiteId: 'time', checkIn: T, checkOut: addDays(T, 2), status: 'confirmed' }];
  assert.equal(isFree('time', addDays(T, 2), addDays(T, 4), rs), true);
  assert.equal(isFree('time', addDays(T, 1), addDays(T, 3), rs), false);
  assert.equal(isFree('gravity', addDays(T, 1), addDays(T, 3), rs), true);
});
test('search respects capacity and seeded inventory', async () => {
  const s = svc(); const r = await s.search({ checkIn: addDays(T, 3), checkOut: addDays(T, 5), guests: 3 });
  const by = Object.fromEntries(r.results.map((x) => [x.suite.id, x]));
  assert.equal(by.gravity.available, false); // sleeps 2
  assert.equal(by.tidal.available, false);   // seeded block days 2–9
  assert.equal(by.sky.available, true);
});
test('reservation lifecycle and conflict prevention', async () => {
  const s = svc(); const stay = { suiteId: 'infinity', checkIn: addDays(T, 3), checkOut: addDays(T, 6), guests: 2, guest };
  const a = await s.reserve(stay);
  assert.ok(a.ok); assert.match(a.reservation.reference, /^IH-[A-Z0-9]{6}$/); assert.equal(a.reservation.nights, 3); assert.equal(a.reservation.status, 'confirmed');
  for (const k of ['reference', 'suiteId', 'suiteName', 'checkIn', 'checkOut', 'nights', 'guests', 'guestName', 'email', 'phone', 'pricePerNight', 'subtotal', 'taxes', 'total', 'status', 'createdAt']) assert.ok(k in a.reservation, k);
  const b = await s.reserve({ ...stay, checkIn: addDays(T, 5), checkOut: addDays(T, 7) });
  assert.equal(b.ok, false); assert.equal(b.errors[0].field, 'suite');
  assert.equal((await s.find(a.reservation.reference)).guestName, 'Ada Lovelace');
});
test('reservation re-validates guest details and capacity', async () => {
  const s = svc();
  const r = await s.reserve({ suiteId: 'time', checkIn: addDays(T, 20), checkOut: addDays(T, 22), guests: 3, guest: { name: 'X', email: 'nope', phone: '12' } });
  assert.equal(r.ok, false); assert.deepEqual(r.errors.map((e) => e.field).sort(), ['email', 'guests', 'name', 'phone']);
  assert.equal(validateGuest(guest).length, 0);
});
test('occupied nights for whole-hotel calendar', () => {
  const rs = SUITES.map((x) => ({ suiteId: x.id, checkIn: T, checkOut: addDays(T, 1), status: 'confirmed' }));
  assert.ok(occupiedNights(rs, null, SUITES).has(T)); assert.equal(occupiedNights(rs.slice(1), null, SUITES).size, 0);
});
