/** Date-only helpers. All dates are ISO 'YYYY-MM-DD' strings handled in UTC to avoid DST drift. */
const DAY = 86400000;
export const iso = (d) => d.toISOString().slice(0, 10);
export const parse = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + 'T00:00:00Z');
  return Number.isNaN(d.getTime()) || iso(d) !== s ? null : d;
};
export const today = (now = new Date()) => iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
export const addDays = (s, n) => iso(new Date(parse(s).getTime() + n * DAY));
export const nightsBetween = (a, b) => Math.round((parse(b) - parse(a)) / DAY);
export const overlaps = (a1, a2, b1, b2) => a1 < b2 && b1 < a2; // half-open [in, out)
const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const W = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const fmt = (s, long = false) => { const d = parse(s); return d ? `${long ? W[d.getUTCDay()] + ' ' : ''}${d.getUTCDate()} ${M[d.getUTCMonth()]} ${d.getUTCFullYear()}` : ''; };
export const monthName = (y, m) => ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m] + ' ' + y;
