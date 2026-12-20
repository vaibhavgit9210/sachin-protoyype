// Display formatting for India (IST, en-IN number grouping, ₹ LPA salary convention).
export const TIMEZONE = 'Asia/Kolkata';

const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TIMEZONE, day: '2-digit', month: 'short', year: 'numeric' });
const shortDateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TIMEZONE, day: '2-digit', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TIMEZONE, hour: '2-digit', minute: '2-digit', hour12: false });
const weekdayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TIMEZONE, weekday: 'short' });
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('en-IN');

const toDate = (v) => (v instanceof Date ? v : new Date(String(v).length === 10 ? `${v}T06:30:00Z` : v));

export function formatDate(v) { return v ? dateFmt.format(toDate(v)) : '—'; }
export function formatShortDate(v) { return v ? shortDateFmt.format(toDate(v)) : '—'; }
export function formatTime(v) { return v ? `${timeFmt.format(toDate(v))} IST` : '—'; }
export function formatDateTime(v) { return v ? `${weekdayFmt.format(toDate(v))}, ${dateFmt.format(toDate(v))}, ${timeFmt.format(toDate(v))} IST` : '—'; }
export function formatINR(n) { return n == null || n === '' ? '—' : inr.format(Number(n)); }
export function formatNumber(n) { return n == null ? '—' : num.format(n); }

/** Annual CTC in rupees → "₹18 LPA" / "₹18.5 LPA" (lakhs per annum). */
export function formatLPA(n) {
  if (n == null || n === '') return '—';
  const l = Number(n) / 100000;
  return `₹${Number.isInteger(l) ? l : l.toFixed(1)} LPA`;
}
export function formatSalaryRange(min, max) {
  if (!min && !max) return 'Not specified';
  if (min && max) return `${formatLPA(min).replace(' LPA', '')}–${formatLPA(max).replace('₹', '')}`;
  return formatLPA(min || max);
}

export function relativeTime(iso, now = new Date()) {
  if (!iso) return '—';
  const diff = (toDate(iso).getTime() - now.getTime()) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (abs < 60) return 'just now';
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day');
  return formatDate(iso);
}

export function initials(name = '') {
  const parts = String(name).replace(/^(Dr|Mr|Ms|Mrs)\.?\s+/i, '').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
/** First name for greetings, skipping a leading title ("Dr. Suresh Iyer" → "Suresh"). */
export function firstName(name = '') { return String(name).replace(/^(Dr|Mr|Ms|Mrs)\.?\s+/i, '').split(' ')[0]; }

export function plural(n, one, many = `${one}s`) { return `${n} ${n === 1 ? one : many}`; }
