import { useMemo, useState } from 'preact/hooks';
import { BadgeCheck, CalendarPlus, CheckCircle2, ClipboardCheck, FileText, Handshake, Lock, Mail, MessageSquarePlus, Phone, ShieldCheck, ThumbsUp, UserCheck, UserX } from 'lucide-preact';
import { formatDate, formatDateTime, formatINR, formatLPA, plural } from '../../../../core/format.js';
import { CLIENT_FEEDBACK } from '../../../../core/workflow.js';
import { navigate } from '../../lib/router.jsx';
import { act, ask, useApi } from '../../lib/store.js';
import { Avatar, Banner, Button, Card, DocActions, Field, FileIcon, Input, KV, Modal, Note, PageHeader, Pill, Query, RadioCards, Select, StagePill, Textarea, Timeline } from '../../ui/index.jsx';
import { DecisionPill, FeedbackPill, INTERVIEW_STATUS, istToIso, IV_OUTCOME, NextAction, nextWeekdays, protoNow, Redacted } from './shared.jsx';
import { modulesFor } from '../../layouts/AppLayout.jsx';

export function Dossier({ me, params }) {
  const q = useApi('dossier.get', { applicationId: params.appId });
  return <Query q={q}>{(d) => <DossierView d={d} me={me} />}</Query>;
}

const redactionFor = (d, field) => d.redactions.find((r) => r.field === field);

function DossierView({ d, me }) {
  const a = d.allowedActions || {};
  const [modal, setModal] = useState(null); // 'feedback' | 'interview' | 'ivfeedback' | 'offer'
  const [hired, setHired] = useState(null);
  const hireKey = useMemo(() => `hire-${d.applicationId}-${Math.random().toString(36).slice(2, 10)}`, [d.applicationId]);
  const backTo = `/company/recruitment/${d.requirementId}`;
  const closed = ['rejected', 'withdrawn', 'closed'].includes(d.stage);

  const reject = async () => {
    const v = await ask({ title: `Mark ${d.displayName} as not selected?`, tone: 'danger', confirmLabel: 'Close application',
      message: 'The application closes and your access to this dossier is revoked immediately. The candidate is told the outcome (not your note) and keeps their talent profile.',
      fields: [{ name: 'reason', label: 'Reason (shared with TALHEX)', type: 'textarea', required: true, minLength: 5, placeholder: 'e.g. Strong profile but limited enterprise pricing experience' }] });
    if (!v) return;
    const r = await act('client.reject', { applicationId: d.applicationId, reason: v.reason.trim() }, { success: `${d.ref} closed — dossier access revoked.` });
    if (r) navigate(backTo);
  };
  const confirmHire = async () => {
    const v = await ask({ title: `Confirm hire: ${d.displayName}`, confirmLabel: 'Confirm hire',
      message: <>This creates one employment record at {d.companyName}, starts the onboarding checklist and gives {d.displayName.split(' ')[0]} employee access. Other open applications close automatically if all openings are filled.</>,
      fields: [{ name: 'startDate', label: 'Start date', type: 'date', required: true, value: d.offer?.joiningDate || '' }] });
    if (!v) return;
    const r = await act('hire.confirm', { applicationId: d.applicationId, startDate: v.startDate, idempotencyKey: hireKey }, { success: (x) => x.duplicate ? 'Hire was already confirmed — the existing employment record was returned (no duplicate created).' : 'Hire confirmed. Onboarding has started.' });
    if (r) setHired(r);
  };

  return <div class="stack-lg">
    <PageHeader back={{ to: backTo, label: d.requirementTitle }} eyebrow={`${d.ref} · Candidate dossier`}
      title={<span class="co-dossier-title"><Avatar name={d.displayName} size={44} locked={!d.identityReleased} tone={d.identityReleased ? 'gold' : 'muted'} />{d.displayName}</span>}
      meta={<>
        <StagePill stage={d.stage} />
        {d.stage === 'shortlisted' && <DecisionPill decision={d.candidateDecision} />}
        {d.approved && <span class="small muted"><BadgeCheck size={14} aria-hidden="true" class="co-inline-icon" /> Dossier v{d.approved.version} approved by {d.approved.approvedByName} on {formatDate(d.approved.approvedAt)}</span>}
      </>} />

    {hired && <Banner tone="success" title={hired.duplicate ? 'Hire already confirmed' : 'Hire confirmed'} actions={<Button size="sm" variant="secondary" to={`/company/employees/${hired.employment.id}`}>View employee</Button>}>
      {hired.employment.personName} · {hired.employment.employeeCode} · {hired.employment.title} · starts {formatDate(hired.employment.startDate)}. {hired.duplicate ? 'No duplicate record was created.' : 'Onboarding checklist and employee access created.'}
    </Banner>}
    {!hired && d.stage === 'hired' && <Banner tone="success" title="Hired through TALHEX" actions={modulesFor(me).some((m) => m.key === 'employees') && <Button size="sm" variant="secondary" to={d.employmentId ? `/company/employees/${d.employmentId}` : '/company/employees'}>{d.employmentId ? 'View employee' : 'Open employees'}</Button>}>
      The candidate accepted the offer and the hire is confirmed. This dossier stays available as the hiring record.
    </Banner>}
    {!d.identityReleased && <Banner tone="info" icon={Lock} title="Blind shortlist — identity not yet released">Name, contact details, current employer and CV are shared once the candidate confirms interest in this role at {d.companyName.replace(/\.$/, "")}. You can review the consented profile, screening and assessments now.</Banner>}
    {closed && <Banner tone="neutral" title="Application closed">Access to this dossier has been revoked.</Banner>}

    {!closed && <Card class="co-decision">
      <div class="co-decision-row">
        <div class="grow">
          <div class="co-label">Next step</div>
          <NextAction action={d.nextAction} />
        </div>
        <div class="co-decision-actions">
          {a.feedback && <Button variant="secondary" icon={ThumbsUp} onClick={() => setModal('feedback')}>Give feedback</Button>}
          {(a.requestInterview || a.requestInterviewBlockedReason) && <Button variant={a.requestInterview ? 'primary' : 'secondary'} icon={CalendarPlus} disabled={!a.requestInterview} title={a.requestInterviewBlockedReason || undefined} onClick={() => setModal('interview')}>Request interview</Button>}
          {a.interviewFeedback && <Button icon={MessageSquarePlus} onClick={() => setModal('ivfeedback')}>Add interview feedback</Button>}
          {(a.approveOffer || (d.stage === 'interview' && a.approveOfferBlockedReason)) && <Button variant={a.approveOffer ? 'primary' : 'secondary'} icon={Handshake} disabled={!a.approveOffer} title={a.approveOfferBlockedReason || undefined} onClick={() => setModal('offer')}>Approve offer</Button>}
          {a.confirmHire && !hired && <Button icon={UserCheck} onClick={confirmHire}>Confirm hire</Button>}
          {a.reject && <Button variant="danger" icon={UserX} onClick={reject}>Not selected</Button>}
        </div>
      </div>
      {(a.requestInterviewBlockedReason || (d.stage === 'interview' && a.approveOfferBlockedReason)) && <p class="xsmall muted co-blocked">{a.requestInterviewBlockedReason || a.approveOfferBlockedReason}</p>}
    </Card>}

    <div class="split wide-side">
      <div class="stack-lg">
        <Card title="Profile" icon={FileText}>
          {d.profile ? <div class="stack">
            <div class="co-headline">{d.profile.headline}</div>
            <KV cols={3} items={[
              ['Experience', d.profile.experienceYears != null ? plural(d.profile.experienceYears, 'year') : '—'],
              ['Location', d.profile.city],
              ['Education', d.profile.education || '—'],
            ]} />
            {d.profile.summary && <p class="co-prose">{d.profile.summary}</p>}
            {d.profile.skills?.length > 0 && <div class="row-sm">{d.profile.skills.map((s) => <span key={s} class="tag">{s}</span>)}</div>}
          </div> : <Redacted label="Profile summary" reason={redactionFor(d, 'profile')?.reasonText} />}
        </Card>

        {d.recommendation && <Card title="TALHEX recruiter recommendation" icon={ShieldCheck} class="co-reco">
          <p class="co-prose">{d.recommendation.text}</p>
          <p class="xsmall muted mt-8">{d.recommendation.byName} · {formatDate(d.recommendation.at)} · A recommendation, not a decision — the hiring decision is yours.</p>
        </Card>}

        <Card title="Screening" icon={ClipboardCheck}>
          {d.screening ? <div class="stack-sm">
            <div class="row-sm"><Pill tone={d.screening.outcome === 'pass' ? 'success' : d.screening.outcome === 'hold' ? 'warning' : 'danger'}>{d.screening.outcomeLabel}</Pill><span class="xsmall muted">{d.screening.byName} · {formatDate(d.screening.at)}</span></div>
            <p class="co-prose">{d.screening.summary}</p>
            {d.screening.checks?.length > 0 && <ul class="co-checks">{d.screening.checks.map((c) => <li key={c.name}><CheckCircle2 size={15} aria-hidden="true" />{c.name}: <strong>{c.result}</strong></li>)}</ul>}
          </div> : <p class="small muted">Screening not recorded.</p>}
        </Card>

        <Card title="Assessments" icon={BadgeCheck}>
          {d.assessments === null ? <Redacted label="Assessment results" reason={redactionFor(d, 'assessments')?.reasonText} />
            : d.assessments.length ? <div class="co-assessments">
              {d.assessments.map((x) => <div key={x.id} class="co-assessment">
                <div class="row-between"><strong>{x.name}</strong><span class="score">{x.score}/{x.maxScore}</span></div>
                <div class="co-bar" aria-hidden="true"><span style={{ width: `${Math.round((x.score / x.maxScore) * 100)}%` }} /></div>
                <div class="xsmall muted">{x.type} · {x.result} · Source: {x.source}{x.byName ? ` · Recorded by ${x.byName}` : ''}</div>
                {x.notes && <p class="small">{x.notes}</p>}
              </div>)}
            </div>
            : d.assessmentWaiver ? <p class="small"><strong>Assessment waived:</strong> {d.assessmentWaiver.reason}</p>
            : <p class="small muted">No assessment recorded.</p>}
        </Card>

        {d.interviews.length > 0 && <Card title="Interviews" icon={CalendarPlus}>
          <div class="stack">{d.interviews.slice().reverse().map((iv) => <div key={iv.id} class="co-interview">
            <div class="row-between"><strong>{iv.round}</strong><Pill tone={INTERVIEW_STATUS[iv.status]?.tone} size="sm">{INTERVIEW_STATUS[iv.status]?.label || iv.status}</Pill></div>
            <div class="small muted">{iv.mode}{iv.panel?.length ? ` · Panel: ${iv.panel.join(', ')}` : ''} · Requested by {iv.requestedByName} {formatDate(iv.requestedAt)}</div>
            {iv.scheduledAt ? <div class="small"><strong>{formatDateTime(iv.scheduledAt)}</strong></div>
              : iv.status === 'requested' && <div class="small">Proposed: {iv.slots.map((s) => formatDateTime(s)).join(' · ')}</div>}
            {iv.notes && <p class="small muted">{iv.notes}</p>}
            {iv.feedback.map((f) => <div key={f.id} class="co-feedback"><Pill tone={IV_OUTCOME[f.outcome]?.tone} size="sm">{IV_OUTCOME[f.outcome]?.label}</Pill><span class="small">{f.notes}</span><span class="xsmall muted">{f.byName} · {formatDate(f.at)}</span></div>)}
          </div>)}</div>
        </Card>}

        {d.offer && <Card title="Offer" icon={Handshake}>
          <KV cols={3} items={[
            ['Status', <Pill tone={d.offer.status === 'accepted' ? 'success' : d.offer.status === 'declined' ? 'muted' : 'slate'} size="sm">{d.stage === 'hired' ? 'Accepted — hired' : d.offer.label}</Pill>],
            ['Designation', d.offer.designation],
            ['Annual CTC', `${formatINR(d.offer.ctc)} (${formatLPA(d.offer.ctc)})`],
            ['Joining date', formatDate(d.offer.joiningDate)],
            ['Authorised by', `${d.offer.approvedByName} · ${formatDate(d.offer.approvedAt)}`],
            d.offer.respondedAt && ['Candidate responded', formatDate(d.offer.respondedAt)],
          ]} />
        </Card>}

        {d.clientFeedback.length > 0 && <Card title="Your team’s feedback">
          <div class="stack-sm">{d.clientFeedback.slice().reverse().map((f) => <div key={f.id} class="co-feedback"><FeedbackPill feedback={f} /><span class="small">{f.comment || <span class="muted">No comment</span>}</span><span class="xsmall muted">{f.byName} · {formatDate(f.at)}</span></div>)}</div>
        </Card>}
      </div>

      <div class="stack-lg">
        <Card title="Key details">
          <div class="stack-sm">
            <DetailRow label="Contact" value={d.contact && <span class="stack-sm"><span><Mail size={13} aria-hidden="true" class="co-inline-icon" /> {d.contact.email}</span><span><Phone size={13} aria-hidden="true" class="co-inline-icon" /> {d.contact.phone}</span></span>} red={redactionFor(d, 'contact')} />
            <DetailRow label="Current employer" value={d.currentEmployer} red={redactionFor(d, 'currentEmployer')} />
            <DetailRow label="Notice period" value={d.noticePeriodDays != null ? `${d.noticePeriodDays} days` : null} red={redactionFor(d, 'noticePeriod')} />
            <DetailRow label="Current / expected CTC" value={d.salary && `${formatLPA(d.salary.currentCtc)} → ${formatLPA(d.salary.expectedCtc)}`} red={redactionFor(d, 'salary')} />
          </div>
        </Card>
        <Card title="Documents" pad={false}>
          <div class="list-rows">{d.documents.map((doc) => <div key={doc.kind} class="list-row co-doc-row">
            <FileIcon name={doc.filename} />
            <span class="co-stack-text"><span class="small strong">{doc.title}</span><span class="cell-sub">{doc.available ? doc.filename : <><Lock size={12} class="co-inline-icon" aria-label="Not available" />{doc.reason}</>}</span></span>
            {doc.available && <DocActions doc={{ id: doc.id, filename: doc.filename, title: doc.title, mime: doc.filename.endsWith('.pdf') ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }} />}
          </div>)}</div>
          <div class="card-body"><p class="xsmall muted">Generated from the approved dossier version. Every view and download is logged.</p></div>
        </Card>
        {d.redactions.length > 0 && <Card title="Withheld information">
          <ul class="co-redactions">{d.redactions.map((r) => <li key={r.field}><Lock size={13} aria-hidden="true" /><span><strong>{r.label}</strong><span class="xsmall muted">{r.reasonText}</span></span></li>)}</ul>
        </Card>}
        <Card title="Access">
          <p class="small">{d.grant ? <>Shared with {d.companyName} on {formatDate(d.grant.grantedAt)} after TALHEX approved the shortlist.</> : 'Access record unavailable.'}</p>
          <p class="xsmall muted mt-8">Access is revoked automatically if the application closes. Views and downloads are recorded in the audit log.</p>
        </Card>
        <Card title="History">
          <Timeline items={d.timeline.slice().reverse().map((t) => ({ at: t.at, title: t.text }))} />
        </Card>
        <Note>The client sees the <strong>approved snapshot</strong> of the dossier. If the candidate updates their profile, TALHEX re-approves before anything changes here.</Note>
      </div>
    </div>

    <FeedbackModal open={modal === 'feedback'} onClose={() => setModal(null)} d={d} />
    <InterviewModal open={modal === 'interview'} onClose={() => setModal(null)} d={d} me={me} />
    <InterviewFeedbackModal open={modal === 'ivfeedback'} onClose={() => setModal(null)} d={d} />
    <OfferModal open={modal === 'offer'} onClose={() => setModal(null)} d={d} me={me} />
  </div>;
}

function DetailRow({ label, value, red }) {
  return <div class="co-detail-row">
    <div class="co-label">{label}</div>
    {value ? <div class="small">{value}</div> : red ? <div class="redacted"><Lock size={12} aria-hidden="true" />{red.reasonText}</div> : <div class="small muted">—</div>}
  </div>;
}

function FeedbackModal({ open, onClose, d }) {
  const [decision, setDecision] = useState('interested');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await act('client.feedback', { applicationId: d.applicationId, decision, comment: comment.trim() }, { success: 'Feedback shared with your TALHEX recruiter.' });
    setBusy(false);
    if (r) { setComment(''); onClose(); }
  };
  return <Modal open={open} onClose={onClose} title="Give feedback" description="Your recruiter uses this to refine the search. It is not shown to the candidate."
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save}>Share feedback</Button></>}>
    <div class="stack">
      <RadioCards name="fb" columns={3} value={decision} onChange={setDecision} options={Object.entries(CLIENT_FEEDBACK).map(([value, f]) => ({ value, label: f.label }))} />
      <Field label="Comment" optional><Textarea rows={3} value={comment} onInput={(e) => setComment(e.currentTarget.value)} placeholder="What stood out? Any concerns to explore at interview?" /></Field>
    </div>
  </Modal>;
}

function InterviewModal({ open, onClose, d, me }) {
  const days = nextWeekdays(protoNow(me), 3);
  const [round, setRound] = useState(`Interview round ${d.interviews.length + 1}`);
  const [mode, setMode] = useState('Video call');
  const [slots, setSlots] = useState([`${days[0]}T11:00`, `${days[1]}T15:00`, `${days[2]}T11:00`]);
  const [panel, setPanel] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await act('client.requestInterview', { applicationId: d.applicationId, round: round.trim(), mode, slots: slots.filter(Boolean).map(istToIso), panel: panel.split(',').map((x) => x.trim()).filter(Boolean), notes: notes.trim() }, { success: 'Interview requested — the candidate will choose a slot.' });
    setBusy(false);
    if (r) onClose();
  };
  return <Modal open={open} onClose={onClose} title={`Request an interview with ${d.displayName}`} description="Propose up to three slots. The candidate picks one; you’ll be notified when it’s confirmed." size="md"
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save} disabled={!slots.some(Boolean)}>Send request</Button></>}>
    <div class="stack">
      <div class="form-grid">
        <Field label="Round"><Input value={round} onInput={(e) => setRound(e.currentTarget.value)} /></Field>
        <Field label="Format"><Select value={mode} onChange={(e) => setMode(e.currentTarget.value)} options={['Video call', 'In person', 'Phone']} /></Field>
      </div>
      <Field label="Proposed slots (IST)" hint="Times are in India Standard Time.">
        <div class="stack-sm">{slots.map((s, i) => <Input key={i} type="datetime-local" value={s} aria-label={`Slot ${i + 1}`} onInput={(e) => setSlots(slots.map((x, j) => (j === i ? e.currentTarget.value : x)))} />)}</div>
      </Field>
      <Field label="Interview panel" optional hint="Names, comma separated"><Input value={panel} onInput={(e) => setPanel(e.currentTarget.value)} placeholder="e.g. Vikram Desai, Priya Menon" /></Field>
      <Field label="Notes for the candidate" optional><Textarea rows={2} value={notes} onInput={(e) => setNotes(e.currentTarget.value)} /></Field>
    </div>
  </Modal>;
}

function InterviewFeedbackModal({ open, onClose, d }) {
  const scheduled = d.interviews.filter((iv) => iv.status === 'scheduled');
  const [ivId, setIvId] = useState(null);
  const [outcome, setOutcome] = useState('positive');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const target = ivId || scheduled[0]?.id;
  const save = async () => {
    setBusy(true);
    const r = await act('client.interviewFeedback', { applicationId: d.applicationId, interviewId: target, outcome, notes: notes.trim() }, { success: 'Interview feedback recorded.' });
    setBusy(false);
    if (r) { setNotes(''); onClose(); }
  };
  return <Modal open={open} onClose={onClose} title="Interview feedback" description="Recorded against the interview and included in Interview Notes for your records."
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save} disabled={notes.trim().length < 10 || !target}>Save feedback</Button></>}>
    <div class="stack">
      {scheduled.length > 1 && <Field label="Interview"><Select value={target} onChange={(e) => setIvId(e.currentTarget.value)} options={scheduled.map((iv) => ({ value: iv.id, label: `${iv.round} — ${formatDateTime(iv.scheduledAt)}` }))} /></Field>}
      <RadioCards name="ivo" columns={3} value={outcome} onChange={setOutcome} options={Object.entries(IV_OUTCOME).map(([value, o]) => ({ value, label: o.label }))} />
      <Field label="Notes" required hint="At least 10 characters. Focus on job-relevant evidence."><Textarea rows={4} value={notes} onInput={(e) => setNotes(e.currentTarget.value)} /></Field>
    </div>
  </Modal>;
}

function OfferModal({ open, onClose, d, me }) {
  const defaultJoin = new Date(protoNow(me).getTime() + 30 * 86400000).toISOString().slice(0, 10);
  const [designation, setDesignation] = useState(d.requirementTitle);
  const [lpa, setLpa] = useState(d.salary?.expectedCtc ? String(d.salary.expectedCtc / 100000) : '');
  const [joiningDate, setJoiningDate] = useState(defaultJoin);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const ctc = Math.round(Number(lpa) * 100000);
  const save = async () => {
    setBusy(true);
    const r = await act('client.approveOffer', { applicationId: d.applicationId, designation: designation.trim(), ctc, joiningDate, notes: notes.trim() }, { success: 'Offer authorised. TALHEX will share it with the candidate.' });
    setBusy(false);
    if (r) onClose();
  };
  return <Modal open={open} onClose={onClose} title={`Authorise offer for ${d.displayName}`} description="Only company admins can authorise offers. TALHEX prepares the offer letter from these approved terms."
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button icon={Handshake} loading={busy} onClick={save} disabled={!designation.trim() || !(ctc > 0) || !joiningDate}>Authorise offer</Button></>}>
    <div class="form-grid">
      <Field label="Designation" required class="span-2"><Input value={designation} onInput={(e) => setDesignation(e.currentTarget.value)} /></Field>
      <Field label="Annual CTC (₹ LPA)" required hint={ctc > 0 ? `${formatINR(ctc)} per year` : undefined}><Input type="number" min="0" step="0.5" value={lpa} onInput={(e) => setLpa(e.currentTarget.value)} /></Field>
      <Field label="Joining date" required><Input type="date" value={joiningDate} onInput={(e) => setJoiningDate(e.currentTarget.value)} /></Field>
      <Field label="Notes for TALHEX" optional class="span-2"><Textarea rows={2} value={notes} onInput={(e) => setNotes(e.currentTarget.value)} /></Field>
    </div>
  </Modal>;
}

