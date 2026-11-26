import { POLICY } from './bookingData.js';
import { nightsBetween } from './dates.js';

const round2 = (n) => Math.round(n * 100) / 100;
/** Price a stay. Taxes apply to room subtotal only; the fee is per night and shown separately. */
export function quote(suite, checkIn, checkOut, policy = POLICY) {
  const nights = nightsBetween(checkIn, checkOut);
  const subtotal = round2(suite.price * nights);
  const fees = round2(policy.feePerNight * nights);
  const taxes = round2(subtotal * policy.taxRate);
  return { nights, pricePerNight: suite.price, subtotal, fees, taxes, total: round2(subtotal + fees + taxes), currency: policy.currency };
}
export const money = (n, c = POLICY.currency) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: c, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
