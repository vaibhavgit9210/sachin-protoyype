// Employee portal — attendance (Release 2). There is no attendance capture in this prototype: this is an
// honest preview showing working days, public holidays and the employee's leave on a month calendar.
import { useState } from 'preact/hooks';
import { ChevronLeft, ChevronRight, Info } from 'lucide-preact';
import { addDays, DEFAULT_SLA_CALENDAR, dayOfWeek, holidayName, isBusinessDay, localDate } from '../../../../core/sla.js';
import { useApi } from '../../lib/store.js';
import { Banner, Card, cx, IconButton, Note, PageHeader, Pill } from '../../ui/index.jsx';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function monthDays(year, month) {
  const first = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const out = [];
  for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = addDays(d, 1)) out.push(d);
  return out;
}

export function EmployeeAttendance({ me }) {
  const today = localDate(me.flags?.now || new Date().toISOString());
  const [ym, setYm] = useState({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 });
  const leave = useApi('leave.list');
  const days = monthDays(ym.y, ym.m);
  const lead = (dayOfWeek(days[0]) + 6) % 7; // Monday-first grid
  const leaveOn = (d) => (leave.data || []).find((l) => ['pending', 'approved'].includes(l.status) && d >= l.from && d <= l.to);
  const shift = (n) => setYm(({ y, m }) => { const t = m + n; return { y: y + Math.floor(t / 12), m: ((t % 12) + 12) % 12 }; });
  const working = days.filter((d) => isBusinessDay(d, DEFAULT_SLA_CALENDAR)).length;
  const holidays = days.filter((d) => holidayName(d, DEFAULT_SLA_CALENDAR));
  const leaveDays = days.filter((d) => isBusinessDay(d, DEFAULT_SLA_CALENDAR) && leaveOn(d));
  return <>
    <PageHeader eyebrow="Employee portal" title="Attendance" subtitle="Your working calendar: working days, public holidays and leave." meta={<Pill tone="info" size="sm">Preview</Pill>} />
    <div class="mb-16"><Banner tone="info" icon={Info} title="Attendance capture isn’t switched on yet">Check-in/check-out capture depends on your company’s attendance or biometric system — the integration is still to be confirmed. Until then this calendar shows your working days, holidays and leave only. No attendance is recorded in this prototype.</Banner></div>
    <div class="split em-split">
      <Card title={`${MONTHS[ym.m]} ${ym.y}`} actions={<div class="row-sm"><IconButton label="Previous month" icon={ChevronLeft} onClick={() => shift(-1)} /><IconButton label="Next month" icon={ChevronRight} onClick={() => shift(1)} /></div>}>
        <div class="em-cal" role="grid" aria-label={`${MONTHS[ym.m]} ${ym.y}`}>
          {WEEKDAYS.map((w) => <div key={w} class="em-cal-head" role="columnheader">{w}</div>)}
          {Array.from({ length: lead }, (_, i) => <div key={`b${i}`} class="em-cal-cell is-blank" aria-hidden="true" />)}
          {days.map((d) => {
            const hol = holidayName(d, DEFAULT_SLA_CALENDAR);
            const work = isBusinessDay(d, DEFAULT_SLA_CALENDAR);
            const l = work && leaveOn(d);
            const label = hol ? hol : !work ? 'Weekend' : l ? (l.status === 'approved' ? `On leave (${l.typeLabel})` : 'Leave awaiting approval') : 'Working day';
            return <div key={d} role="gridcell" class={cx('em-cal-cell', !work && !hol && 'is-weekend', hol && 'is-holiday', l && `is-leave is-${l.status}`, d === today && 'is-today')} aria-label={`${Number(d.slice(8))} ${MONTHS[ym.m]}: ${label}`}>
              <span class="em-cal-num">{Number(d.slice(8))}</span>
              {(hol || l) && <span class="em-cal-tag">{hol || (l.status === 'approved' ? 'Leave' : 'Pending')}</span>}
            </div>;
          })}
        </div>
        <ul class="em-cal-legend" aria-label="Legend">
          <li><span class="em-sw is-work" />Working day</li><li><span class="em-sw is-weekend" />Weekend</li><li><span class="em-sw is-holiday" />Public holiday</li>
          <li><span class="em-sw is-approved" />Leave approved</li><li><span class="em-sw is-pending" />Leave pending</li>
        </ul>
      </Card>
      <aside class="stack">
        <Card title="This month">
          <dl class="kv cols-1">
            <div class="kv-item"><dt>Working days</dt><dd>{working}</dd></div>
            <div class="kv-item"><dt>Public holidays</dt><dd>{holidays.length ? holidays.map((d) => `${holidayName(d, DEFAULT_SLA_CALENDAR)} (${Number(d.slice(8))} ${MONTHS[ym.m].slice(0, 3)})`).join(', ') : 'None'}</dd></div>
            <div class="kv-item"><dt>Your leave (working days)</dt><dd>{leaveDays.length}</dd></div>
          </dl>
        </Card>
        <Note>Holidays come from the same configurable calendar used for SLA and leave calculations (sample list — the final holiday list per location needs TALHEX approval).</Note>
      </aside>
    </div>
  </>;
}
