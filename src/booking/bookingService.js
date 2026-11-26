import { SUITES, SEED_RESERVATIONS, suiteById } from './bookingData.js';
import { validateStay, search, isFree } from './availability.js';
import { quote } from './pricing.js';
import { today, addDays } from './dates.js';

/**
 * Storage adapter. The demo keeps reservations in localStorage; a real deployment
 * replaces this object with one that talks to the property-management system.
 * Contract: list() → Reservation[], save(r) → Reservation, find(ref) → Reservation|null.
 */
export function localAdapter(key = 'impossible-hotel.reservations', store = globalThis.localStorage) {
  const mem = { v: [] };
  const read = () => { try { return JSON.parse(store?.getItem(key) ?? '[]'); } catch { return mem.v; } };
  const write = (v) => { mem.v = v; try { store?.setItem(key, JSON.stringify(v)); } catch { /* private mode: memory only */ } };
  return {
    async list() { return read(); },
    async save(r) { const all = read(); all.push(r); write(all); return r; },
    async find(ref) { return read().find((r) => r.reference === ref.trim().toUpperCase()) ?? null; },
  };
}
export function memoryAdapter(initial = []) {
  const all = [...initial];
  return { async list() { return [...all]; }, async save(r) { all.push(r); return r; }, async find(ref) { return all.find((r) => r.reference === ref) ?? null; } };
}

const ALPHA = 'ACDEFGHJKLMNPQRTUVWXY34679';
export function makeReference(rand = Math.random) { let s = 'IH-'; for (let i = 0; i < 6; i++) s += ALPHA[(rand() * ALPHA.length) | 0]; return s; }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function validateGuest({ name, email, phone }) {
  const e = [];
  if (!name || name.trim().length < 2 || !/\s/.test(name.trim())) e.push({ field: 'name', message: 'Please give a first and last name.' });
  if (!email || !EMAIL.test(email.trim())) e.push({ field: 'email', message: 'Please give a valid email address.' });
  const digits = (phone || '').replace(/[^\d]/g, '');
  if (digits.length < 7 || digits.length > 15 || !/^[+\d][\d\s().-]*$/.test((phone || '').trim())) e.push({ field: 'phone', message: 'Please give a phone number we can reach.' });
  return e;
}

export class BookingService {
  constructor({ adapter = localAdapter(), now = () => today(), latency = 450, rand = Math.random } = {}) {
    this.adapter = adapter; this.now = now; this.latency = latency; this.rand = rand;
  }
  wait() { return new Promise((r) => setTimeout(r, this.latency)); }
  /** Seeded blocks (relative to today) plus everything previously booked in this browser. */
  async reservations() {
    const t = this.now();
    const seed = SEED_RESERVATIONS.map(([suiteId, off, n], i) => ({ reference: `SEED-${i}`, suiteId, checkIn: addDays(t, off), checkOut: addDays(t, off + n), status: 'confirmed', seed: true }));
    return [...seed, ...(await this.adapter.list())];
  }
  async search(stay) {
    const errors = validateStay(stay, this.now());
    if (errors.length) return { ok: false, errors };
    await this.wait();
    const res = search(stay, SUITES, await this.reservations());
    return { ok: true, results: res.map((r) => ({ ...r, quote: quote(r.suite, stay.checkIn, stay.checkOut) })) };
  }
  quote(suiteId, checkIn, checkOut) { return quote(suiteById(suiteId), checkIn, checkOut); }
  /** Re-validates everything server-side style; never trusts the UI. */
  async reserve({ suiteId, checkIn, checkOut, guests, guest }) {
    const suite = suiteById(suiteId);
    if (!suite) return { ok: false, errors: [{ field: 'suite', message: 'Unknown suite.' }] };
    const errors = [...validateStay({ checkIn, checkOut, guests }, this.now()), ...validateGuest(guest || {})];
    if (guests > suite.capacity) errors.push({ field: 'guests', message: `${suite.name} sleeps ${suite.capacity}.` });
    if (errors.length) return { ok: false, errors };
    await this.wait();
    if (!isFree(suiteId, checkIn, checkOut, await this.reservations())) return { ok: false, errors: [{ field: 'suite', message: 'Those nights were just taken. Please choose other dates.' }] };
    const q = quote(suite, checkIn, checkOut);
    let reference; const existing = await this.adapter.list();
    do reference = makeReference(this.rand); while (existing.some((r) => r.reference === reference));
    const r = {
      reference, suiteId, suiteName: suite.name, checkIn, checkOut, nights: q.nights, guests,
      guestName: guest.name.trim(), email: guest.email.trim(), phone: guest.phone.trim(), requests: (guest.requests || '').trim().slice(0, 500),
      pricePerNight: q.pricePerNight, subtotal: q.subtotal, fees: q.fees, taxes: q.taxes, total: q.total, currency: q.currency,
      status: 'confirmed', demo: true, createdAt: new Date().toISOString(),
    };
    await this.adapter.save(r);
    return { ok: true, reservation: r };
  }
  async find(ref) { await this.wait(); return this.adapter.find(ref); }
  async mine() { return (await this.adapter.list()).filter((r) => !r.seed).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); }
}
