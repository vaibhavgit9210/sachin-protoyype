import { useState } from 'preact/hooks';
import { CalendarCheck2, CalendarDays, Check, Clock, X } from 'lucide-preact';
import { formatShortDate, plural } from '../../../../core/format.js';
import { act, ask, useApi } from '../../lib/store.js';
import { Button, Card, EmptyState, MetricCard, Note, PageHeader, Pill, Query, Table, Tabs } from '../../ui/index.jsx';
import { isAdmin, LEAVE_STATUS } from './shared.jsx';

const range = (l) => (l.from === l.to ? formatShortDate(l.from) : `${formatShortDate(l.from)} – ${formatShortDate(l.to)}`);

export function Leave({ me }) {
  const q = useApi('leave.list');
  const [tab, setTab] = useState('pending');
  const admin = isAdmin(me);
  return <div class="stack-lg">
    <PageHeader title="Leave & attendance" subtitle={admin ? 'Approve leave for your employees. Balances update automatically when you approve.' : 'Leave requests from people who report to you.'} />
    <Query q={q}>{(rows) => {
      const pending = rows.filter((l) => l.status === 'pending');
      const decided = rows.filter((l) => l.status !== 'pending');
      const approvedDays = rows.filter((l) => l.status === 'approved').reduce((n, l) => n + l.days, 0);
      return <>
        <div class="grid cols-3">
          <MetricCard label="Awaiting your approval" value={pending.length} icon={Clock} tone={pending.length ? 'plum' : undefined} hint={pending.length ? 'Oldest first below' : 'You’re all caught up'} />
          <MetricCard label="Approved leave" value={plural(approvedDays, 'day')} icon={CalendarCheck2} hint="Across all requests shown" />
          <MetricCard label="Requests" value={rows.length} icon={CalendarDays} hint={admin ? 'Company-wide' : 'Your direct reports'} />
        </div>
        <Card pad={false}>
          <div class="co-tabs-pad"><Tabs value={tab} onChange={setTab} tabs={[{ id: 'pending', label: 'Pending', count: pending.length }, { id: 'all', label: 'History', count: decided.length }]} /></div>
          {tab === 'pending'
            ? (pending.length ? <div class="list-rows">{[...pending].reverse().map((l) => <PendingRow key={l.id} l={l} />)}</div>
              : <EmptyState icon={CalendarCheck2} title="No leave waiting for you">New requests from employees appear here and in your notifications.</EmptyState>)
            : <Table rows={decided} empty="No decided requests yet." columns={[
              { key: 'employeeName', label: 'Employee', sort: true, render: (l) => <><div class="cell-title">{l.employeeName}</div><div class="cell-sub">{l.employeeCode}</div></> },
              { key: 'typeLabel', label: 'Type', sort: true },
              { key: 'from', label: 'Dates', sort: true, render: (l) => <span class="nowrap">{range(l)}</span> },
              { key: 'days', label: 'Days', align: 'right', sort: true },
              { key: 'status', label: 'Decision', render: (l) => <Pill tone={LEAVE_STATUS[l.status]?.tone} size="sm">{LEAVE_STATUS[l.status]?.label || l.status}</Pill> },
              { key: 'decidedByName', label: 'By', render: (l) => <><div class="small">{l.decidedByName || '—'}</div>{l.note && <div class="cell-sub">“{l.note}”</div>}</> },
            ]} />}
        </Card>
      </>;
    }}</Query>
    <Note>Leave days count business days only — weekends and the configured public holidays are skipped automatically. Attendance and payroll inputs are coordinated by TALHEX HR.</Note>
  </div>;
}

function PendingRow({ l }) {
  const bal = useApi('leave.balances', { employmentId: l.employmentId });
  const b = bal.data?.find((x) => x.type === l.type);
  const left = b ? b.total - b.used : null;
  const decide = async (decision) => {
    const v = await ask({
      title: decision === 'approved' ? `Approve ${plural(l.days, 'day')} for ${l.employeeName}?` : `Decline leave for ${l.employeeName}?`,
      message: `${l.typeLabel}, ${range(l)}.`,
      confirmLabel: decision === 'approved' ? 'Approve' : 'Decline',
      tone: decision === 'approved' ? 'primary' : 'danger',
      fields: [{ name: 'note', label: decision === 'approved' ? 'Note to employee' : 'Reason (shared with the employee)', type: 'textarea', required: decision === 'rejected', minLength: decision === 'rejected' ? 5 : undefined, placeholder: decision === 'approved' ? 'Optional' : 'e.g. Quarter-end close — could you move this by a week?' }],
    });
    if (!v) return;
    await act('leave.decide', { id: l.id, decision, note: v.note }, { success: decision === 'approved' ? 'Leave approved — balance updated.' : 'Leave declined.' });
  };
  return <div class="list-row co-leave-row">
    <div class="grow">
      <div class="cell-title">{l.employeeName} <span class="muted small">· {l.employeeCode}</span></div>
      <div class="small">{l.typeLabel} · <strong>{range(l)}</strong> · {plural(l.days, 'business day')}</div>
      {l.reason && <div class="cell-sub">“{l.reason}”</div>}
    </div>
    <div class="co-leave-bal">
      <span class="xsmall muted">Balance after approval</span>
      <strong class={left != null && left - l.days < 0 ? 'co-overdue' : ''}>{left == null ? '—' : `${left - l.days} of ${b.total}`}</strong>
    </div>
    <div class="row-sm">
      <Button size="sm" variant="secondary" icon={X} onClick={() => decide('rejected')}>Decline</Button>
      <Button size="sm" icon={Check} onClick={() => decide('approved')}>Approve</Button>
    </div>
  </div>;
}
