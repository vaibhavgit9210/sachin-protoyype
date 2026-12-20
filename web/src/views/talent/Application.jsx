// Talent portal — one application. Shows the role summary (locked) or company + full role (after the
// shortlist gate), the candidate's field-level consent, and the decisions only the candidate can make.
import { useState } from 'preact/hooks';
import { Building2, CalendarCheck, CalendarClock, CalendarPlus, CheckCircle2, ClipboardCheck, EyeOff, Gift, Lock, LogOut, MessageSquare, ShieldCheck, Sparkles, UserRound } from 'lucide-preact';
import { formatDate, formatDateTime, formatINR, formatLPA, formatSalaryRange } from '../../../../core/format.js';
import { CONSENT_FIELDS, WORK_MODELS } from '../../../../core/workflow.js';
import { navigate, withQuery } from '../../lib/router.jsx';
import { switchWorkspace } from '../../lib/session.js';
import { act, ask, useApi } from '../../lib/store.js';
import { Banner, Button, Card, Checkbox, cx, KV, Locked, Note, PageHeader, Pill, Query, RadioCards, StagePill, Timeline } from '../../ui/index.jsx';
import { interviewIcs, RoleFacts, saveText, StageTrack } from './shared.jsx';

const IDENTITY = CONSENT_FIELDS.filter((f) => f.identity).map((f) => f.key);

// ------------------------------------------------------------------ consent
export function ConsentForm({ app, onDone, submitLabel }) {
  const initial = Object.fromEntries(CONSENT_FIELDS.map((f) => [f.key, !!app.consent?.fields?.[f.key]]));
  const [fields, setFields] = useState(initial);
  const [busy, setBusy] = useState(false);
  const changed = CONSENT_FIELDS.some((f) => fields[f.key] !== initial[f.key]);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const r = await act('talent.giveConsent', { applicationId: app.id, fields }, { success: app.consent ? 'Consent updated' : 'Thank you — your consent has been recorded' });
    setBusy(false);
    if (r) onDone?.(r);
  };
  return <form class="stack" onSubmit={submit}>
    <fieldset class="tl-consent">
      <legend class="sr-only">What you agree to share with the client if you are shortlisted</legend>
      {CONSENT_FIELDS.map((f) => <div key={f.key} class={cx('tl-consent-row', fields[f.key] && 'is-on')}>
        <Checkbox label={<>{f.label}{f.required && <span class="tl-req"> · required</span>}{f.identity && <span class="tl-identity"><EyeOff size={12} aria-hidden="true" /> shared only after you confirm interest</span>}</>} hint={f.identity && /confirm interest/i.test(f.help || '') ? null : f.help}
          checked={fields[f.key]} onChange={(e) => setFields({ ...fields, [f.key]: e.currentTarget.checked })} />
      </div>)}
    </fieldset>
    <p class="small muted">Nothing is shared with any company before you are shortlisted. You can change these choices while the application is open. Consent is recorded with the date and privacy-notice version.</p>
    <div class="row">
      <Button type="submit" icon={ShieldCheck} loading={busy} disabled={!fields.profile || (app.consent && !changed)}>{submitLabel || (app.consent ? 'Save consent' : 'Confirm consent')}</Button>
      {!fields.profile && <span class="small muted">Sharing your experience &amp; skills summary is required to be considered.</span>}
    </div>
  </form>;
}

function ConsentSummary({ app, onEdit }) {
  const f = app.consent.fields;
  return <div class="stack-sm">
    <ul class="tl-consent-chips">
      {CONSENT_FIELDS.map((c) => <li key={c.key} class={f[c.key] ? 'is-on' : 'is-off'}>
        {f[c.key] ? <CheckCircle2 size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
        <span>{c.label}</span><span class="sr-only">{f[c.key] ? ': shared' : ': not shared'}</span>
      </li>)}
    </ul>
    <p class="small muted">Recorded {app.consent.method === 'portal' ? 'by you in the portal' : `by your recruiter (${app.consent.method})`} on {formatDate(app.consent.recordedAt)}.</p>
    {onEdit && <div><Button variant="secondary" size="sm" onClick={onEdit}>Change what I share</Button></div>}
  </div>;
}

// ------------------------------------------------------------------ decisions
function RespondPanel({ app }) {
  const [busy, setBusy] = useState(null);
  const company = app.role.company?.name || 'the company';
  const f = app.consent?.fields || {};
  const willShare = CONSENT_FIELDS.filter((c) => f[c.key]);
  const notShared = CONSENT_FIELDS.filter((c) => !f[c.key]);
  const proceed = async () => { setBusy('p'); await act('talent.respond', { applicationId: app.id, decision: 'proceed' }, { success: `Thanks — ${company} can now see your consented profile` }); setBusy(null); };
  const decline = async () => {
    const v = await ask({ title: `Decline ${company}?`, message: `${company} will not see your name, contact details or CV. This application will close — your talent profile stays active for other roles.`,
      fields: [{ name: 'note', label: 'Reason (optional — seen by your TALHEX recruiter only)', type: 'textarea' }], confirmLabel: 'Decline opportunity', tone: 'danger' });
    if (!v) return;
    setBusy('d'); await act('talent.respond', { applicationId: app.id, decision: 'decline', note: v.note }, { success: 'You declined this opportunity' }); setBusy(null);
  };
  return <section class="card tl-decision tone-gold" aria-labelledby="tl-respond-h">
    <div class="card-body stack">
      <div class="tl-decision-head"><span class="tl-decision-icon"><Sparkles size={20} aria-hidden="true" /></span>
        <div><h2 id="tl-respond-h" class="card-title">You’ve been shortlisted for {app.role.detail?.title || app.role.summary.title}</h2>
          <p class="muted">The company and full role are now visible below. Do you want to proceed with <strong>{company}</strong>?</p></div></div>
      <div class="grid cols-2 tl-share-grid">
        <div><h3 class="tl-mini-h">If you proceed, {company} will see</h3>
          <ul class="tl-share-list is-on">{willShare.map((c) => <li key={c.key}><CheckCircle2 size={14} aria-hidden="true" /><span>{c.label}{IDENTITY.includes(c.key) && <span class="tl-identity-tag">released when you proceed</span>}</span></li>)}</ul></div>
        <div><h3 class="tl-mini-h">Never shared (you didn’t consent)</h3>
          {notShared.length ? <ul class="tl-share-list is-off">{notShared.map((c) => <li key={c.key}><EyeOff size={14} aria-hidden="true" /><span>{c.label}</span></li>)}</ul> : <p class="small muted">You consented to share every field.</p>}</div>
      </div>
      <div class="row">
        <Button icon={CheckCircle2} loading={busy === 'p'} onClick={proceed}>Yes, proceed with {company}</Button>
        <Button variant="danger" loading={busy === 'd'} onClick={decline}>Decline</Button>
      </div>
      <p class="small muted">Not sure? Message your TALHEX recruiter before deciding. Interviews and offers are always arranged through TALHEX.</p>
    </div>
  </section>;
}

function InterviewPanel({ app }) {
  const [slot, setSlot] = useState(null);
  const [busy, setBusy] = useState(false);
  const title = app.role.detail?.title || app.role.summary.title;
  return <>{app.interviews.map((iv) => {
    if (iv.status === 'requested') {
      const choose = async () => { setBusy(true); await act('talent.scheduleInterview', { applicationId: app.id, interviewId: iv.id, slot }, { success: 'Interview confirmed' }); setBusy(false); };
      return <section key={iv.id} class="card tl-decision tone-info"><div class="card-body stack">
        <div class="tl-decision-head"><span class="tl-decision-icon"><CalendarClock size={20} aria-hidden="true" /></span>
          <div><h2 class="card-title">Choose a slot for your {iv.round.toLowerCase()}</h2><p class="muted">{app.role.company?.name} proposed these times · {iv.mode}</p></div></div>
        <RadioCards name={`slot-${iv.id}`} columns={iv.slots.length > 2 ? 3 : 2} value={slot} onChange={setSlot}
          options={iv.slots.map((s) => ({ value: s, label: formatDateTime(s).split(', ').slice(0, 2).join(', '), description: formatDateTime(s).split(', ').slice(2).join(', ') }))} />
        <div class="row"><Button icon={CalendarCheck} disabled={!slot} loading={busy} onClick={choose}>Confirm this slot</Button><span class="small muted">None of these work? Message your recruiter.</span></div>
      </div></section>;
    }
    if (iv.status === 'scheduled') return <section key={iv.id} class="card"><div class="card-body tl-iv">
      <span class="tl-iv-date" aria-hidden="true"><strong>{formatDate(iv.scheduledAt).split(' ')[0]}</strong>{formatDate(iv.scheduledAt).split(' ')[1]}</span>
      <div class="grow"><h2 class="card-title">{iv.round} scheduled</h2><p>{formatDateTime(iv.scheduledAt)} · {iv.mode}</p><p class="small muted">Details and any joining link come from your TALHEX recruiter.</p></div>
      <Button variant="secondary" size="sm" icon={CalendarPlus} onClick={() => saveText(`Interview ${app.ref}.ics`, 'text/calendar', interviewIcs({ id: iv.id, start: iv.scheduledAt, title, mode: iv.mode }))}>Add to calendar</Button>
    </div></section>;
    if (iv.status === 'completed') return <div key={iv.id} class="tl-iv-done"><CheckCircle2 size={16} aria-hidden="true" />{iv.round} completed on {formatDate(iv.scheduledAt)}. Feedback is shared through TALHEX.</div>;
    return null;
  })}</>;
}

function OfferPanel({ app }) {
  const [busy, setBusy] = useState(null);
  const o = app.offer;
  const company = app.role.company?.name || 'the company';
  const accept = async () => {
    const ok = await ask({ title: 'Accept this offer?', message: `${company} will be told you accepted. They then confirm your hire, and you get access to your employee workspace for onboarding.`, confirmLabel: 'Accept offer' });
    if (!ok) return;
    setBusy('a'); await act('talent.respondOffer', { applicationId: app.id, decision: 'accept' }, { success: 'Offer accepted — congratulations!' }); setBusy(null);
  };
  const decline = async () => {
    const ok = await ask({ title: 'Decline this offer?', message: 'This closes the application. Your talent profile stays active.', confirmLabel: 'Decline offer', tone: 'danger' });
    if (!ok) return;
    setBusy('d'); await act('talent.respondOffer', { applicationId: app.id, decision: 'decline' }, { success: 'You declined the offer' }); setBusy(null);
  };
  const details = <KV cols={3} items={[['Designation', o.designation], ['Annual CTC', o.ctc ? <>{formatINR(o.ctc)} <span class="muted">({formatLPA(o.ctc)})</span></> : '—'], ['Proposed joining date', formatDate(o.joiningDate)]]} />;
  if (o.status === 'extended') return <section class="card tl-decision tone-success"><div class="card-body stack">
    <div class="tl-decision-head"><span class="tl-decision-icon"><Gift size={20} aria-hidden="true" /></span><div><h2 class="card-title">{company} has made you an offer</h2><p class="muted">Review the details. The formal offer letter is shared by TALHEX.</p></div></div>
    {details}
    <div class="row"><Button icon={CheckCircle2} loading={busy === 'a'} onClick={accept}>Accept offer</Button><Button variant="danger" loading={busy === 'd'} onClick={decline}>Decline</Button></div>
  </div></section>;
  if (o.status === 'accepted') return <section class="card"><div class="card-body stack-sm">
    <h2 class="card-title"><CheckCircle2 size={18} aria-hidden="true" class="tl-ok" />You accepted the offer</h2>
    {details}
    <p class="small muted">{app.hired ? 'Your hire is confirmed.' : `${company} will confirm your hire. You’ll then receive access to your employee workspace for onboarding, documents and leave.`}</p>
  </div></section>;
  return null;
}

// ------------------------------------------------------------------ role
function RoleSection({ app }) {
  const r = app.role;
  if (r.locked) {
    return <Card title="Role summary" icon={Lock} actions={<Locked>{app.closed ? 'Job details removed' : 'Company revealed after shortlist'}</Locked>}>
      <div class="stack-sm">
        <p class="tl-role-title">{r.summary.title}</p>
        <p class="muted">{r.summary.industry}</p>
        <RoleFacts summary={r.summary} />
        {app.closed
          ? <p class="small muted">Because this application is closed, company and job details are no longer available to you. Your own profile and history are unaffected.</p>
          : <Note kind="privacy">Before the shortlist you see a general role summary only — this protects the client’s confidentiality, and yours. If your recruiter shortlists you, the company name and full job description appear here, and you decide whether to proceed.</Note>}
      </div>
    </Card>;
  }
  const d = r.detail; const c = r.company;
  return <>
    {c && <section class="card tl-company"><div class="card-body stack-sm">
      <div class="row-between"><div class="row"><span class="tl-company-icon"><Building2 size={20} aria-hidden="true" /></span><div><h2 class="card-title">{c.name}</h2><p class="small muted">{[c.industry, c.size && `${c.size} employees`, c.city].filter(Boolean).join(' · ')}</p></div></div>
        <Pill tone="gold" size="sm">Revealed at shortlist</Pill></div>
      {c.about && <p>{c.about}</p>}
      {c.website && <p class="small muted">Website: {c.website}</p>}
    </div></section>}
    <Card title="About the role" icon={ClipboardCheck}>
      <div class="stack">
        <KV cols={3} items={[
          ['Location', `${d.location}${d.workModel ? ` · ${WORK_MODELS[d.workModel] || d.workModel}` : ''}`],
          ['Employment type', d.employmentType],
          ['Experience', d.experienceMin != null ? `${d.experienceMin}–${d.experienceMax} years` : r.summary.experienceBand],
          ['Salary range (annual CTC)', formatSalaryRange(d.salaryMin, d.salaryMax)],
          ['Function', r.summary.function],
          ['Level', r.summary.seniority],
        ]} />
        {d.description && <p>{d.description}</p>}
        {d.responsibilities?.length > 0 && <div><h3 class="tl-mini-h">Responsibilities</h3><ul class="bullets">{d.responsibilities.map((x) => <li key={x}>{x}</li>)}</ul></div>}
        {d.skills?.length > 0 && <div><h3 class="tl-mini-h">Skills</h3><ul class="tl-facts">{d.skills.map((x) => <li key={x} class="tag">{x}</li>)}</ul></div>}
        {d.selectionProcess?.length > 0 && <div><h3 class="tl-mini-h">Selection process</h3><ol class="tl-process">{d.selectionProcess.map((x) => <li key={x}>{x}</li>)}</ol></div>}
      </div>
    </Card>
  </>;
}

// ------------------------------------------------------------------ page
export function TalentApplication({ params, me }) {
  const q = useApi('talent.application', { id: params.id });
  const [editConsent, setEditConsent] = useState(false);
  return <Query q={q}>{(app) => {
    const title = app.role.locked ? app.role.summary.title : app.role.detail?.title || app.role.summary.title;
    const open = !app.terminal;
    const employee = me.memberships.find((m) => m.portal === 'employee');
    const withdraw = async () => {
      const v = await ask({ title: 'Withdraw this application?', message: 'TALHEX will stop considering you for this role and any role-specific access is removed. Your talent profile stays active.',
        fields: [{ name: 'reason', label: 'Reason (optional)', type: 'textarea' }], confirmLabel: 'Withdraw application', tone: 'danger' });
      if (!v) return;
      await act('talent.withdraw', { applicationId: app.id, reason: v.reason }, { success: 'Application withdrawn' });
    };
    const timeline = [...app.timeline].reverse().map((t, i) => ({ at: t.at, title: t.text, tone: i === 0 ? (app.closed ? 'muted' : t.text === 'Shortlisted' ? 'gold' : 'success') : undefined }));
    return <>
      <PageHeader back={{ to: '/talent-portal', label: 'My applications' }} eyebrow={`Application ${app.ref}`} title={title}
        subtitle={app.role.locked ? app.role.summary.industry : app.role.company?.name}
        meta={<><StagePill stage={app.stage} audience="candidate" />{app.role.locked && !app.closed && <Locked>Company revealed after shortlist</Locked>}{app.recruiter && <span class="small muted"><UserRound size={14} aria-hidden="true" class="tl-inline-icon" /> Recruiter: {app.recruiter.name}</span>}</>}
        actions={open && <Button variant="secondary" icon={MessageSquare} to={withQuery('/talent-portal/messages', { new: '1', subject: `${app.ref}: question about ${title}` })}>Message TALHEX</Button>} />
      <div class="card tl-track-card"><div class="card-body"><StageTrack steps={app.progress} /></div></div>
      {app.closed && <div class="mb-16"><Banner tone="neutral" icon={Lock} title={`${app.closed.outcome}${app.closed.closedAt ? ` · ${formatDate(app.closed.closedAt)}` : ''}`}>{app.closed.message}</Banner></div>}
      {app.hired && <div class="mb-16"><Banner tone="success" title={`You joined ${app.role.company?.name}`} actions={employee && <Button size="sm" onClick={() => switchWorkspace(employee.id)}>Open employee workspace</Button>}>Onboarding, documents, leave and HR requests are in your employee workspace.</Banner></div>}
      <div class="split tl-split">
        <div class="stack">
          {app.consentRequired && <section class="card tl-decision tone-warning" aria-labelledby="tl-consent-h"><div class="card-body stack">
            <div class="tl-decision-head"><span class="tl-decision-icon"><ClipboardCheck size={20} aria-hidden="true" /></span>
              <div><h2 id="tl-consent-h" class="card-title">Your consent is needed</h2><p class="muted">A TALHEX recruiter would like to consider you for this role. Choose what may be shared with the client <strong>if</strong> you are shortlisted.</p></div></div>
            <ConsentForm app={app} />
          </div></section>}
          {app.canRespond && <RespondPanel app={app} />}
          {app.interviews?.length > 0 && <InterviewPanel app={app} />}
          {app.offer && <OfferPanel app={app} />}
          {!app.consentRequired && !app.canRespond && open && app.nextStep && <Banner tone="info" title="What happens next">{app.nextStep}</Banner>}
          {app.stage === 'shortlisted' && app.candidateDecision?.status === 'proceed' && !app.nextStep && <Banner tone="success" icon={CheckCircle2} title={`You confirmed interest${app.candidateDecision.at ? ` on ${formatDate(app.candidateDecision.at)}` : ''}`}>
            {app.role.company?.name || 'The company'} can now see the profile you agreed to share. If they would like to meet you, TALHEX arranges the interview and the proposed slots appear here.</Banner>}
          <RoleSection app={app} />
        </div>
        <aside class="stack">
          {app.consent && <Card title="What you agreed to share" icon={ShieldCheck}>
            {editConsent ? <ConsentForm app={app} submitLabel="Save changes" onDone={() => setEditConsent(false)} /> : <ConsentSummary app={app} onEdit={open ? () => setEditConsent(true) : null} />}
          </Card>}
          <Card title="Activity" icon={CalendarClock}><Timeline items={timeline} /></Card>
          {open && <section class="card"><div class="card-body stack-sm">
            <h2 class="card-title">Not interested any more?</h2>
            <p class="small muted">You can withdraw at any stage. Role-specific access is removed, and your talent profile stays.</p>
            <div><Button variant="danger" size="sm" icon={LogOut} onClick={withdraw}>Withdraw application</Button></div>
          </div></section>}
          {app.closed && <Button variant="secondary" onClick={() => navigate('/talent-portal/roles')}>Browse open roles</Button>}
        </aside>
      </div>
    </>;
  }}</Query>;
}
