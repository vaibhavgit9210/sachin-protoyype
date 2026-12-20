// Talent portal — My applications. Makes the shortlist gate visible: before shortlist a candidate sees
// only a general role summary (company locked); after shortlist, the company and full role.
import { ArrowRight, Briefcase, CalendarClock, CheckCircle2, ClipboardCheck, FileText, Gift, Lock, MessageSquare, Search, ShieldCheck, Sparkles } from 'lucide-preact';
import { formatDate, formatDateTime } from '../../../../core/format.js';
import { Link } from '../../lib/router.jsx';
import { switchWorkspace } from '../../lib/session.js';
import { useApi } from '../../lib/store.js';
import { Banner, Button, Card, ChevronLink, cx, EmptyState, Locked, Note, PageHeader, Progress, Query, StagePill } from '../../ui/index.jsx';
import { firstName, RoleFacts, StageTrack } from './shared.jsx';

/** The single most important thing the candidate needs to do for an application (or null). */
export function actionFor(a) {
  if (a.consentRequired) return { tone: 'warning', icon: ClipboardCheck, title: 'Consent needed', text: 'Review what you agree to share before TALHEX can consider you.', cta: 'Review consent' };
  if (a.canRespond) return { tone: 'gold', icon: Sparkles, title: `You’ve been shortlisted${a.role.company ? ` by ${a.role.company.name}` : ''}`, text: 'See the company and full role, then confirm whether you want to proceed.', cta: 'Review and respond' };
  const iv = a.interviews?.find((i) => i.status === 'requested');
  if (iv) return { tone: 'info', icon: CalendarClock, title: 'Choose an interview slot', text: `${iv.round} · ${iv.mode}`, cta: 'Choose a slot' };
  if (a.offer?.status === 'extended') return { tone: 'success', icon: Gift, title: 'You have an offer', text: `${a.offer.designation} — review and respond.`, cta: 'Review offer' };
  return null;
}

function ApplicationCard({ a }) {
  const action = actionFor(a);
  const s = a.role.summary;
  const upcoming = a.interviews?.find((i) => i.status === 'scheduled');
  return <article class={cx('tl-app', action && `has-action tone-${action.tone}`, a.stage === 'shortlisted' && 'is-shortlisted')}>
    <div class="tl-app-main">
      <div class="tl-app-head">
        <div class="grow">
          <h3 class="tl-app-title"><Link to={`/talent-portal/applications/${a.id}`}>{a.role.locked ? s.title : a.role.detail?.title || s.title}</Link></h3>
          <div class="tl-app-company">
            {a.role.locked
              ? <><span class="muted">{s.industry}</span><Locked>Company revealed after shortlist</Locked></>
              : <strong>{a.role.company?.name}</strong>}
          </div>
        </div>
        <StagePill stage={a.stage} audience="candidate" />
      </div>
      <RoleFacts summary={s} />
      <StageTrack steps={a.progress} compact />
      {action
        ? <div class={cx('tl-app-action', `tone-${action.tone}`)}>
          <action.icon size={18} aria-hidden="true" />
          <div class="grow"><strong>{action.title}</strong><span>{action.text}</span></div>
          <Button size="sm" to={`/talent-portal/applications/${a.id}`} iconRight={ArrowRight}>{action.cta}</Button>
        </div>
        : <div class="tl-app-foot">
          <p class="muted small">{upcoming ? <>Interview scheduled: <strong>{formatDateTime(upcoming.scheduledAt)}</strong></> : a.offer?.status === 'accepted' ? 'You accepted the offer. The company will confirm your joining — you’ll then get employee access.' : a.stage === 'shortlisted' && a.candidateDecision?.status === 'proceed' && !a.nextStep ? `You confirmed interest — ${a.role.company?.name || 'the company'} can now see the profile you agreed to share.` : a.nextStep || `Last update ${formatDate(a.updatedAt)}`}</p>
          <ChevronLink to={`/talent-portal/applications/${a.id}`}>Details</ChevronLink>
        </div>}
    </div>
  </article>;
}

function ClosedCard({ a }) {
  return <li class="tl-closed">
    <div class="grow">
      <div class="tl-closed-title">{a.role.summary.title}<span class="muted"> · {a.ref}</span></div>
      <div class="muted small">{a.closed?.outcome || a.stageLabel} {a.closed?.closedAt ? `on ${formatDate(a.closed.closedAt)}` : ''} · role-specific access removed</div>
    </div>
    <StagePill stage={a.stage} audience="candidate" size="sm" />
    <ChevronLink to={`/talent-portal/applications/${a.id}`}>View</ChevronLink>
  </li>;
}

export function TalentHome({ me }) {
  const q = useApi('talent.home');
  return <Query q={q}>{(d) => {
    const active = d.applications.filter((a) => !a.terminal);
    const hired = d.applications.filter((a) => a.hired);
    const closed = d.applications.filter((a) => a.terminal && !a.hired);
    const employee = me.memberships.find((m) => m.portal === 'employee');
    return <>
      <PageHeader eyebrow="Talent portal" title={`Welcome back, ${firstName(me.user.name)}`}
        subtitle="Track your applications with TALHEX. Company details stay private until you’re shortlisted — and your identity is shared only after you confirm interest." />
      {d.actionNeeded > 0 && <div class="mb-16"><Banner tone="warning" title={`${d.actionNeeded} ${d.actionNeeded === 1 ? 'application needs' : 'applications need'} your attention`}>Look for the highlighted cards below.</Banner></div>}
      <div class="split tl-split">
        <div class="stack-lg">
          <section class="stack" aria-labelledby="tl-active-h">
            <div class="row-between"><h2 id="tl-active-h" class="section-title">Active applications <span class="muted">({active.length})</span></h2><Button variant="ghost" size="sm" icon={Search} to="/talent-portal/roles">Browse open roles</Button></div>
            {active.length ? active.map((a) => <ApplicationCard key={a.id} a={a} />)
              : <div class="card"><EmptyState icon={Briefcase} title="No active applications" action={<Button to="/talent-portal/roles" variant="secondary">See open roles</Button>}>When a TALHEX recruiter considers you for a role, or you express interest in an open role, it appears here.</EmptyState></div>}
          </section>
          {hired.length > 0 && <section class="stack" aria-labelledby="tl-hired-h">
            <h2 id="tl-hired-h" class="section-title">Hired</h2>
            {hired.map((a) => <article key={a.id} class="tl-app is-hired"><div class="tl-app-main">
              <div class="tl-app-head"><div class="grow"><h3 class="tl-app-title"><Link to={`/talent-portal/applications/${a.id}`}>{a.role.detail?.title || a.role.summary.title}</Link></h3><div class="tl-app-company"><strong>{a.role.company?.name}</strong></div></div><StagePill stage="hired" audience="candidate" /></div>
              <div class="tl-app-action tone-success"><CheckCircle2 size={18} aria-hidden="true" /><div class="grow"><strong>Congratulations — you joined {a.role.company?.name}</strong><span>Your onboarding, documents, leave and HR requests are in your employee workspace.</span></div>
                {employee && <Button size="sm" variant="secondary" onClick={() => switchWorkspace(employee.id)}>Open employee workspace</Button>}</div>
            </div></article>)}
          </section>}
          {closed.length > 0 && <section class="card" aria-labelledby="tl-closed-h">
            <div class="card-head"><div><h2 id="tl-closed-h" class="card-title">Closed</h2><p class="card-subtitle">Job details for closed applications are no longer available to you. Your talent profile stays active.</p></div></div>
            <div class="card-body"><ul class="list-plain tl-closed-list">{closed.map((a) => <ClosedCard key={a.id} a={a} />)}</ul></div>
          </section>}
        </div>
        <aside class="stack">
          <Card title="Your profile" icon={FileText}>
            <div class="stack-sm">
              <Progress value={d.completeness} label="Profile completeness" tone={d.completeness >= 80 ? 'success' : 'plum'} />
              <p class="small muted">{d.hasCv ? 'Your CV is on file.' : 'Add your CV so recruiters can consider you faster.'} A complete profile helps TALHEX match you to the right roles.</p>
              <Button variant="secondary" size="sm" to="/talent-portal/profile">{d.completeness >= 100 ? 'View profile' : 'Complete profile'}</Button>
            </div>
          </Card>
          <section class="card tl-gate-card"><div class="card-body stack-sm">
            <h2 class="card-title"><ShieldCheck size={18} aria-hidden="true" />How your privacy is protected</h2>
            <ol class="tl-steps-mini">
              <li><span>1</span><div><strong>Under review</strong><small>You see a general role summary. The company stays confidential.</small></div></li>
              <li><span class="is-gold">2</span><div><strong>Shortlisted</strong><small>You see the company and the full role.</small></div></li>
              <li><span>3</span><div><strong>You decide</strong><small>Your name, contact details and CV are shared only if you confirm interest.</small></div></li>
              <li><span>4</span><div><strong>Interview &amp; offer</strong><small>People make every decision — never an algorithm.</small></div></li>
            </ol>
            <Link to="/talent-portal/privacy" class="small">Manage privacy &amp; consent</Link>
          </div></section>
          <div class="grid cols-2 tl-mini-metrics">
            <Link to="/talent-portal/roles" class="metric-card is-link"><div class="metric-top"><span class="metric-icon"><Search size={18} aria-hidden="true" /></span><span class="metric-label">Open roles</span></div><div class="metric-value">{d.openRoles}</div></Link>
            <Link to="/talent-portal/messages" class="metric-card is-link"><div class="metric-top"><span class="metric-icon"><MessageSquare size={18} aria-hidden="true" /></span><span class="metric-label">Messages</span></div><div class="metric-value">{d.messages}</div></Link>
          </div>
          <Note>Candidate-facing stage names come from the same workflow definition the recruiters and clients use, so the three views can never drift apart.</Note>
          <p class="small muted tl-lock-legend"><Lock size={13} aria-hidden="true" /> = company details are confidential until shortlist.</p>
        </aside>
      </div>
    </>;
  }}</Query>;
}
