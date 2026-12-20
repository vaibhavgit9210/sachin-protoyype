import { ArrowRight, Bell, Briefcase, CalendarClock, CheckSquare, FileText, Plus, Receipt, UserCheck, Users } from 'lucide-preact';
import { formatDate, formatDateTime, formatShortDate } from '../../../../core/format.js';
import { Link } from '../../lib/router.jsx';
import { openDocument, useApi } from '../../lib/store.js';
import { Button, Card, ChevronLink, EmptyState, MetricCard, Note, PageHeader, Pill, Pipeline, Query, StagePill, Table } from '../../ui/index.jsx';
import { canRecruit, CandidateCell, INTERVIEW_STATUS, NextAction, PrivacyLine, SlaCell, WaitingOn } from './shared.jsx';

const PIPELINE_HINTS = {
  requirements: 'Active requirements (submitted, confirmed or on hold)',
  screening: 'Aggregate count only — candidates in sourcing or screening are not identified to you',
  assessed: 'Aggregate count only — candidates in assessment are not identified to you',
  shortlisted: 'Structured, consented dossiers approved by TALHEX',
};

export function Overview({ me }) {
  const q = useApi('company.overview');
  return <Query q={q}>{(d) => d.role === 'finance' ? <FinanceOverview d={d} me={me} /> : <ClientOverview d={d} me={me} />}</Query>;
}

function ClientOverview({ d, me }) {
  const m = d.metrics;
  const hm = d.role === 'hiring_manager';
  const pipeline = d.pipeline.map((p) => ({ ...p, hint: PIPELINE_HINTS[p.key] }));
  return <div class="stack-lg">
    <PageHeader title="Company overview" subtitle={hm ? 'Your assigned roles, candidates and interviews at a glance.' : 'Your people, hiring and HR operations at a glance.'}
      actions={canRecruit(me) && <Button icon={Plus} to="/company/recruitment/new">New requirement</Button>} />

    <div class="grid cols-4">
      {m.employees != null
        ? <MetricCard label="Employees" value={m.employees} icon={Users} hint="Active and joining soon" to="/company/employees" />
        : <MetricCard label="Interviews" value={m.interviews} icon={CalendarClock} hint="Requested or scheduled" />}
      <MetricCard label="Open roles" value={m.openRoles} icon={Briefcase} hint={hm ? 'Roles assigned to you' : 'Submitted, active or on hold'} to="/company/recruitment" />
      <MetricCard label="Shortlisted" value={m.inReview} icon={UserCheck} tone="gold" hint="Shortlisted or interviewing" to="/company/recruitment" />
      <MetricCard label="Pending tasks" value={m.pendingTasks} icon={CheckSquare} hint="Actions waiting for you" />
    </div>

    <Card title="Recruitment pipeline" actions={<ChevronLink to="/company/recruitment">View requirements</ChevronLink>}>
      <Pipeline items={pipeline} label="Recruitment pipeline" />
      <PrivacyLine>Screening and assessment are shown as counts only. Candidate details reach you as a structured dossier once TALHEX approves the shortlist.</PrivacyLine>
    </Card>

    <div class="split wide-side">
      <div class="stack-lg">
        <Card title="Recent candidates" pad={false} actions={<ChevronLink to="/company/recruitment">View all candidates</ChevronLink>}>
          <Table rows={d.recentCandidates} rowKey="applicationId"
            rowHref={(r) => `/company/recruitment/${r.requirementId}/candidates/${r.applicationId}`}
            empty={<EmptyState icon={UserCheck} title="No shortlisted candidates yet">Candidates appear here once TALHEX approves a shortlist for one of your roles.</EmptyState>}
            columns={[
              { key: 'displayName', label: 'Candidate', render: (r) => <CandidateCell row={r} subText={r.requirementTitle} /> },
              { key: 'stage', label: 'Stage', render: (r) => <StagePill stage={r.stage} size="sm" /> },
              { key: 'next', label: 'Next action', render: (r) => <NextAction action={r.nextAction} compact /> },
              { key: 'status', label: 'Status', render: (r) => <WaitingOn action={r.nextAction} /> },
            ]} />
        </Card>
        <Card title="Shortlist targets" subtitle="Target: first shortlist 3–5 business days after TALHEX confirms the brief. A shortlist target — not a guaranteed hire." pad={false}>
          <Table rows={d.slaSummary} rowHref={(r) => `/company/recruitment/${r.id}`} empty="No active requirements."
            columns={[
              { key: 'title', label: 'Position', render: (r) => <span class="cell-title">{r.title}</span> },
              { key: 'status', label: 'Status', render: (r) => <span class="small">{r.status === 'submitted' ? 'Awaiting TALHEX confirmation' : r.status === 'on_hold' ? 'On hold' : 'Search in progress'}</span> },
              { key: 'sla', label: 'Shortlist SLA', render: (r) => <SlaCell sla={r.sla} /> },
            ]} />
        </Card>
      </div>

      <div class="stack-lg">
        <Card title="Actions for you" icon={CheckSquare} pad={false}>
          {d.tasks.length ? <div class="list-rows">
            {d.tasks.map((t, i) => <Link key={i} to={t.link} class="list-row co-task">
              <span class={`co-task-dot tone-${t.tone}`} aria-hidden="true" />
              <span class="grow small">{t.text}</span>
              <ArrowRight size={15} aria-hidden="true" class="muted" />
            </Link>)}
          </div> : <div class="card-body"><p class="muted small">Nothing needs your attention right now.</p></div>}
        </Card>
        <Card title="Interviews" icon={CalendarClock} pad={false}>
          {d.upcomingInterviews.length ? <div class="list-rows">
            {d.upcomingInterviews.map((iv, i) => <Link key={i} to={`/company/recruitment/${iv.requirementId}/candidates/${iv.applicationId}`} class="list-row">
              <span class="co-date-chip" aria-hidden="true">{iv.scheduledAt ? <><b>{formatShortDate(iv.scheduledAt).split(' ')[0]}</b>{formatShortDate(iv.scheduledAt).split(' ')[1]}</> : '—'}</span>
              <span class="grow co-stack-text"><span class="small strong">{iv.displayName}</span><span class="cell-sub">{iv.round} · {iv.requirementTitle}</span>
                <span class="cell-sub">{iv.scheduledAt ? formatDateTime(iv.scheduledAt) : INTERVIEW_STATUS[iv.status]?.label}</span></span>
            </Link>)}
          </div> : <div class="card-body"><p class="muted small">No interviews requested or scheduled.</p></div>}
        </Card>
        {d.reminders.length > 0 && <Card title="Reminders" icon={Bell} pad={false}>
          <div class="list-rows">{d.reminders.map((r, i) => r.docId
            ? <button key={i} type="button" class="list-row co-row-btn" onClick={() => openDocument({ id: r.docId }, { preview: true })}><FileText size={16} aria-hidden="true" class="muted" /><span class="grow small">{r.text}</span></button>
            : <Link key={i} to={r.link} class="list-row"><Bell size={16} aria-hidden="true" class="muted" /><span class="grow small co-stack-text">{r.text}{r.due && <span class="cell-sub">Due {formatDate(r.due)}{r.sample ? ' · sample reminder' : ''}</span>}</span></Link>)}</div>
        </Card>}
        <Note>Counts and lists are calculated live from the workspace data. Unlike the static mock-up, candidates in screening or assessment never appear by name — the client sees them only after the shortlist gate.</Note>
      </div>
    </div>
  </div>;
}

function FinanceOverview({ d }) {
  const billing = useApi('company.billing');
  return <div class="stack-lg">
    <PageHeader title="Company overview" subtitle="Billing, payroll coordination and documents for your finance role." />
    <div class="grid cols-3">
      <MetricCard label="Employees" value={d.metrics.employees ?? '—'} icon={Users} hint="Active and joining soon" />
      <MetricCard label="Plan" value={<span class="co-metric-text">{d.company.planName}</span>} icon={Receipt} hint={d.company.serviceStatus === 'active' ? 'Service active' : 'Service not yet active'} to="/company/settings?tab=billing" />
      <MetricCard label="Reminders" value={d.reminders.length} icon={Bell} hint="Payroll and documents" />
    </div>
    <div class="split">
      <Card title="Invoices" pad={false} actions={<ChevronLink to="/company/settings?tab=billing">Billing & quote</ChevronLink>}>
        <Query q={billing}>{(b) => <Table rows={b.invoices} empty="No invoices yet." columns={[
          { key: 'ref', label: 'Invoice', render: (r) => <span class="cell-title">{r.ref}</span> },
          { key: 'description', label: 'Description' },
          { key: 'issuedAt', label: 'Issued', render: (r) => formatDate(r.issuedAt) },
          { key: 'status', label: 'Status', render: (r) => <Pill tone={r.status === 'Paid' ? 'success' : 'warning'} size="sm">{r.status}</Pill> },
        ]} />}</Query>
      </Card>
      <div class="stack">
        <Card title="Reminders" pad={false}>
          {d.reminders.length ? <div class="list-rows">{d.reminders.map((r, i) => r.docId
            ? <button key={i} type="button" class="list-row co-row-btn" onClick={() => openDocument({ id: r.docId }, { preview: true })}><FileText size={16} aria-hidden="true" class="muted" /><span class="grow small">{r.text}</span></button>
            : <Link key={i} to={r.link} class="list-row"><Bell size={16} class="muted" aria-hidden="true" /><span class="grow small co-stack-text">{r.text}{r.due && <span class="cell-sub">Due {formatDate(r.due)}{r.sample ? ' · sample reminder' : ''}</span>}</span></Link>)}</div>
            : <div class="card-body"><p class="small muted">No reminders.</p></div>}
        </Card>
        <Note kind="privacy">Finance users do not have access to recruitment, candidate dossiers or employee HR files — only billing, finance documents and summary reports.</Note>
      </div>
    </div>
  </div>;
}
