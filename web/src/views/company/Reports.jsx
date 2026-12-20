import { BadgeCheck, CalendarDays, Download, Gauge, LifeBuoy, Timer, Users } from 'lucide-preact';
import { formatDate } from '../../../../core/format.js';
import { REQUIREMENT_STATUS } from '../../../../core/workflow.js';
import { useApi } from '../../lib/store.js';
import { Button, Card, cx, EmptyState, MetricCard, Note, PageHeader, Pill, Query, Table } from '../../ui/index.jsx';
import { canRecruit, pct, protoNow, SlaCell } from './shared.jsx';

/** Horizontal bars in slate with the numeric value always printed (no colour-only encoding). */
function Bars({ items, label }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return <ul class="co-bars" aria-label={label}>
    {items.map((i) => <li key={i.key} class={cx('co-bar-row', i.highlight && 'is-highlight')}>
      <span class="co-bar-label">{i.label}{i.hint && <span class="xsmall muted"> · {i.hint}</span>}</span>
      <span class="co-bar-track"><span class="co-bar-fill" style={{ width: `${(i.value / max) * 100}%` }} /></span>
      <span class="co-bar-value">{i.value}</span>
    </li>)}
  </ul>;
}

function toCsv(r, company) {
  const rows = [['TALHEX report', company], ['Generated', new Date().toISOString()], []];
  if (r.funnel?.length) { rows.push(['Pipeline stage', 'Count']); for (const f of r.funnel) rows.push([f.label, f.count]); rows.push([]); }
  if (r.sla?.length) { rows.push(['Position', 'Ref', 'Status', 'SLA state', 'Business days to first shortlist']); for (const s of r.sla) rows.push([s.title, s.ref, s.status, s.sla.label, s.sla.businessDaysTaken ?? '']); rows.push([]); }
  if (r.headcount) { rows.push(['Department', 'Headcount']); for (const d of r.headcount.byDepartment) rows.push([d.department, d.count]); }
  return rows.map((row) => row.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',')).join('\n');
}
function download(r, me) {
  const blob = new Blob([toCsv(r, me.active.companyName)], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `TALHEX report ${me.active.companyName} ${protoNow(me).toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function Reports({ me }) {
  const q = useApi('reports.summary');
  const recruit = canRecruit(me);
  return <Query q={q}>{(r) => <div class="stack-lg">
    <PageHeader title="Reports" subtitle={recruit ? 'Recruitment progress, shortlist targets and workforce at a glance. Figures are calculated live from your workspace.' : 'Workforce figures for your company. Recruitment reports are available to admins and hiring managers.'}
      actions={<Button variant="secondary" icon={Download} onClick={() => download(r, me)}>Export CSV</Button>} />
    <div class="grid cols-3">
      {recruit && <MetricCard label="Shortlist target met" value={pct(r.slaMetRate)} icon={Gauge} tone="slate" hint={r.slaMetRate == null ? 'No decided targets yet' : `${r.sla.filter((s) => ['met', 'missed'].includes(s.sla.state)).length} positions with a first shortlist due`} />}
      {recruit && <MetricCard label="Avg. days to first shortlist" value={r.avgBusinessDaysToShortlist ?? '—'} icon={Timer} hint="Business days, after brief confirmation" />}
      {recruit && <MetricCard label="Hires through TALHEX" value={r.hires} icon={BadgeCheck} hint="Confirmed hires" />}
      {r.headcount && <MetricCard label="Headcount" value={r.headcount.total} icon={Users} hint="Active and joining employees" />}
      {r.leave && <MetricCard label="Leave awaiting approval" value={r.leave.pending} icon={CalendarDays} to="/company/leave" hint={`${r.leave.approvedDays} days approved to date`} />}
      {r.tickets && <MetricCard label="Open HR requests" value={r.tickets.open} icon={LifeBuoy} to="/company/helpdesk" hint="Raised by your team" />}
    </div>
    {recruit && <div class="grid cols-2">
      <Card title="Recruitment funnel" subtitle="All candidates across your visible positions">
        <Bars label="Recruitment funnel" items={r.funnel.filter((f) => f.key !== 'requirements').map((f) => ({ key: f.key, label: f.label, value: f.count, highlight: f.highlight, hint: f.aggregateOnly ? 'count only' : undefined }))} />
        <p class="xsmall muted mt-16">Before shortlist you see counts only — candidate identities are released after the candidate confirms interest in your role.</p>
      </Card>
      <Card title="Days to first shortlist" subtitle="Per position · target 3–5 business days">
        {r.sla.some((s) => s.sla.businessDaysTaken != null)
          ? <Bars label="Business days to first shortlist" items={r.sla.filter((s) => s.sla.businessDaysTaken != null).map((s) => ({ key: s.id, label: s.title, value: s.sla.businessDaysTaken }))} />
          : <EmptyState title="No shortlists delivered yet">Delivered shortlists appear here with the business days taken.</EmptyState>}
        <p class="xsmall muted mt-16">The 3–5 business day shortlist target is a service target, not a guarantee of hire. Weekends, public holidays and agreed pauses are excluded.</p>
      </Card>
    </div>}
    {recruit && <Card title="Shortlist targets by position" pad={false}>
      <Table rows={r.sla} rowHref={(s) => `/company/recruitment/${s.id}`} empty="No confirmed positions yet." columns={[
        { key: 'title', label: 'Position', sort: true, render: (s) => <><div class="cell-title">{s.title}</div><div class="cell-sub">{s.ref}</div></> },
        { key: 'status', label: 'Status', render: (s) => <Pill tone={REQUIREMENT_STATUS[s.status]?.tone} size="sm">{REQUIREMENT_STATUS[s.status]?.short || s.status}</Pill> },
        { key: 'sla', label: 'Shortlist target', render: (s) => <SlaCell sla={s.sla} /> },
        { key: 'days', label: 'Days taken', align: 'right', sort: (s) => s.sla.businessDaysTaken ?? -1, render: (s) => s.sla.businessDaysTaken ?? '—' },
        { key: 'paused', label: 'Paused days', align: 'right', render: (s) => s.sla.pausedDays || '—' },
      ]} />
    </Card>}
    {r.headcount && <Card title="Headcount by department" subtitle={`${r.headcount.total} people · as of ${formatDate(protoNow(me).toISOString())}`}>
      {r.headcount.byDepartment.length ? <Bars label="Headcount by department" items={r.headcount.byDepartment.map((d) => ({ key: d.department, label: d.department, value: d.count }))} />
        : <EmptyState title="No employees yet" />}
    </Card>}
    <Note kind="prototype">Reports use sample data. In production, scheduled monthly reports can also be delivered to your Classic folder under “05 HR Reports”.</Note>
  </div>}</Query>;
}
