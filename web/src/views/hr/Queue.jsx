// TALHEX work queue: everything that needs a TALHEX person, grouped by urgency.
import { AlertTriangle, Briefcase, CheckCircle2, ChevronRight, ClipboardCheck, CloudOff, FileWarning, Headset, Hourglass, Inbox, ShieldCheck, Users } from 'lucide-preact';
import { formatDate, plural } from '../../../../core/format.js';
import { PLANS } from '../../../../core/features.js';
import { SERVICE_STATUS } from '../../../../core/workflow.js';
import { Link } from '../../lib/router.jsx';
import { useApi } from '../../lib/store.js';
import { Button, cx, EmptyState, MetricCard, Note, PageHeader, Pill, Query, SlaBadge, Table } from '../../ui/index.jsx';
import { PRIORITY, ReqStatus, Section, StageText, TICKET_STATUS, When } from './shared.jsx';

function Item({ to, title, sub, right, icon: I, tone }) {
  return <Link to={to} class={cx('hr-qitem', tone && `hr-qitem-${tone}`)}>
    {I && <span class="hr-qitem-icon" aria-hidden="true"><I size={16} /></span>}
    <span class="hr-qitem-text"><span class="hr-qitem-title">{title}</span>{sub && <span class="hr-qitem-sub">{sub}</span>}</span>
    {right && <span class="hr-qitem-right">{right}</span>}
    <ChevronRight size={16} aria-hidden="true" class="hr-qitem-chev" />
  </Link>;
}

function List({ items, empty, render }) {
  if (!items?.length) return <p class="hr-empty-line"><CheckCircle2 size={15} aria-hidden="true" />{empty}</p>;
  return <div class="hr-qlist">{items.map(render)}</div>;
}

export function Queue({ me }) {
  const q = useApi('hr.queue');
  const isHr = me.active.role === 'talhex_hr';
  return <Query q={q}>{(d) => {
    const urgentSla = d.slaWatch.filter((r) => ['at_risk', 'missed'].includes(r.sla.state));
    const highTickets = d.tickets.filter((t) => t.priority === 'high');
    const urgentCount = urgentSla.length + d.failedExports.length + highTickets.length + d.dossierChanges.length;
    const pipelineTasks = [
      ...d.consent.map((a) => ({ ...a, group: 'Consent pending', icon: ShieldCheck })),
      ...d.screening.map((a) => ({ ...a, group: 'Screening', icon: ClipboardCheck })),
      ...d.assessment.map((a) => ({ ...a, group: 'Assessment', icon: ClipboardCheck })),
    ];
    const total = urgentCount + d.newRequirements.length + d.readyToShortlist.length + pipelineTasks.length + d.interviews.length + d.pendingCompanies.length + d.tickets.length;
    return <div class="stack-lg">
      <PageHeader title="Work queue" subtitle={total ? `${plural(total, 'item')} across ${isHr ? 'all clients' : 'your assigned requirements'}. Most urgent first.` : 'Nothing needs your attention right now.'}
        actions={<><Button variant="secondary" icon={Briefcase} to="/hr/requirements">Requirements</Button><Button variant="secondary" icon={Users} to="/hr/talent">Talent pool</Button></>} />

      <div class="grid cols-4">
        <MetricCard label="Briefs to confirm" value={d.newRequirements.length} icon={Inbox} tone="info" hint={isHr ? 'Submitted by clients — SLA starts on confirmation' : 'Confirmed by the TALHEX HR manager'} />
        <MetricCard label="SLA at risk or missed" value={urgentSla.length} icon={Hourglass} tone={urgentSla.length ? 'warning' : 'success'} hint={`${d.slaWatch.length} shortlist${d.slaWatch.length === 1 ? '' : 's'} in progress`} />
        <MetricCard label="Ready for shortlist approval" value={d.readyToShortlist.length} icon={ClipboardCheck} tone="gold" hint="Assessment done — run the shortlist checks" />
        <MetricCard label="Open support tickets" value={d.tickets.length} icon={Headset} tone="slate" hint={highTickets.length ? `${highTickets.length} high priority` : 'None high priority'} />
      </div>

      {urgentCount > 0 && <Section title="Needs attention now" count={urgentCount} tone="urgent" description="SLA risks, failed deliveries, sensitive tickets and dossiers changed after approval.">
        <div class="hr-qlist">
          {urgentSla.map((r) => <Item key={r.id} to={`/hr/requirements/${r.id}`} icon={AlertTriangle} tone={r.sla.state === 'missed' ? 'danger' : 'warning'}
            title={`${r.title} — ${r.companyName}`} sub={`${r.sla.detail} Due ${formatDate(r.sla.due)} · ${r.recruiter?.name || 'No recruiter'} · ${r.counts.total} candidates in pipeline`} right={<SlaBadge sla={r.sla} />} />)}
          {d.failedExports.map((j) => <Item key={j.id} to={`/hr/exports?job=${j.id}`} icon={CloudOff} tone="danger" title={`Delivery failed: ${j.ref} — ${j.companyName}`} sub={`${j.scopeLabel} · ${j.error} · attempt ${j.attempts}`} right={<Pill tone="danger">Retry or deliver manually</Pill>} />)}
          {highTickets.map((t) => <Item key={t.id} to={`/hr/support/${t.id}`} icon={Headset} tone="danger" title={`${t.ref}: ${t.subject}`} sub={`${t.companyName} · opened`} right={<Pill tone="danger">{PRIORITY.high.label}</Pill>} />)}
          {d.dossierChanges.map((a) => <Item key={a.applicationId} to={`/hr/applications/${a.applicationId}`} icon={FileWarning} tone="warning" title={`${a.name} (${a.ref}) — dossier changed after approval`}
            sub={`${a.requirementTitle} · ${a.companyName}. The client still sees v${a.dossierVersion} until you approve a new version.`} right={<Pill tone="warning">Re-approve</Pill>} />)}
        </div>
      </Section>}

      <div class="grid cols-2 gap-lg hr-queue-grid">
        <Section title="Briefs awaiting confirmation" count={d.newRequirements.length} description="Confirm the brief, assign a recruiter and start the shortlist SLA.">
          <List items={d.newRequirements} empty={isHr ? 'No briefs waiting.' : 'New briefs are confirmed by the TALHEX HR manager.'} render={(r) => <Item key={r.id} to={`/hr/requirements/${r.id}`} icon={Inbox}
            title={`${r.title} — ${r.companyName}`} sub={`${r.ref} · submitted ${r.submittedAt ? formatDate(r.submittedAt) : '—'}${r.revisionPending ? ' · revised brief' : ''}`}
            right={r.companyServiceStatus !== 'active' ? <Pill tone="warning" size="sm">{SERVICE_STATUS[r.companyServiceStatus]?.label.split(' — ')[0]}</Pill> : <Pill tone="info" size="sm">Ready to confirm</Pill>} />} />
        </Section>

        <Section title="Ready for shortlist approval" count={d.readyToShortlist.length} description="Every check must pass before the shortlist gate opens.">
          <List items={d.readyToShortlist} empty="No candidates waiting for approval." render={(a) => {
            const passed = a.checks.filter((c) => c.ok).length;
            const ok = passed === a.checks.length;
            return <Item key={a.applicationId} to={`/hr/applications/${a.applicationId}`} icon={ClipboardCheck} title={`${a.name} (${a.ref})`} sub={`${a.requirementTitle} · ${a.companyName} · ${a.nextAction.text}`}
              right={<Pill tone={ok ? 'gold' : 'warning'} size="sm">{passed}/{a.checks.length} checks</Pill>} />;
          }} />
        </Section>

        <Section title="Candidate pipeline tasks" count={pipelineTasks.length} description="Consent, screening and assessment work on open applications.">
          <List items={pipelineTasks} empty="No pipeline tasks." render={(a) => <Item key={`${a.group}-${a.applicationId}`} to={`/hr/applications/${a.applicationId}`} icon={a.icon}
            title={`${a.name} (${a.ref})`} sub={`${a.requirementTitle} · ${a.companyName}`} right={<span class="hr-qtag"><span class="muted small">{a.group}</span><span class="small strong">{a.nextAction.text}</span></span>} />} />
        </Section>

        <Section title="Interviews" count={d.interviews.length} description="Scheduling, feedback collection and upcoming interviews.">
          <List items={d.interviews} empty="No interview tasks." render={(a) => <Item key={`${a.interviewId}-${a.task}`} to={`/hr/applications/${a.applicationId}`} icon={Users}
            title={`${a.name} (${a.ref}) — ${a.task}`} sub={`${a.requirementTitle} · ${a.companyName}`} right={<When at={a.since} />} />} />
        </Section>

        <Section title="Waiting on client or candidate" count={d.clientDecisions.length} description="No TALHEX action needed — follow up if it stalls.">
          <List items={d.clientDecisions} empty="Nothing waiting." render={(a) => <Item key={a.applicationId} to={`/hr/applications/${a.applicationId}`} icon={Hourglass}
            title={`${a.name} (${a.ref})`} sub={`${a.requirementTitle} · ${a.companyName}`} right={<span class="hr-qtag"><StageText stage={a.stage} /><span class="small muted">{a.clientAction.actor === 'client' ? 'Client' : 'Candidate'}: {a.clientAction.text}</span></span>} />} />
        </Section>

        <Section title="Open support tickets" count={d.tickets.length} description={isHr ? 'Tickets for your clients and their employees.' : 'Tickets assigned to you.'}>
          <List items={d.tickets} empty="No open tickets." render={(t) => <Item key={t.id} to={`/hr/support/${t.id}`} icon={Headset} title={`${t.ref}: ${t.subject}`} sub={`${t.companyName} · opened ${formatDate(t.createdAt)}`}
            right={<span class="row-sm"><Pill tone={TICKET_STATUS[t.status]?.tone} size="sm">{TICKET_STATUS[t.status]?.label}</Pill>{t.priority === 'high' && <Pill tone="danger" size="sm">High</Pill>}</span>} />} />
        </Section>

        {isHr && <Section title="Clients awaiting activation" count={d.pendingCompanies.length} description="SLA cannot start until the quote is accepted.">
          <List items={d.pendingCompanies} empty="All clients are active." render={(c) => <Item key={c.id} to={`/hr/companies/${c.id}`} icon={Briefcase}
            title={c.name} sub={`${PLANS[c.plan]?.name || c.plan} · signed up ${formatDate(c.createdAt)}`} right={<Pill tone="warning" size="sm">{SERVICE_STATUS[c.status]?.label.split(' — ')[0]}</Pill>} />} />
        </Section>}
      </div>

      <Section title="Shortlist SLA watch" count={d.slaWatch.length} description="Confirmed briefs without a first shortlist, soonest due first. Business days in IST; weekends, listed holidays and on-hold periods are excluded.">
        {d.slaWatch.length ? <Table dense rowKey="id" rows={d.slaWatch} rowHref={(r) => `/hr/requirements/${r.id}`} columns={[
          { key: 'title', label: 'Requirement', render: (r) => <span class="hr-cell-text"><span class="cell-title">{r.title}</span><span class="cell-sub">{r.ref} · {r.companyName}</span></span> },
          { key: 'recruiter', label: 'Recruiter', render: (r) => r.recruiter?.name || <span class="muted">Unassigned</span> },
          { key: 'status', label: 'Status', render: (r) => <ReqStatus r={r} /> },
          { key: 'sla', label: 'SLA', render: (r) => <SlaBadge sla={r.sla} /> },
          { key: 'due', label: 'Target window', render: (r) => r.sla.due ? <span class="nowrap">{formatDate(r.sla.earliest)} – {formatDate(r.sla.due)}</span> : '—' },
          { key: 'pipe', label: 'Pipeline', render: (r) => <span class="small">{r.counts.total} total · {r.counts.assessed} assessed</span> },
        ]} /> : <EmptyState icon={CheckCircle2} title="No shortlists in progress" />}
      </Section>

      <Note>The queue is computed from live records by the service layer (not stored), and only includes requirements and candidates your role can access — recruiters see their assigned requirements; the HR manager sees all clients.</Note>
    </div>;
  }}</Query>;
}
