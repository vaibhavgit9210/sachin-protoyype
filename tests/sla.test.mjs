// Shortlist SLA engine: business days in IST, holidays, pauses, at-risk and met/missed states.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addBusinessDays, businessDaysBetween, DEFAULT_SLA_CALENDAR as CAL, evaluateSla } from '../core/sla.js';

const req = (extra = {}) => ({ status: 'confirmed', confirmedAt: '2026-12-23T10:00:00+05:30', ...extra });

test('business-day arithmetic skips weekends and listed holidays', () => {
  assert.equal(addBusinessDays('2026-12-18', 1), '2026-12-21'); // Fri → Mon
  assert.equal(addBusinessDays('2026-12-24', 1), '2026-12-28'); // Christmas (Fri) + weekend skipped
  assert.equal(businessDaysBetween('2026-12-23', '2026-12-31'), 5);
  assert.equal(businessDaysBetween('2026-12-31', '2026-12-23'), -5);
});

test('target window is 3–5 business days from confirmation and reports holidays in the window', () => {
  const s = evaluateSla(req(), '2026-12-23T12:00:00+05:30', CAL);
  assert.equal(s.start, '2026-12-23');
  assert.equal(s.earliest, '2026-12-29');
  assert.equal(s.due, '2026-12-31');
  assert.deepEqual(s.holidaysInWindow.map((h) => h.date), ['2026-12-25']);
  assert.equal(s.state, 'on_track');
});

test('state moves on track → at risk → missed as business days pass', () => {
  assert.equal(evaluateSla(req(), '2026-12-28T09:00:00+05:30', CAL).state, 'on_track');
  const risk = evaluateSla(req(), '2026-12-30T09:00:00+05:30', CAL);
  assert.equal(risk.state, 'at_risk');
  assert.equal(risk.remaining, 1);
  assert.equal(evaluateSla(req(), '2027-01-01T09:00:00+05:30', CAL).state, 'missed');
});

test('the clock does not start before TALHEX confirms the brief', () => {
  const s = evaluateSla({ status: 'submitted' }, '2026-12-23T12:00:00+05:30', CAL);
  assert.equal(s.state, 'not_started');
});

test('pauses (client on hold) move the due date; on-hold requirements show as paused', () => {
  const pauses = [{ from: '2026-12-28T09:30:00+05:30', to: '2026-12-29T18:00:00+05:30' }];
  const s = evaluateSla(req({ slaPauses: pauses }), '2026-12-30T09:00:00+05:30', CAL);
  assert.equal(s.pausedDays, 2);
  assert.equal(s.due, '2027-01-04');
  assert.equal(evaluateSla(req({ status: 'on_hold', slaPauses: [{ from: '2026-12-28T09:30:00+05:30' }] }), '2026-12-29T09:00:00+05:30', CAL).state, 'paused');
});

test('met / missed is decided by the first approved structured shortlist', () => {
  const met = evaluateSla(req({ firstShortlistAt: '2026-12-28T15:00:00+05:30' }), '2027-01-10T09:00:00+05:30', CAL);
  assert.equal(met.state, 'met');
  assert.equal(met.businessDaysTaken, 2);
  const missed = evaluateSla(req({ firstShortlistAt: '2027-01-04T15:00:00+05:30' }), '2027-01-10T09:00:00+05:30', CAL);
  assert.equal(missed.state, 'missed');
});
