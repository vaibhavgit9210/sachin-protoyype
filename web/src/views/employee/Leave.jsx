// Employee portal — leave: balances, apply (with a live business-day preview), and history.
import { useMemo, useState } from 'preact/hooks';
import { CalendarDays, CalendarPlus, Info, Send } from 'lucide-preact';
import { formatDate, formatShortDate } from '../../../../core/format.js';
import { addDays, DEFAULT_SLA_CALENDAR, holidayName, isBusinessDay, localDate } from '../../../../core/sla.js';
import { Link } from '../../lib/router.jsx';
import { act, useApi } from '../../lib/store.js';
import { Banner, Button, Card, Field, Input, PageHeader, Pill, Query, Select, Table, Textarea } from '../../ui/index.jsx';
import { LeaveBalances } from './Home.jsx';

export const LEAVE_STATUS = {
  pending: { label: 'Awaiting approval', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Not approved', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'muted' },
};

/** Business days between two dates (inclusive) using the same calendar the service uses by default. */
export function countLeaveDays(from, to, cal = DEFAULT_SLA_CALENDAR) {
  const out = { days: 0, excluded: [] };
  if (!from || !to || to < from) return out;
  let guard = 0;
  for (let d = from; d <= to && guard++ < 400; d = addDays(d, 1)) {
    if (isBusinessDay(d, cal)) out.days++;
    else out.excluded.push({ date: d, why: holidayName(d, cal) || 'Weekend' });
  }
  return out;
}

function ApplyForm({ balances, requests, today }) {
  const [type, setType] = useState(balances[0]?.type || 'casual');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const preview = useMemo(() => countLeaveDays(from, to || from), [from, to]);
  const bal = balances.find((b) => b.type === type);
  const left = bal ? bal.total - bal.used : null;
  const end = to || from;
  const overlap = from && requests.find((l) => ['pending', 'approved'].includes(l.status) && !(end < l.from || from > l.to));
  const problem = !from ? null : end < from ? 'The end date is before the start date.' : !preview.days ? 'The selected dates are weekends or holidays — no leave needed.'
    : left !== null && preview.days > left ? `Not enough ${bal.label.toLowerCase()}: ${left} day(s) left.` : overlap ? `You already have leave from ${formatShortDate(overlap.from)} to ${formatShortDate(overlap.to)}.` : null;
  const submit = async (e) => {
    e.preventDefault();
    if (problem || !from) return;
    setBusy(true);
    const r = await act('leave.apply', { type, from, to: end, reason: reason.trim() }, { success: (l) => `Leave request sent — ${l.days} day${l.days === 1 ? '' : 's'} awaiting approval` });
    setBusy(false);
    if (r) { setFrom(''); setTo(''); setReason(''); }
  };
  return <Card title="Apply for leave" icon={CalendarPlus}>
    <form class="stack" onSubmit={submit}>
      <Field label="Leave type">
        <Select value={type} onChange={(e) => setType(e.currentTarget.value)} options={balances.map((b) => [b.type, `${b.label} — ${b.total - b.used} day(s) left`])} />
      </Field>
      <div class="form-grid">
        <Field label="From" required><Input type="date" value={from} onInput={(e) => { setFrom(e.currentTarget.value); if (to && e.currentTarget.value > to) setTo(''); }} /></Field>
        <Field label="To" hint="Leave blank for a single day"><Input type="date" value={to} min={from || undefined} onInput={(e) => setTo(e.currentTarget.value)} /></Field>
      </div>
      {from && <div class="em-leave-preview" aria-live="polite">
        <strong>{preview.days} working day{preview.days === 1 ? '' : 's'}</strong>
        <span class="muted"> · {formatDate(from)}{end !== from ? ` to ${formatDate(end)}` : ''}</span>
        {preview.excluded.length > 0 && <div class="small muted">Not counted: {preview.excluded.map((x) => `${formatShortDate(x.date)} (${x.why})`).join(', ')}</div>}
        {left !== null && preview.days > 0 && preview.days <= left && <div class="small muted">{left - preview.days} day(s) of {bal.label.toLowerCase()} left after this request.</div>}
      </div>}
      {problem && <p class="field-error" role="alert">{problem}</p>}
      <Field label="Reason" optional><Textarea rows={2} value={reason} onInput={(e) => setReason(e.currentTarget.value)} maxLength={300} placeholder="e.g. Family function" /></Field>
      <div class="row"><Button type="submit" icon={Send} loading={busy} disabled={!from || !!problem}>Send for approval</Button>
        <span class="small muted">{from && from < today ? 'Past dates are allowed for sick leave.' : 'Your manager (or company admin) approves.'}</span></div>
    </form>
  </Card>;
}

export function EmployeeLeave({ me }) {
  const balances = useApi('leave.balances');
  const list = useApi('leave.list');
  const today = localDate(me.flags?.now || new Date().toISOString());
  const cols = [
    { key: 'dates', label: 'Dates', sort: (l) => l.from, render: (l) => <div><div class="cell-title">{l.to !== l.from ? `${formatShortDate(l.from)} – ${formatDate(l.to)}` : formatDate(l.from)}</div><div class="cell-sub">{l.days} working day{l.days === 1 ? '' : 's'}</div></div> },
    { key: 'type', label: 'Type', render: (l) => <div><div>{l.typeLabel}</div>{l.reason && <div class="cell-sub">{l.reason}</div>}</div> },
    { key: 'status', label: 'Status', render: (l) => { const s = LEAVE_STATUS[l.status] || { label: l.status, tone: 'neutral' }; return <div><Pill tone={s.tone} size="sm">{s.label}</Pill>{l.decidedByName && <div class="cell-sub">{l.decidedByName} · {formatShortDate(l.decidedAt)}{l.note ? ` — ${l.note}` : ''}</div>}</div>; } },
  ];
  return <>
    <PageHeader eyebrow="Employee portal" title="Leave" subtitle="Check your balance, apply for leave and see the status of your requests." />
    <Query q={balances}>{(b) => <div class="stack-lg">
      <Card title="Your balance" icon={CalendarDays} subtitle={`Leave year ${today.slice(0, 4)}`}><LeaveBalances balances={b} /></Card>
      <div class="split wide-side em-split em-leave-split">
        <Card title="Requests" pad={false} subtitle="Most recent first">
          <Query q={list}>{(rows) => <div class="em-stack-table"><Table columns={cols} rows={rows} empty="You haven’t requested any leave yet." caption="Your leave requests" /></div>}</Query>
        </Card>
        <div class="stack">
          <ApplyForm balances={b} requests={list.data || []} today={today} />
          <Banner tone="info" icon={Info} title="Need to change or cancel a request?">Raise an <Link to="/employee/requests">HR request</Link> and TALHEX HR will update it with your manager.</Banner>
        </div>
      </div>
    </div>}</Query>
  </>;
}
