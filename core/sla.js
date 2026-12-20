// Shortlist SLA engine: business days in the agreed timezone, holidays, pauses and revisions.
// The handover asks for "3–5 business days after the brief is confirmed" and lists calendar,
// holidays, timezone, paused/revised handling and exceptions as open decisions — all are
// configuration here (settings.slaCalendar) so management can agree values before launch.

export const DEFAULT_SLA_CALENDAR = {
  timezone: 'Asia/Kolkata',
  workweek: [1, 2, 3, 4, 5], // Mon–Fri
  // Sample fixed-date national holidays only. Festival dates must be agreed per client before launch.
  holidays: [
    { date: '2026-01-26', name: 'Republic Day' },
    { date: '2026-08-15', name: 'Independence Day' },
    { date: '2026-10-02', name: 'Gandhi Jayanti' },
    { date: '2026-12-25', name: 'Christmas' },
    { date: '2027-01-26', name: 'Republic Day' },
    { date: '2027-08-15', name: 'Independence Day' },
    { date: '2027-10-02', name: 'Gandhi Jayanti' },
    { date: '2027-12-25', name: 'Christmas' },
  ],
  targetMinDays: 3,
  targetMaxDays: 5,
  atRiskWhenRemainingDays: 1,
  revisionRule: 'restart', // 'restart' the clock when a confirmed brief is materially revised, or 'resume'
};

const dayFmtCache = new Map();
/** ISO timestamp → 'YYYY-MM-DD' in the calendar timezone. */
export function localDate(iso, tz = DEFAULT_SLA_CALENDAR.timezone) {
  if (!dayFmtCache.has(tz)) dayFmtCache.set(tz, new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }));
  return dayFmtCache.get(tz).format(new Date(iso));
}
export function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const dayOfWeek = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();

export function holidayName(date, cal = DEFAULT_SLA_CALENDAR) {
  return cal.holidays.find((h) => h.date === date)?.name || null;
}
export function isBusinessDay(date, cal = DEFAULT_SLA_CALENDAR) {
  return cal.workweek.includes(dayOfWeek(date)) && !holidayName(date, cal);
}

/** The n-th business day strictly after `date`, skipping dates in `skip` (paused days). */
export function addBusinessDays(date, n, cal = DEFAULT_SLA_CALENDAR, skip = new Set()) {
  let d = date;
  let count = 0;
  let guard = 0;
  while (count < n && guard++ < 1000) {
    d = addDays(d, 1);
    if (isBusinessDay(d, cal) && !skip.has(d)) count++;
  }
  return d;
}
/** Business days in (from, to] excluding `skip`. Negative when `to` precedes `from`. */
export function businessDaysBetween(from, to, cal = DEFAULT_SLA_CALENDAR, skip = new Set()) {
  if (to === from) return 0;
  const sign = to > from ? 1 : -1;
  const [a, b] = sign > 0 ? [from, to] : [to, from];
  let d = a;
  let count = 0;
  let guard = 0;
  while (d < b && guard++ < 2000) {
    d = addDays(d, 1);
    if (isBusinessDay(d, cal) && !skip.has(d)) count++;
  }
  return sign * count;
}
export function previousBusinessDays(date, n, cal = DEFAULT_SLA_CALENDAR) {
  let d = date;
  let count = 0;
  while (count < n) {
    d = addDays(d, -1);
    if (isBusinessDay(d, cal)) count++;
  }
  return d;
}

/** Business dates covered by pause intervals ({from, to?}); open pauses run to `now`. */
export function pausedDates(pauses = [], nowIso, cal = DEFAULT_SLA_CALENDAR) {
  const set = new Set();
  for (const p of pauses) {
    const start = localDate(p.from, cal.timezone);
    const end = localDate(p.to || nowIso, cal.timezone);
    let d = start;
    let guard = 0;
    while (d <= end && guard++ < 400) {
      if (isBusinessDay(d, cal)) set.add(d);
      d = addDays(d, 1);
    }
  }
  return set;
}

export const SLA_STATES = {
  not_started: { label: 'Starts on confirmation', tone: 'neutral' },
  on_track: { label: 'On track', tone: 'success' },
  at_risk: { label: 'At risk', tone: 'warning' },
  missed: { label: 'Target missed', tone: 'danger' },
  met: { label: 'Target met', tone: 'success' },
  paused: { label: 'Paused', tone: 'warning' },
  stopped: { label: 'Stopped', tone: 'muted' },
};

/**
 * Evaluate the shortlist SLA for a requirement.
 * Clock starts the business day after confirmation (`slaStartAt`), pauses while on hold, and the
 * target is met when the first structured shortlist is approved on or before the due date.
 */
export function evaluateSla(req, nowIso, cal = DEFAULT_SLA_CALENDAR) {
  const base = { target: `${cal.targetMinDays}–${cal.targetMaxDays} business days` };
  const startIso = req.slaStartAt || req.confirmedAt;
  if (!startIso) return { ...base, state: 'not_started', ...SLA_STATES.not_started, detail: 'The clock starts when TALHEX confirms the brief.' };

  const start = localDate(startIso, cal.timezone);
  const skip = pausedDates(req.slaPauses, nowIso, cal);
  const earliest = addBusinessDays(start, cal.targetMinDays, cal, skip);
  const due = addBusinessDays(start, cal.targetMaxDays, cal, skip);
  const holidaysInWindow = cal.holidays.filter((h) => h.date > start && h.date <= due && cal.workweek.includes(dayOfWeek(h.date)));
  const window = { start, earliest, due, holidaysInWindow, pausedDays: skip.size };

  if (req.firstShortlistAt) {
    const delivered = localDate(req.firstShortlistAt, cal.timezone);
    const took = businessDaysBetween(start, delivered, cal, skip);
    const met = delivered <= due;
    return { ...base, ...window, delivered, businessDaysTaken: Math.max(took, 0), state: met ? 'met' : 'missed', ...SLA_STATES[met ? 'met' : 'missed'],
      detail: met ? `First shortlist delivered in ${Math.max(took, 1)} business day${took === 1 ? '' : 's'}.` : `First shortlist delivered after the ${cal.targetMaxDays}-day target.` };
  }
  if (['cancelled', 'closed'].includes(req.status)) return { ...base, ...window, state: 'stopped', ...SLA_STATES.stopped, detail: 'Requirement closed before a shortlist was delivered.' };
  if (req.status === 'on_hold') return { ...base, ...window, state: 'paused', ...SLA_STATES.paused, detail: 'Waiting for client input — the due date moves while paused.' };
  if (req.status === 'submitted' && req.revisionPending) return { ...base, ...window, state: 'paused', ...SLA_STATES.paused, detail: 'Revised brief awaiting re-confirmation.' };

  const today = localDate(nowIso, cal.timezone);
  const elapsed = Math.max(businessDaysBetween(start, today, cal, skip), 0);
  if (today > due) return { ...base, ...window, elapsed, remaining: 0, state: 'missed', ...SLA_STATES.missed, detail: 'Overdue — the target date has passed without a shortlist.' };
  const remaining = businessDaysBetween(today, due, cal, skip);
  const state = remaining <= cal.atRiskWhenRemainingDays ? 'at_risk' : 'on_track';
  return { ...base, ...window, elapsed, remaining, state, ...SLA_STATES[state],
    detail: remaining === 0 ? 'Due today.' : `${remaining} business day${remaining === 1 ? '' : 's'} left in the target window.` };
}
