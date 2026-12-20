import { useState } from 'preact/hooks';
import { Columns3, FolderDown, Lock, Pencil, Send, UserCog, Users, XCircle } from 'lucide-preact';
import { formatDate, formatLPA, formatSalaryRange, formatShortDate, plural } from '../../../../core/format.js';
import { WORK_MODELS } from '../../../../core/workflow.js';
import { navigate } from '../../lib/router.jsx';
import { act, ask, useApi } from '../../lib/store.js';
import { Banner, Button, Card, EmptyState, KV, Loading, Modal, MultiCheck, Note, PageHeader, Pipeline, Query, StagePill, Table, Timeline } from '../../ui/index.jsx';
import { CandidateCell, DecisionPill, FeedbackPill, isAdmin, NextAction, PrivacyLine, ReqStatusPill, SlaDetails } from './shared.jsx';

export function Position({ me, params }) {
  const q = useApi('requirements.get', { id: params.id });
  return <Query q={q}>{(r) => <PositionView r={r} me={me} />}</Query>;
}

function PositionView({ r, me }) {
  const admin = isAdmin(me);
  const terminal = ['filled', 'closed', 'cancelled'].includes(r.status);
  const [hmOpen, setHmOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const delivery = me.active.delivery;
  const shortlisted = r.candidates.filter((c) => ['shortlisted', 'interview', 'offer'].includes(c.stage));

  const submit = async () => { setBusy('submit'); await act('requirements.submit', { id: r.id }, { success: 'Submitted to TALHEX. You’ll be notified when the brief is confirmed.' }); setBusy(null); };
  const close = async () => {
    const v = await ask({ title: `Close “${r.title}”?`, tone: 'danger', confirmLabel: 'Close requirement',
      message: 'Open applications are closed and any dossier access is revoked. Candidates keep their talent profiles. This cannot be undone.',
      fields: [{ name: 'reason', label: 'Reason', type: 'textarea', required: true, minLength: 5, placeholder: 'e.g. Role filled internally / budget withdrawn' }] });
    if (v) await act('requirements.close', { id: r.id, reason: v.reason.trim() }, { success: 'Requirement closed.' });
  };
  const exportFiles = async () => {
    setBusy('export');
    const res = await act('exports.request', { scope: { kind: 'requirement', requirementId: r.id }, destination: delivery === 'classic' ? 'drive' : 'zip' }, { success: (x) => x.message || `${x.job.ref}: ${x.job.status === 'failed' ? 'delivery failed — TALHEX will retry' : 'organised files ready'}` });
    setBusy(null);
    if (res) navigate('/company/documents?tab=exports');
  };

  return <div class="stack-lg">
    <PageHeader back={{ to: '/company/recruitment', label: 'Recruitment' }} eyebrow={r.ref} title={r.title}
      meta={<>
        <ReqStatusPill req={r} />
        <span class="small muted">{[r.department, r.location, WORK_MODELS[r.workModel], r.employmentType].filter(Boolean).join(' · ')}</span>
        <span class="small muted">· {r.filled}/{plural(r.openings, 'opening')} filled</span>
      </>}
      actions={<>
        {shortlisted.length >= 2 && <Button variant="secondary" icon={Columns3} to={`/company/recruitment/${r.id}/compare`}>Compare</Button>}
        {admin && delivery !== 'digital' && r.candidates.length > 0 && <Button variant="secondary" icon={FolderDown} loading={busy === 'export'} onClick={exportFiles}>Export files</Button>}
        {!terminal && <Button variant="secondary" icon={Pencil} to={`/company/recruitment/${r.id}/edit`}>Edit</Button>}
        {r.status === 'draft' && <Button icon={Send} loading={busy === 'submit'} onClick={submit}>Submit to TALHEX</Button>}
        {admin && !terminal && <Button variant="danger" icon={XCircle} onClick={close}>Close</Button>}
      </>} />

    <StatusBanner r={r} me={me} />

    <div class="split wide-side">
      <div class="stack-lg">
        {r.status !== 'draft' && <Card title="Pipeline for this role">
          <Pipeline items={r.pipeline.map((p) => ({ ...p, hint: p.aggregateOnly ? 'Aggregate count only — not identified to you' : undefined }))} label="Role pipeline" />
          <PrivacyLine>{r.counts.screening + r.counts.assessed > 0 ? `${plural(r.counts.screening + r.counts.assessed, 'candidate')} in screening or assessment. ` : ''}Identities are shared only through approved, consented dossiers after the shortlist gate.</PrivacyLine>
        </Card>}

        <Card title="Shortlisted candidates" pad={false} subtitle={r.candidates.length ? 'Structured dossiers approved by TALHEX. Select a candidate to review and decide.' : undefined}>
          <Table rows={r.candidates} rowKey="applicationId" rowHref={(c) => `/company/recruitment/${r.id}/candidates/${c.applicationId}`}
            empty={<EmptyState icon={Users} title="No shortlisted candidates yet">{r.status === 'confirmed' ? `TALHEX is sourcing and screening. Target first shortlist by ${formatDate(r.sla?.due)}.` : r.status === 'submitted' ? 'The search starts once TALHEX confirms your brief.' : r.status === 'draft' ? 'Submit the requirement to start the search.' : 'Candidates appear here after the shortlist gate.'}</EmptyState>}
            columns={[
              { key: 'displayName', label: 'Candidate', width: '30%', render: (c) => <CandidateCell row={c} /> },
              { key: 'assessmentAvg', label: 'Assessment', align: 'center', sort: true, render: (c) => c.assessmentAvg != null ? <span class="score">{c.assessmentAvg}%</span> : <span class="muted small">—</span> },
              { key: 'noticePeriodDays', label: 'Notice · CTC', sort: true, render: (c) => <span class="co-pos"><span class="small nowrap">{c.noticePeriodDays != null ? `${c.noticePeriodDays} days notice` : '—'}</span><span class="cell-sub nowrap">{c.expectedCtc != null ? `Expects ${formatLPA(c.expectedCtc)}` : 'CTC not shared yet'}</span></span> },
              { key: 'stage', label: 'Stage', render: (c) => <span class="stack-sm co-stage-cell"><StagePill stage={c.stage} size="sm" />{c.stage === 'shortlisted' && <DecisionPill decision={c.candidateDecision} />}</span> },
              { key: 'next', label: 'Next action', render: (c) => <span class="stack-sm"><NextAction action={c.nextAction} compact />{c.latestFeedback && <FeedbackPill feedback={c.latestFeedback} />}</span> },
            ]} />
          {r.closedCandidates?.length > 0 && <div class="card-body co-closed">
            <div class="small strong">Closed applications</div>
            {r.closedCandidates.map((c) => <div key={c.ref} class="co-closed-row"><Lock size={14} aria-hidden="true" /><span class="small"><strong>{c.ref}</strong> — {c.outcome}{c.closedAt ? ` on ${formatDate(c.closedAt)}` : ''}. {c.note}</span></div>)}
          </div>}
        </Card>

        <Card title="Role brief">
          <div class="stack">
            <KV cols={3} items={[
              ['Experience', `${r.experienceMin}–${r.experienceMax} years`],
              ['Salary range', formatSalaryRange(r.salaryMin, r.salaryMax)],
              ['Openings', r.openings],
              ['Location', r.location],
              ['Work model', WORK_MODELS[r.workModel]],
              ['Employment type', r.employmentType],
            ]} />
            {r.description && <div><div class="co-label">Brief</div><p class="co-prose">{r.description}</p></div>}
            {r.responsibilities?.length > 0 && <div><div class="co-label">Responsibilities</div><ul class="bullets small">{r.responsibilities.map((x) => <li key={x}>{x}</li>)}</ul></div>}
            {r.skills?.length > 0 && <div><div class="co-label">Must-have skills</div><div class="row-sm">{r.skills.map((s) => <span key={s} class="tag">{s}</span>)}</div></div>}
            {r.hiringCriteria && <div><div class="co-label">Hiring criteria</div><p class="co-prose">{r.hiringCriteria}</p></div>}
            {r.assessmentCriteria && <div><div class="co-label">Assessment approach</div><p class="co-prose">{r.assessmentCriteria}</p></div>}
            {r.selectionProcess?.length > 0 && <div><div class="co-label">Selection process</div><ol class="co-process">{r.selectionProcess.map((s, i) => <li key={i}>{s}</li>)}</ol></div>}
          </div>
        </Card>

        <Card title="Activity">
          <Timeline items={r.history.map((h) => ({ at: h.at, title: h.text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (m) => formatShortDate(m)), actor: h.byRole?.startsWith('talhex') || h.byRole === 'super_admin' ? `${h.byName} (TALHEX)` : h.byName }))} empty="No activity yet." />
        </Card>
      </div>

      <div class="stack-lg">
        <Card title="Shortlist SLA">
          <SlaDetails sla={r.sla} req={r} />
          <p class="xsmall muted mt-8">A shortlist target, not a guaranteed hire. The clock starts the business day after TALHEX confirms the brief and pauses while TALHEX waits for your input.</p>
        </Card>
        <Card title="Team" actions={admin && !terminal && <Button size="sm" variant="ghost" icon={UserCog} onClick={() => setHmOpen(true)}>Manage</Button>}>
          <KV cols={1} items={[
            ['TALHEX recruiter', r.recruiter?.name || 'Assigned when TALHEX confirms the brief'],
            ['Hiring managers', r.hiringManagers.length ? r.hiringManagers.map((m) => m.name).join(', ') : 'None assigned'],
          ]} />
        </Card>
        <Card title="What candidates see before shortlist">
          {r.publicSummary ? <div class="co-public-preview">
            <div class="co-public-title">{r.publicSummary.title}</div>
            <div class="small muted">{[r.publicSummary.function, r.publicSummary.seniority, r.publicSummary.experienceBand].filter(Boolean).join(' · ')}</div>
            <div class="small muted">{[r.publicSummary.city, WORK_MODELS[r.publicSummary.workModel]].filter(Boolean).join(' · ')}</div>
            <div class="row-sm mt-8"><span class="locked"><Lock size={12} aria-hidden="true" />Company: {r.publicSummary.industry || 'Confidential'}</span></div>
          </div> : <p class="small muted">TALHEX prepares a general role summary when the brief is confirmed. Your company name is never shown to candidates before shortlist.</p>}
          <p class="xsmall muted mt-8">After shortlist, the candidate sees your company and the full role. {r.listedOnTalentPage ? 'This summary is listed anonymously on the TALHEX talent page.' : 'Not listed publicly.'}</p>
        </Card>
        <Note>Material edits to a confirmed brief send it back for re-confirmation (the SLA pauses). Non-material edits (e.g. hiring criteria wording) are logged but do not affect the SLA.</Note>
      </div>
    </div>
    <HiringManagersModal open={hmOpen} onClose={() => setHmOpen(false)} r={r} />
  </div>;
}

function StatusBanner({ r, me }) {
  if (r.revisionPending) return <Banner tone="warning" title="Revised brief awaiting TALHEX re-confirmation">The shortlist SLA is paused until TALHEX re-confirms the changes.</Banner>;
  if (r.status === 'draft') return <Banner tone="info" title="Draft — not yet sent to TALHEX">Review the brief and submit it when ready. The shortlist SLA does not start until TALHEX confirms it.</Banner>;
  if (r.status === 'submitted') return <Banner tone="info" title="Submitted — awaiting TALHEX confirmation">{me.active.companyStatus !== 'active' ? 'Your service is not active yet (quote pending). TALHEX will confirm this brief and start the SLA once the quote is accepted.' : 'TALHEX reviews the brief, assigns a recruiter and confirms the target shortlist date. The SLA clock has not started.'}</Banner>;
  if (r.status === 'on_hold') return <Banner tone="warning" title="On hold — TALHEX is waiting for your input">{(r.slaPauses || []).filter((p) => !p.to).map((p) => p.reason).join('; ') || 'See activity for details.'} The SLA clock is paused. Reply via the HR helpdesk or your recruiter.</Banner>;
  if (r.status === 'filled') return <Banner tone="success" title="Filled">All openings are filled. Remaining applications were closed and their dossier access revoked.</Banner>;
  if (['closed', 'cancelled'].includes(r.status)) return <Banner tone="neutral" title={r.statusLabel}>{r.statusDescription}</Banner>;
  return null;
}

function HiringManagersModal({ open, onClose, r }) {
  const members = useApi(open ? 'company.members' : null);
  const [sel, setSel] = useState(null);
  const [busy, setBusy] = useState(false);
  const value = sel ?? r.hiringManagers.map((m) => m.id);
  const options = (members.data || []).filter((m) => ['hiring_manager', 'company_admin'].includes(m.role) && m.status !== 'disabled').map((m) => ({ value: m.userId, label: `${m.name} · ${m.roleLabel}` }));
  const save = async () => { setBusy(true); const ok = await act('requirements.assignHiringManagers', { id: r.id, userIds: value }, { success: 'Hiring managers updated.' }); setBusy(false); if (ok) { setSel(null); onClose(); } };
  return <Modal open={open} onClose={onClose} title="Hiring managers" description="Hiring managers see this requirement and its shortlisted candidates — nothing else in recruitment."
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save}>Save</Button></>}>
    {members.loading ? <Loading inline /> : <MultiCheck options={options} value={value} onChange={setSel} />}
  </Modal>;
}

