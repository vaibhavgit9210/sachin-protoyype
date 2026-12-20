// Application workbench: consent → screening → assessment → recommendation → dossier approval → shortlist gate.
import { useEffect, useState } from 'preact/hooks';
import {
  ArrowRight, BadgeCheck, CheckCircle2, ClipboardList, FileText, FileWarning, Lock, MessageSquare, PenLine, Plus, ShieldCheck, UserCheck, XCircle,
} from 'lucide-preact';
import { formatDate, formatDateTime, formatLPA } from '../../../../core/format.js';
import { CONSENT_FIELDS, OPEN_STAGES, PRE_SHORTLIST, STAGE } from '../../../../core/workflow.js';
import { Link } from '../../lib/router.jsx';
import { act, ask, useApi } from '../../lib/store.js';
import {
  Banner, Button, Card, Checkbox, cx, DocActions, Field, Input, KV, Modal, Note, PageHeader, Pill, Query, Select, StagePill, Table, Tabs, Textarea, Timeline,
} from '../../ui/index.jsx';
import { ClientPreview } from './ClientPreview.jsx';
import { CONSENT_METHODS, GRANT_KIND, grantStatus, SCREENING_OUTCOMES } from './shared.jsx';

const FLOW = ['sourcing', 'screening', 'assessment', 'shortlisted', 'interview', 'offer', 'hired'];
const ASSESSMENT_TYPES = ['Case study (take-home)', 'Work sample', 'Online test', 'Technical interview', 'Interview (TALHEX)', 'Language assessment', 'Other'];
const RESULTS = ['Strong', 'Meets bar', 'Below bar'];

function StageFlow({ stage }) {
  const idx = FLOW.indexOf(stage);
  const closed = idx === -1;
  return <ol class={cx('hr-flow', closed && 'is-closed')} aria-label="Application stages">
    {FLOW.map((s, i) => <li key={s} class={cx('hr-flow-step', !closed && i < idx && 'is-done', i === idx && 'is-current', s === 'shortlisted' && 'is-gate')} aria-current={i === idx ? 'step' : undefined}>
      <span class="hr-flow-dot">{!closed && i < idx ? <CheckCircle2 size={14} aria-hidden="true" /> : i + 1}</span>
      <span>{STAGE[s].label}</span>
    </li>)}
  </ol>;
}

function Consent({ d, open: canEdit }) {
  const [edit, setEdit] = useState(false);
  const c = d.consent;
  return <Card title="Consent" icon={ShieldCheck} subtitle="What the candidate agreed TALHEX may share with this client."
    actions={canEdit && <Button size="sm" variant={c ? 'secondary' : 'primary'} icon={PenLine} onClick={() => setEdit(true)}>{c ? 'Update consent' : 'Record consent'}</Button>}>
    {c ? <div class="stack-sm">
      <ul class="hr-consent">{CONSENT_FIELDS.map((f) => <li key={f.key} class={c.fields[f.key] ? 'is-yes' : 'is-no'}>
        {c.fields[f.key] ? <CheckCircle2 size={15} aria-hidden="true" /> : <XCircle size={15} aria-hidden="true" />}
        <span>{f.label}{f.identity && <span class="muted xsmall"> · identity field</span>}</span>
        <span class="sr-only">{c.fields[f.key] ? 'consented' : 'not consented'}</span>
      </li>)}</ul>
      <p class="small muted">{CONSENT_METHODS[c.method] || c.method} · recorded {formatDate(c.recordedAt)} by {c.recordedByName || '—'} · notice {c.noticeVersion}</p>
      {c.note && <p class="small">Evidence: {c.note}</p>}
    </div> : <Banner tone="warning" title="No consent recorded">The candidate cannot be moved to screening, and nothing can be shared, until consent is recorded (or given by the candidate in the talent portal).</Banner>}
    {edit && <ConsentModal d={d} onClose={() => setEdit(false)} />}
  </Card>;
}

function ConsentModal({ d, onClose }) {
  const c = d.consent;
  const [method, setMethod] = useState(c?.method && c.method !== 'portal' ? c.method : 'phone');
  const [fields, setFields] = useState(() => Object.fromEntries(CONSENT_FIELDS.map((f) => [f.key, c ? !!c.fields[f.key] : f.key === 'profile'])));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await act('hr.recordConsent', { applicationId: d.applicationId, method, fields, note: note.trim() }, { success: 'Consent recorded.' });
    setBusy(false);
    if (r) onClose();
  };
  return <Modal open onClose={onClose} title={`Record consent — ${d.displayName}`} size="md"
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy} disabled={!fields.profile || note.trim().length < 5}>Save consent</Button></>}>
    <div class="stack">
      <p class="small">Record only what the candidate explicitly agreed to share with <strong>{d.companyName}</strong> for <strong>{d.requirementTitle}</strong>. Identity fields are additionally held back until the candidate confirms interest after shortlist (blind shortlist).</p>
      <Field label="How was consent obtained?"><Select value={method} options={Object.entries(CONSENT_METHODS).filter(([k]) => k !== 'portal')} onChange={(e) => setMethod(e.currentTarget.value)} /></Field>
      <fieldset class="hr-fieldset"><legend>Fields the candidate agreed to share</legend>
        {CONSENT_FIELDS.map((f) => <Checkbox key={f.key} label={`${f.label}${f.required ? ' (required for any shortlist)' : ''}`} hint={f.help} checked={!!fields[f.key]} disabled={f.required && fields[f.key]}
          onChange={(e) => setFields({ ...fields, [f.key]: e.currentTarget.checked })} />)}
      </fieldset>
      <Field label="Evidence" required hint="Date, channel and how it was confirmed — e.g. “Call on 18 Dec; summary emailed and confirmed in writing.”">
        <Textarea rows={2} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
      </Field>
    </div>
  </Modal>;
}

function ScreeningModal({ d, onClose }) {
  const s = d.screening;
  const [outcome, setOutcome] = useState(s?.outcome || 'pass');
  const [summary, setSummary] = useState(s?.summary || '');
  const [checks, setChecks] = useState((s?.checks?.length ? s.checks : [{ name: 'Experience verified', result: '' }, { name: 'Notice period confirmed', result: '' }, { name: 'Work authorisation (India)', result: '' }]).map((x) => ({ ...x })));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await act('hr.recordScreening', { applicationId: d.applicationId, outcome, summary: summary.trim(), checks: checks.filter((x) => x.name.trim()).map((x) => ({ name: x.name.trim(), result: x.result.trim() || 'Verified' })) }, { success: 'Screening recorded.' });
    setBusy(false);
    if (r) onClose();
  };
  return <Modal open onClose={onClose} title={`Screening — ${d.displayName}`} size="lg"
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy} disabled={summary.trim().length < 20}>Save screening</Button></>}>
    <div class="stack">
      <Field label="Outcome"><Select value={outcome} options={Object.entries(SCREENING_OUTCOMES).map(([k, v]) => [k, v.label])} onChange={(e) => setOutcome(e.currentTarget.value)} /></Field>
      <Field label="Summary" required hint="Job-relevant evidence only (20+ characters). This text is part of the client dossier if shortlisted.">
        <Textarea rows={4} value={summary} onInput={(e) => setSummary(e.currentTarget.value)} />
      </Field>
      <fieldset class="hr-fieldset"><legend>Checks</legend>
        {checks.map((c, i) => <div key={i} class="hr-check-row">
          <Input aria-label={`Check ${i + 1}`} value={c.name} placeholder="Check" onInput={(e) => { const n = [...checks]; n[i] = { ...c, name: e.currentTarget.value }; setChecks(n); }} />
          <Input aria-label={`Result ${i + 1}`} value={c.result} placeholder="Result (e.g. Verified, 30 days)" onInput={(e) => { const n = [...checks]; n[i] = { ...c, result: e.currentTarget.value }; setChecks(n); }} />
        </div>)}
        <Button size="sm" variant="ghost" icon={Plus} onClick={() => setChecks([...checks, { name: '', result: '' }])}>Add check</Button>
      </fieldset>
    </div>
  </Modal>;
}

function AssessmentModal({ d, onClose }) {
  const [v, setV] = useState({ name: '', type: ASSESSMENT_TYPES[0], score: '', maxScore: '100', result: 'Meets bar', source: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const bind = (k) => ({ value: v[k], onInput: (e) => setV({ ...v, [k]: e.currentTarget.value }) });
  const save = async () => {
    setBusy(true);
    const r = await act('hr.addAssessment', { applicationId: d.applicationId, ...v, score: Number(v.score), maxScore: Number(v.maxScore) }, { success: 'Assessment recorded.' });
    setBusy(false);
    if (r) onClose();
  };
  const ok = v.name.trim() && v.source.trim() && v.score !== '' && Number(v.maxScore) > 0;
  return <Modal open onClose={onClose} title={`Add assessment — ${d.displayName}`} size="md"
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy} disabled={!ok}>Save assessment</Button></>}>
    <div class="form-grid">
      <Field label="Assessment" required class="span-2"><Input {...bind('name')} placeholder="e.g. Product case study" /></Field>
      <Field label="Type"><Select value={v.type} options={ASSESSMENT_TYPES} onChange={(e) => setV({ ...v, type: e.currentTarget.value })} /></Field>
      <Field label="Result"><Select value={v.result} options={RESULTS} onChange={(e) => setV({ ...v, result: e.currentTarget.value })} /></Field>
      <Field label="Score" required><Input type="number" step="0.1" min="0" {...bind('score')} /></Field>
      <Field label="Out of" required><Input type="number" step="0.1" min="1" {...bind('maxScore')} /></Field>
      <Field label="Source" required class="span-2" hint="Who/what produced the score — keeps results traceable."><Input {...bind('source')} placeholder="e.g. TALHEX case library v3, scored by 2 assessors" /></Field>
      <Field label="Notes" optional class="span-2"><Textarea rows={2} {...bind('notes')} /></Field>
    </div>
    <p class="hint small mt-16">Assessments inform a human decision; nothing is rejected or selected automatically.</p>
  </Modal>;
}

function Interviews({ d }) {
  const add = async (iv) => {
    const v = await ask({ title: `Interview feedback — ${iv.round}`, confirmLabel: 'Save feedback', fields: [
      { name: 'outcome', label: 'Outcome', type: 'select', value: 'positive', options: [['positive', 'Positive'], ['neutral', 'Neutral'], ['negative', 'Negative']] },
      { name: 'notes', label: 'Notes', type: 'textarea', required: true, minLength: 10, help: 'Job-relevant observations only.' }] });
    if (v) act('hr.interviewFeedback', { applicationId: d.applicationId, interviewId: iv.id, outcome: v.outcome, notes: v.notes.trim() }, { success: 'Interview feedback saved.' });
  };
  if (!d.interviews.length && !d.clientFeedback.length && !d.offer) return null;
  return <Card title="Client stage" icon={MessageSquare} subtitle="Interviews, client feedback and offer.">
    <div class="stack">
      {d.interviews.map((iv) => <div key={iv.id} class="hr-iv">
        <div class="row-between"><strong>{iv.round}</strong><Pill size="sm" tone={iv.status === 'completed' ? 'success' : iv.status === 'scheduled' ? 'slate' : iv.status === 'cancelled' ? 'muted' : 'warning'}>{iv.status === 'requested' ? 'Awaiting candidate slot' : iv.status[0].toUpperCase() + iv.status.slice(1)}</Pill></div>
        <p class="small muted">{iv.mode}{iv.scheduledAt ? ` · ${formatDateTime(iv.scheduledAt)}` : ` · ${iv.slots.length} slot(s) proposed`} · requested by {iv.requestedByName}{iv.panel.length ? ` · panel: ${iv.panel.join(', ')}` : ''}</p>
        {iv.feedback.map((f) => <p key={f.id} class="small hr-fb"><Pill size="sm" tone={f.outcome === 'positive' ? 'success' : f.outcome === 'negative' ? 'danger' : 'neutral'}>{f.outcome}</Pill> {f.notes} <span class="muted">— {f.byName}, {formatDate(f.at)}</span></p>)}
        {['scheduled', 'completed'].includes(iv.status) && <Button size="sm" variant="ghost" icon={Plus} onClick={() => add(iv)}>Add feedback</Button>}
      </div>)}
      {d.clientFeedback.length > 0 && <div><h3 class="hr-h3">Client feedback</h3>
        {d.clientFeedback.map((f) => <p key={f.id} class="small"><Pill size="sm" tone={f.decision === 'interested' ? 'success' : f.decision === 'hold' ? 'warning' : 'muted'}>{f.label}</Pill> {f.comment} <span class="muted">— {f.byName}, {formatDate(f.at)}</span></p>)}
      </div>}
      {d.offer && <div><h3 class="hr-h3">Offer</h3><KV cols={3} items={[['Status', <Pill size="sm" tone={d.offer.status === 'accepted' ? 'success' : d.offer.status === 'declined' ? 'muted' : 'slate'}>{d.offer.label}</Pill>], ['Designation', d.offer.designation], ['Annual CTC', formatLPA(d.offer.ctc)], ['Joining', formatDate(d.offer.joiningDate)], ['Authorised by', d.offer.approvedByName], ['Responded', d.offer.respondedAt ? formatDate(d.offer.respondedAt) : '—']]} /></div>}
    </div>
  </Card>;
}

function Gate({ d, checks, me }) {
  const [busy, setBusy] = useState(null);
  const pre = PRE_SHORTLIST.includes(d.stage);
  const open = OPEN_STAGES.includes(d.stage);
  const allOk = checks?.ok;
  const next = (d.approved?.version || 0) + 1;
  const canApproveDossier = open && !!d.consent && !!d.screening && !!d.recommendation && (!d.approved || d.dossierDirty);
  const approveDossier = async () => { setBusy('d'); await act('hr.approveDossier', { applicationId: d.applicationId }, { success: `Dossier v${next} approved.` }); setBusy(null); };
  const approveShortlist = async () => {
    const v = await ask({ title: `Approve shortlist — ${d.displayName}`, confirmLabel: 'Approve shortlist',
      message: <div class="stack-sm small"><p>This opens the shortlist gate for <strong>{d.ref}</strong> and creates two access grants, both written to the audit log:</p>
        <ul class="bullets"><li><strong>Candidate → company &amp; full role</strong>: {d.displayName} can see {d.companyName} and the full brief.</li><li><strong>Client → consented dossier v{d.approved?.version}</strong>: {d.companyName} sees only consented fields{d.consent && !d.consent.fields.contact ? '' : '; identity stays hidden until the candidate confirms interest'}.</li></ul>
        <p>The first shortlist also records delivery against the SLA.</p></div> });
    if (!v) return;
    setBusy('s');
    await act('hr.approveShortlist', { applicationId: d.applicationId }, { success: `${d.ref} shortlisted. Both grants created and logged.` });
    setBusy(null);
  };
  const shortlistedAt = d.stageHistory.find((s) => s.to === 'shortlisted');
  const subtitle = pre ? 'Every check must pass. Approval is recorded with your name.'
    : shortlistedAt ? (open || d.stage === 'hired' ? 'Gate passed — access is governed by the access grants.' : 'Gate passed earlier; job-specific grants were revoked when the application closed.')
      : 'Closed before the shortlist gate — nothing was shared with the client.';
  return <Card title="Shortlist gate" icon={Lock} subtitle={subtitle} class={cx('hr-gate', allOk && pre && 'is-ready')}>
    <div class="stack-sm">
      {pre && checks && <ul class="hr-checks">{checks.checks.map((c) => <li key={c.key} class={c.ok ? 'is-ok' : 'is-fail'}>
        {c.ok ? <CheckCircle2 size={16} aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />}
        <span class="hr-check-text"><span>{c.label}</span><small>{c.ok ? 'Pass' : 'Fail'} · {c.detail}</small></span>
      </li>)}</ul>}
      {!pre && shortlistedAt && <p class="small"><BadgeCheck size={15} aria-hidden="true" class="hr-inline-icon" /> Shortlisted {formatDate(shortlistedAt.at)} by {shortlistedAt.byName}.</p>}
      <div class="hr-dossier-status">
        <span class="small strong">Dossier</span>
        {d.approved ? <span class="small">v{d.approved.version} approved {formatDate(d.approved.approvedAt)} by {d.approved.approvedByName}</span> : <span class="small muted">No approved version</span>}
        {d.dossierDirty && <Pill tone="warning" size="sm" icon={FileWarning}>Changed since approval</Pill>}
      </div>
      {open && <Button variant="secondary" icon={ShieldCheck} disabled={!canApproveDossier} loading={busy === 'd'} onClick={approveDossier} block
        title={canApproveDossier ? undefined : !d.consent ? 'Record consent first' : !d.screening ? 'Record screening first' : !d.recommendation ? 'Write the recommendation first' : 'The approved version is current'}>
        {d.approved && !d.dossierDirty ? `Dossier v${d.approved.version} is current` : `Approve dossier v${next}`}
      </Button>}
      {pre && <Button icon={UserCheck} disabled={!allOk} loading={busy === 's'} onClick={approveShortlist} block>Approve shortlist</Button>}
      {pre && checks && !allOk && <p class="xsmall muted">{checks.checks.filter((c) => !c.ok).length} check(s) failing. The server re-runs every check when you approve.</p>}
      {me.active.role === 'talhex_recruiter' && pre && <p class="xsmall muted">Approver check: you must be the assigned recruiter (or the TALHEX HR manager).</p>}
    </div>
  </Card>;
}

export function ApplicationDetail({ params, me, query }) {
  const q = useApi('hr.application', { applicationId: params.id });
  const checks = useApi('hr.shortlistChecks', { applicationId: params.id });
  const [tab, setTab] = useState(query.tab || 'work');
  const [modal, setModal] = useState(null);
  useEffect(() => { if (query.tab) setTab(query.tab); }, [query.tab]);
  return <Query q={q}>{(d) => {
    const open = OPEN_STAGES.includes(d.stage);
    const pre = PRE_SHORTLIST.includes(d.stage);
    const isHr = me.active.role === 'talhex_hr';
    const move = (to) => act('hr.moveStage', { applicationId: d.applicationId, to }, { success: `Moved to ${STAGE[to].label.toLowerCase()}.` });
    const waive = async () => {
      const v = await ask({ title: 'Waive assessment', message: 'Explain why no assessment is needed. The reason is shown to the client in the dossier.', confirmLabel: 'Waive assessment', fields: [{ name: 'reason', label: 'Reason', type: 'textarea', required: true, minLength: 10, placeholder: 'e.g. Senior hire assessed via client’s own panel; portfolio reviewed instead.' }] });
      if (v) act('hr.waiveAssessment', { applicationId: d.applicationId, reason: v.reason.trim() }, { success: 'Assessment waived with reason.' });
    };
    const recommend = async () => {
      const v = await ask({ title: 'Recruiter recommendation', size: 'md', message: 'Your professional, job-related recommendation. Written by a person — never generated by Tali.', confirmLabel: 'Save recommendation', fields: [{ name: 'text', label: 'Recommendation', type: 'textarea', rows: 5, required: true, minLength: 20, value: d.recommendation?.text || '' }] });
      if (v) act('hr.setRecommendation', { applicationId: d.applicationId, text: v.text.trim() }, { success: 'Recommendation saved.' });
    };
    const reject = async () => {
      const v = await ask({ title: `Close application ${d.ref}`, tone: 'danger', confirmLabel: 'Mark as not selected',
        message: 'The application closes as “Not selected”. All job-specific access grants are revoked immediately (including the client’s dossier access and any download links). The talent account and profile are kept.',
        fields: [{ name: 'reason', label: 'Reason (shared internally; candidate sees a neutral update)', type: 'textarea', required: true, minLength: 5 }] });
      if (v) act('hr.reject', { applicationId: d.applicationId, reason: v.reason.trim() }, { success: 'Application closed and access revoked. Talent account kept.' });
    };
    const hire = async () => {
      const v = await ask({ title: `Confirm hire — ${d.displayName}`, confirmLabel: 'Confirm hire', message: `Creates one employment record at ${d.companyName} and gives ${d.displayName} employee access. Safe to retry: a second confirmation returns the same record.` });
      if (v) act('hire.confirm', { applicationId: d.applicationId, idempotencyKey: `hire-${d.applicationId}` }, { success: (r) => (r.duplicate ? 'Hire was already confirmed — existing employment record returned (no duplicate).' : `Hire confirmed: ${r.employment.employeeCode}.`) });
    };

    let primary = null;
    if (open) {
      if (!d.consent) primary = <Button icon={ShieldCheck} onClick={() => setModal('consent')}>Record consent</Button>;
      else if (d.stage === 'sourcing') primary = <Button icon={ArrowRight} onClick={() => move('screening')}>Move to screening</Button>;
      else if (d.stage === 'screening' && d.screening?.outcome === 'pass') primary = <Button icon={ArrowRight} onClick={() => move('assessment')}>Move to assessment</Button>;
      else if (d.stage === 'screening') primary = <Button icon={ClipboardList} onClick={() => setModal('screening')}>{d.screening ? 'Update screening' : 'Record screening'}</Button>;
      else if (d.stage === 'assessment' && !d.assessments.length && !d.assessmentWaiver) primary = <Button icon={Plus} onClick={() => setModal('assessment')}>Add assessment</Button>;
      else if (d.stage === 'assessment' && !d.recommendation) primary = <Button icon={PenLine} onClick={recommend}>Write recommendation</Button>;
    }
    const grantsActive = d.grants.filter((g) => grantStatus(g).label === 'Active').length;

    return <div class="stack">
      <PageHeader back={{ to: `/hr/requirements/${d.requirementId}`, label: d.requirementTitle }} eyebrow={`${d.companyName} · ${d.requirementTitle}`} title={d.displayName}
        meta={<><StagePill stage={d.stage} /><span class="mono small">{d.ref}</span><span class="muted small">Source: {d.source === 'talent_portal' ? 'Talent portal' : 'Sourced by recruiter'}</span>
          {open && d.nextAction && <Pill tone="action" size="sm">Next: {d.nextAction.text}</Pill>}<Link to={`/hr/talent/${d.personId}`} class="small">Talent profile</Link></>}
        actions={<>{primary}
          {isHr && d.stage === 'offer' && d.offer?.status === 'accepted' && <Button icon={UserCheck} onClick={hire}>Confirm hire</Button>}
          {open && <Button variant="danger" icon={XCircle} onClick={reject}>Not selected</Button>}</>} />

      <StageFlow stage={d.stage} />

      {!open && d.stage !== 'hired' && <Banner tone="info" title={`Application closed — ${d.stageLabel}`}>
        {d.closedReason} · closed {formatDate(d.closedAt)}. {d.grants.length ? `Job-specific access was revoked (${d.grants.filter((g) => g.revokedAt).length} grant${d.grants.length === 1 ? '' : 's'}).` : 'Nothing had been shared with the client.'} The talent account and profile are kept; application data is retained until {formatDate(d.retentionUntil)}.
      </Banner>}
      {d.stage === 'hired' && <Banner tone="success" title="Hired">One employment record was created at {d.companyName}; the person now has employee access.</Banner>}
      {d.dossierDirty && <Banner tone="warning" title="Profile changed after the dossier was approved" icon={FileWarning}>The client {pre ? 'would see' : 'still sees'} v{d.approved?.version}. Review the changes and approve a new version to release them.</Banner>}
      {d.blockedCompanies?.length > 0 && <Banner tone="info" title="Candidate blocklist">The candidate asked not to be shared with: {d.blockedCompanies.join(', ')}. The shortlist checks enforce this.</Banner>}

      <div class="split wide-side hr-split">
        <div class="stack">
          <Tabs value={tab} onChange={setTab} label="Application sections" tabs={[
            { id: 'work', label: 'Workbench' },
            { id: 'preview', label: 'Client preview' },
            { id: 'profile', label: 'Profile & documents' },
            { id: 'history', label: 'History & access', count: d.grants.length || undefined },
          ]} />

          {tab === 'work' && <div class="stack">
            <Consent d={d} open={open} />
            <Card title="Screening" icon={ClipboardList} actions={open && ['screening', 'assessment'].includes(d.stage) && <Button size="sm" variant="secondary" icon={PenLine} onClick={() => setModal('screening')}>{d.screening ? 'Update' : 'Record screening'}</Button>}>
              {d.screening ? <div class="stack-sm">
                <div class="row-sm"><Pill tone={SCREENING_OUTCOMES[d.screening.outcome]?.tone}>{d.screening.outcomeLabel}</Pill><span class="small muted">{d.screening.byName} · {formatDate(d.screening.at)}</span></div>
                <p class="small">{d.screening.summary}</p>
                {d.screening.checks?.length > 0 && <ul class="hr-mini-checks">{d.screening.checks.map((c) => <li key={c.name}><span>{c.name}</span><strong>{c.result}</strong></li>)}</ul>}
              </div> : <p class="small muted">{d.stage === 'sourcing' ? 'Move the candidate to screening once consent is recorded.' : 'Not recorded yet.'}</p>}
            </Card>
            <Card title="Assessments" icon={BadgeCheck} subtitle="Job-relevant only. Results inform people; nothing is decided automatically."
              actions={open && ['screening', 'assessment'].includes(d.stage) && <><Button size="sm" variant="secondary" icon={Plus} onClick={() => setModal('assessment')}>Add</Button>{!d.assessmentWaiver && !d.assessments.length && <Button size="sm" variant="ghost" onClick={waive}>Waive</Button>}</>}>
              {d.assessments.length ? <Table dense rowKey="id" rows={d.assessments} columns={[
                { key: 'name', label: 'Assessment', render: (a) => <span class="hr-cell-text"><span class="cell-title">{a.name}</span><span class="cell-sub">{a.type} · {a.source}</span></span> },
                { key: 'score', label: 'Score', render: (a) => <span class="hr-cell-text hr-nowrap"><span class="score">{a.score}/{a.maxScore}</span><span class="cell-sub">{Math.round((a.score / a.maxScore) * 100)}%</span></span> },
                { key: 'result', label: 'Result', render: (a) => <Pill size="sm" tone={a.result === 'Strong' ? 'success' : a.result === 'Below bar' ? 'warning' : 'slate'} icon={false}>{a.result}</Pill> },
                { key: 'by', label: 'Recorded', render: (a) => <span class="hr-cell-text hr-nowrap"><span class="small">{a.byName}</span><span class="cell-sub">{formatDate(a.at)}</span></span> },
              ]} /> : !d.assessmentWaiver && <p class="small muted">No assessment recorded.</p>}
              {d.assessmentWaiver && <p class="small mt-8"><Pill tone="neutral" size="sm">Waived</Pill> {d.assessmentWaiver.reason}</p>}
            </Card>
            <Card title="Recruiter recommendation" icon={PenLine} actions={open && <Button size="sm" variant="secondary" onClick={recommend}>{d.recommendation ? 'Edit' : 'Write'}</Button>}>
              {d.recommendation ? <div><p class="small">{d.recommendation.text}</p><p class="xsmall muted mt-8">{d.recommendation.byName} · {formatDate(d.recommendation.at)}</p></div> : <p class="small muted">Not written yet.</p>}
            </Card>
            <Interviews d={d} />
          </div>}

          {tab === 'preview' && <Card title="Client preview" subtitle={`Exactly what ${d.companyName} sees: the approved dossier version, filtered by consent and the blind-shortlist rule.`}>
            <ClientPreview d={d.clientPreview} shortlisted={!pre} />
          </Card>}

          {tab === 'profile' && <div class="stack">
            <Card title="Candidate profile (TALHEX view)" subtitle="Live profile — the client only sees approved, consented snapshots.">
              <div class="stack-sm">
                <h3 class="hr-h3">{d.profile.headline}</h3>
                <KV cols={3} items={[
                  ['Email', d.contact.email], ['Phone', d.contact.phone], ['City', d.profile.city],
                  ['Experience', d.profile.experienceYears != null ? `${d.profile.experienceYears} years` : '—'], ['Current employer', d.currentEmployer || '—'], ['Notice period', d.noticePeriodDays != null ? `${d.noticePeriodDays} days` : '—'],
                  ['Current CTC', formatLPA(d.salary.currentCtc)], ['Expected CTC', formatLPA(d.salary.expectedCtc)], ['Education', d.profile.education || '—'],
                ]} />
                {d.profile.summary && <p class="small">{d.profile.summary}</p>}
                {d.profile.skills?.length > 0 && <div class="row-sm">{d.profile.skills.map((s) => <span key={s} class="tag">{s}</span>)}</div>}
              </div>
            </Card>
            <Card title="Dossier documents" icon={FileText} subtitle="Generated from master records; downloads are permission-checked and audited.">
              <ul class="hr-doclist">{d.documents.map((x) => <li key={x.kind}>
                <span class="hr-cell-text"><span class="cell-title">{x.title}</span><span class="cell-sub">{x.filename}</span></span>
                {x.available ? <DocActions doc={{ id: x.id, filename: x.filename, title: x.title }} /> : <span class="muted small">{x.reason}</span>}
              </li>)}</ul>
              {d.cv && <p class="xsmall muted mt-8">CV on file: {d.cv.filename} (v{d.cv.version}, scan {d.cv.scanStatus}).</p>}
            </Card>
          </div>}

          {tab === 'history' && <div class="stack">
            <Card title="Access grants" subtitle="Created at the shortlist gate; revoked automatically when the application closes.">
              {d.grants.length ? <Table dense rowKey="id" rows={d.grants} columns={[
                { key: 'kind', label: 'Grant', render: (g) => <span class="hr-cell-text"><span class="cell-title">{GRANT_KIND[g.kind] || g.kind}</span><span class="cell-sub">{g.purpose}</span></span> },
                { key: 'granted', label: 'Granted', render: (g) => <span class="hr-cell-text hr-nowrap"><span class="small">{g.grantedByName}</span><span class="cell-sub">{formatDate(g.grantedAt)}</span></span> },
                { key: 'status', label: 'Status', render: (g) => { const s = grantStatus(g); return <span class="hr-cell-text"><Pill size="sm" tone={s.tone}>{s.label}</Pill>{g.revokedAt && <span class="cell-sub">{formatDate(g.revokedAt)} · {g.revokeReason}</span>}</span>; } },
              ]} /> : <p class="small muted">No grants yet — they are created when the shortlist is approved.</p>}
            </Card>
            <Card title="Stage history">
              <Timeline items={d.stageHistory.slice().reverse().map((s) => ({ at: s.at, title: s.from ? `${STAGE[s.from]?.label} → ${s.label}` : s.label, body: s.note, actor: s.byName, tone: s.to === 'shortlisted' ? 'gold' : STAGE[s.to]?.terminal ? (s.to === 'hired' ? 'success' : 'muted') : undefined }))} />
            </Card>
            {d.consent?.history?.length > 0 && <Card title="Consent history">
              <ul class="hr-pauses">{d.consent.history.slice().reverse().map((h, i) => <li key={i}><span>{formatDate(h.at)} · {CONSENT_METHODS[h.method] || h.method}</span><span class="muted">{CONSENT_FIELDS.filter((f) => h.fields[f.key]).map((f) => f.label).join(', ')}</span></li>)}</ul>
            </Card>}
          </div>}
        </div>

        <div class="stack hr-side">
          <Gate d={d} checks={checks.data} me={me} />
          <Card title="Candidate decision">
            {d.candidateDecision ? <p class="small"><Pill size="sm" tone={d.candidateDecision.status === 'proceed' ? 'success' : d.candidateDecision.status === 'declined' ? 'muted' : 'warning'}>{d.candidateDecision.label}</Pill>{d.candidateDecision.at && <span class="muted"> · {formatDate(d.candidateDecision.at)}</span>}</p>
              : <p class="small muted">Asked after shortlist: the candidate confirms interest before identity fields are released.</p>}
            {d.grants.length > 0 && <p class="xsmall muted mt-8">{grantsActive} active grant(s). <button type="button" class="btn-link btn xsmall" onClick={() => setTab('history')}>View access</button></p>}
          </Card>
          <Note>All mutations on this page call the service layer, which re-checks role, assignment, consent and stage. Each action is written to the hash-chained audit log.</Note>
        </div>
      </div>

      {modal === 'consent' && <ConsentModal d={d} onClose={() => setModal(null)} />}
      {modal === 'screening' && <ScreeningModal d={d} onClose={() => setModal(null)} />}
      {modal === 'assessment' && <AssessmentModal d={d} onClose={() => setModal(null)} />}
    </div>;
  }}</Query>;
}
