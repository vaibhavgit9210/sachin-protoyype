// Employee portal — home. One employment record (created once at hire) drives onboarding, documents,
// leave and HR requests for this person at this company only.
import { CalendarDays, CalendarPlus, ClipboardCheck, FileText, Headset, Megaphone, ScrollText, Wallet } from 'lucide-preact';
import { formatDate, formatShortDate, relativeTime } from '../../../../core/format.js';
import { WORK_MODELS } from '../../../../core/workflow.js';
import { Link } from '../../lib/router.jsx';
import { openSupport, useApi } from '../../lib/store.js';
import { Button, Card, ChevronLink, DocActions, EmptyState, PageHeader, Pill, Progress, Query, ReleaseBadge } from '../../ui/index.jsx';
import { firstName } from '../talent/shared.jsx';

export function LeaveBalances({ balances, compact }) {
  return <ul class={`em-balances${compact ? ' is-compact' : ''}`}>
    {balances.map((b) => {
      const left = b.total - b.used;
      return <li key={b.type} class="em-balance">
        <div class="em-balance-top"><span class="em-balance-label">{b.label}</span><span class="em-balance-num"><strong>{left}</strong><span class="muted"> / {b.total} days</span></span></div>
        <div class="progress" role="img" aria-label={`${left} of ${b.total} days available`}><span style={{ width: `${b.total ? Math.round((left / b.total) * 100) : 0}%` }} /></div>
        {!compact && <div class="small muted">{b.used} used</div>}
      </li>;
    })}
  </ul>;
}

// Service text carries ISO dates ("Leave 2026-12-29 → 2026-12-29 …"); show them the way people read dates.
const readableDates = (text) => text.replace(/(\d{4}-\d{2}-\d{2}) → (\d{4}-\d{2}-\d{2})/g, (m, a, b) => (a === b ? formatDate(a) : `${formatShortDate(a)} – ${formatDate(b)}`))
  .replace(/\d{4}-\d{2}-\d{2}/g, (d) => formatDate(d));

export function EmployeeHome({ me }) {
  const q = useApi('employee.home');
  const release = me.flags?.releasePreview || 4;
  return <Query q={q}>{(d) => {
    const e = d.employment;
    const ob = d.onboarding;
    return <>
      <PageHeader eyebrow={e.companyName} title={`Hello, ${firstName(me.user.name)}`}
        subtitle={`${e.title}${e.department ? ` · ${e.department}` : ''} · ${WORK_MODELS[e.workModel] || e.workModel || ''}${e.location ? `, ${e.location}` : ''}`}
        meta={<><span class="tag">Employee code {e.employeeCode}</span><span class="small muted">Joined {formatDate(e.startDate)}{e.managerName ? ` · Manager: ${e.managerName}` : ''}</span></>}
        actions={<><Button variant="secondary" icon={CalendarPlus} to="/employee/leave">Apply for leave</Button><Button variant="secondary" icon={Headset} onClick={() => openSupport('human')}>Contact HR</Button></>} />
      <div class="em-grid">
        <Card title="Onboarding" icon={ClipboardCheck} actions={<ChevronLink to="/employee/onboarding">View</ChevronLink>}>
          <div class="stack-sm">
            <Progress value={ob.mineDone} max={ob.mineTotal || 1} label={`Your tasks: ${ob.mineDone} of ${ob.mineTotal} done`} tone={ob.mineDone === ob.mineTotal ? 'success' : 'plum'} />
            <p class="small muted">Overall (you, {e.companyName.split(' ')[0]} and TALHEX HR): {ob.done} of {ob.total} complete.</p>
            {ob.next.length ? <ul class="list-plain em-next">{ob.next.map((t) => <li key={t.id}><span class="em-dot" aria-hidden="true" />{t.title}<span class="muted small"> · due {formatDate(t.dueDate)}</span></li>)}</ul>
              : <p class="small"><Pill tone="success" size="sm">All your onboarding tasks are done</Pill></p>}
          </div>
        </Card>
        <Card title="Leave balance" icon={CalendarDays} actions={<ChevronLink to="/employee/leave">Leave</ChevronLink>}>
          <LeaveBalances balances={d.leaveBalances} compact />
        </Card>
        <Card title="Waiting on others" icon={Headset}>
          {d.pending.length ? <ul class="list-plain em-pending">{d.pending.map((p, i) => <li key={i}><Link to={p.link}>{readableDates(p.text)}</Link></li>)}</ul>
            : <p class="small muted">Nothing pending. Requests you raise and leave awaiting approval show up here.</p>}
        </Card>
        <Card title="Announcements" icon={Megaphone}>
          {d.announcements.length ? <ul class="list-plain em-ann">{d.announcements.map((a) => <li key={a.id}><div class="strong">{a.title}</div><p class="small">{a.body}</p><time class="xsmall muted">{relativeTime(a.at)}</time></li>)}</ul>
            : <EmptyState icon={Megaphone} title="No announcements" />}
        </Card>
        <Card title="Policies" icon={ScrollText} actions={<ChevronLink to="/employee/documents">Documents</ChevronLink>}>
          <ul class="list-plain em-policies">{d.policies.map((p) => <li key={p.id}>
            <div class="grow"><div class="strong">{p.title}</div><div class="small">{!p.requiresAck ? <Pill tone="neutral" size="sm" icon={false}>For reference</Pill> : p.acknowledged ? <Pill tone="success" size="sm">Acknowledged</Pill> : <Pill tone="warning" size="sm">Please read and acknowledge</Pill>}<span class="muted"> · v{p.version}</span></div></div>
            <DocActions doc={p} label="PDF" />
          </li>)}</ul>
        </Card>
        <Card title="Payslip" icon={Wallet} actions={<ReleaseBadge release={3} />}>
          {d.payslipsAvailable
            ? d.latestPayslip ? <div class="stack-sm"><div class="strong">{d.latestPayslip.title}</div><p class="small muted">Published {formatDate(d.latestPayslip.updatedAt)}</p><DocActions doc={d.latestPayslip} /><ChevronLink to="/employee/payslips">All payslips</ChevronLink></div>
              : <p class="small muted">No payslips published yet.</p>
            : <p class="small muted">Payslips arrive in Release 3 (you are previewing Release {release}).</p>}
        </Card>
      </div>
      <p class="small muted mt-24"><FileText size={13} aria-hidden="true" class="tl-inline-icon" /> Your HR requests are private to you and TALHEX HR. {e.companyName} admins see your employment record, leave and onboarding — not your requests.</p>
    </>;
  }}</Query>;
}
