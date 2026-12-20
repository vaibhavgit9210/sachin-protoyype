// Requirements: list across clients + requirement detail (brief confirmation, SLA, recruiter, listing, pipeline board).
import { useMemo, useState } from 'preact/hooks';
import { CheckCircle2, Eye, EyeOff, FileWarning, Lock, Pause, Pencil, Play, Plus, UserPlus, XCircle } from 'lucide-preact';
import { formatDate, formatSalaryRange, plural } from '../../../../core/format.js';
import { SERVICE_STATUS, STAGES, WORK_MODELS } from '../../../../core/workflow.js';
import { Link } from '../../lib/router.jsx';
import { act, ask, useApi } from '../../lib/store.js';
import {
  Banner, Button, Card, Checkbox, cx, Field, Input, KV, Modal, Note, PageHeader, Pill, Query, Select, SlaBadge, Table, Tabs, Timeline, Toggle,
} from '../../ui/index.jsx';
import { AddToRequirementModal, FilterBar, FilterSelect, ReqStatus, SearchBox, useCompanyOptions, useQueryFilters } from './shared.jsx';

const STATUS_TABS = [
  { id: 'active', label: 'Active', match: (r) => ['submitted', 'confirmed', 'on_hold'].includes(r.status) },
  { id: 'submitted', label: 'Awaiting confirmation', match: (r) => r.status === 'submitted' },
  { id: 'confirmed', label: 'Search in progress', match: (r) => r.status === 'confirmed' },
  { id: 'on_hold', label: 'On hold', match: (r) => r.status === 'on_hold' },
  { id: 'done', label: 'Filled & closed', match: (r) => ['filled', 'closed', 'cancelled'].includes(r.status) },
  { id: 'all', label: 'All', match: () => true },
];
const SLA_FILTER = [['on_track', 'On track'], ['at_risk', 'At risk'], ['missed', 'Target missed'], ['met', 'Target met'], ['paused', 'Paused'], ['not_started', 'Not started']];

export function RequirementsList({ me, query }) {
  const q = useApi('requirements.list');
  const f = useQueryFilters(query, ['tab', 'q', 'company', 'recruiter', 'sla']);
  // Client drafts are "not yet sent to TALHEX", so they are not shown in the TALHEX workspace.
  const rows = useMemo(() => (q.data || []).filter((r) => r.status !== 'draft'), [q.data]);
  const companies = useCompanyOptions(me, rows);
  const recruiters = useMemo(() => { const m = new Map(); for (const r of rows) if (r.recruiter) m.set(r.recruiter.id, r.recruiter.name); return [...m.entries()]; }, [rows]);
  const tab = STATUS_TABS.find((t) => t.id === (f.values.tab || 'active')) || STATUS_TABS[0];
  const term = f.values.q.trim().toLowerCase();
  const filtered = rows.filter((r) => tab.match(r)
    && (!term || `${r.title} ${r.ref} ${r.companyName} ${r.department || ''} ${r.location || ''}`.toLowerCase().includes(term))
    && (!f.values.company || r.companyId === f.values.company)
    && (!f.values.recruiter || (f.values.recruiter === 'none' ? !r.recruiter : r.recruiter?.id === f.values.recruiter))
    && (!f.values.sla || r.sla.state === f.values.sla));
  return <div class="stack">
    <PageHeader title="Requirements" subtitle={me.active.role === 'talhex_recruiter' ? 'Requirements assigned to you.' : 'Every client requirement submitted to TALHEX. Confirm briefs, assign recruiters and watch shortlist SLAs.'} />
    <Query q={q}>{() => <>
      <Tabs value={tab.id} onChange={(id) => f.set('tab', id === 'active' ? '' : id)} tabs={STATUS_TABS.map((t) => ({ id: t.id, label: t.label, count: rows.filter(t.match).length }))} label="Requirement status" />
      <FilterBar active={f.values.q || f.values.company || f.values.recruiter || f.values.sla} onReset={() => { f.set('q', ''); f.reset(); }}>
        <SearchBox value={f.values.q} onInput={(v) => f.set('q', v)} placeholder="Search title, ref, client, location…" label="Search requirements" />
        <FilterSelect label="Client" value={f.values.company} options={companies} onChange={(v) => f.set('company', v)} all="All clients" />
        <FilterSelect label="Recruiter" value={f.values.recruiter} options={[['none', 'Unassigned'], ...recruiters]} onChange={(v) => f.set('recruiter', v)} all="Anyone" />
        <FilterSelect label="SLA" value={f.values.sla} options={SLA_FILTER} onChange={(v) => f.set('sla', v)} all="Any SLA state" />
      </FilterBar>
      <Card pad={false}>
        <Table rowKey="id" rows={filtered} rowHref={(r) => `/hr/requirements/${r.id}`} empty={rows.length ? 'No requirements match these filters.' : 'No requirements yet.'}
          initialSort={{ key: 'updated', dir: 'desc' }} caption="Requirements"
          columns={[
            { key: 'title', label: 'Requirement', sort: (r) => r.title, render: (r) => <span class="hr-cell-text"><span class="cell-title">{r.title}</span><span class="cell-sub">{r.ref}{r.department ? ` · ${r.department}` : ''} · {r.location} ({WORK_MODELS[r.workModel] || r.workModel})</span></span> },
            { key: 'company', label: 'Client', sort: (r) => r.companyName, render: (r) => <span class="hr-cell-text"><span>{r.companyName}</span>{r.companyServiceStatus !== 'active' && <span class="cell-sub hr-warn-text">{SERVICE_STATUS[r.companyServiceStatus]?.label.split(' — ')[0]}</span>}</span> },
            { key: 'status', label: 'Status', sort: (r) => r.status, render: (r) => <ReqStatus r={r} /> },
            { key: 'recruiter', label: 'Recruiter', sort: (r) => r.recruiter?.name || '', render: (r) => r.recruiter?.name || <span class="muted">Unassigned</span> },
            { key: 'sla', label: 'Shortlist SLA', sort: (r) => r.sla.due || 'z', render: (r) => <span class="hr-cell-text"><SlaBadge sla={r.sla} />{r.sla.due && <span class="cell-sub">Due {formatDate(r.sla.due)}</span>}</span> },
            { key: 'cands', label: 'Candidates', align: 'right', sort: (r) => r.counts.total, render: (r) => <span class="hr-cell-text align-right"><span>{r.counts.total}</span><span class="cell-sub">{r.counts.shortlisted + r.counts.interview + r.counts.offer} with client · {r.filled}/{r.openings} filled</span></span> },
            { key: 'updated', label: 'Updated', sort: (r) => r.updatedAt, render: (r) => <span class="nowrap small">{formatDate(r.updatedAt)}</span> },
          ]} />
      </Card>
      <p class="muted small">Showing {plural(filtered.length, 'requirement')}. Client drafts stay private to the client until they submit them.</p>
    </>}</Query>
  </div>;
}

// ------------------------------------------------------------------ detail
const BOARD = [...STAGES.filter((s) => !s.terminal || s.id === 'hired').map((s) => ({ id: s.id, label: s.label, stages: [s.id], highlight: s.id === 'shortlisted' })),
  { id: 'closed', label: 'Closed', stages: ['rejected', 'withdrawn', 'closed'] }];

function BoardCard({ a }) {
  const flags = [];
  if (!a.consent) flags.push(<Pill key="c" tone="warning" size="sm">Consent pending</Pill>);
  if (a.dossierDirty) flags.push(<Pill key="d" tone="warning" size="sm" icon={FileWarning}>Changed after approval</Pill>);
  if (a.candidateDecision === 'pending') flags.push(<Pill key="p" tone="neutral" size="sm">Candidate to confirm</Pill>);
  if (a.candidateDecision === 'proceed' && ['shortlisted', 'interview', 'offer'].includes(a.stage)) flags.push(<Pill key="y" tone="success" size="sm">Confirmed interest</Pill>);
  return <Link to={`/hr/applications/${a.applicationId}`} class="hr-bcard">
    <span class="hr-bcard-top"><strong>{a.name}</strong><span class="mono">{a.ref}</span></span>
    <span class="cell-sub">{a.headline || '—'}{a.experienceYears != null ? ` · ${a.experienceYears} yrs` : ''}</span>
    {flags.length > 0 && <span class="row-sm">{flags}</span>}
    <span class="hr-bcard-next">{a.nextAction?.text}</span>
  </Link>;
}

function ConfirmModal({ open, onClose, r }) {
  const recruiters = useApi(open ? 'hr.recruiters' : null);
  const [rec, setRec] = useState(r.recruiter?.id || '');
  const [note, setNote] = useState('');
  const [list, setList] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const res = await act('hr.confirmRequirement', { id: r.id, recruiterUserId: rec, note: note.trim() || undefined }, { success: (x) => `Brief confirmed. Shortlist target: ${formatDate(x.sla.earliest)} – ${formatDate(x.sla.due)}.` });
    if (res && list) await act('hr.setListing', { id: r.id, listed: true }, { success: 'Anonymised listing published on the talent page.' });
    setBusy(false);
    if (res) onClose();
  };
  return <Modal open={open} onClose={onClose} title={r.revisionPending ? 'Re-confirm revised brief' : 'Confirm brief and start the SLA'} size="md"
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy} disabled={!rec}>{r.revisionPending ? 'Re-confirm brief' : 'Confirm brief'}</Button></>}>
    <div class="stack">
      <p class="small">Confirming tells {r.companyName} that TALHEX accepts the brief and starts the shortlist clock: target <strong>3–5 business days</strong> after confirmation (a shortlist target, not a guaranteed hire). The client and the recruiter are notified.</p>
      <Field label="Recruiter" required hint="Workload shown as open requirements / open applications.">
        <Select value={rec} placeholder="Choose a recruiter" options={(recruiters.data || []).map((x) => [x.userId, `${x.name} — ${x.openRequirements} req · ${x.openApplications} apps`])} onChange={(e) => setRec(e.currentTarget.value)} />
      </Field>
      <Field label="Note for the history" optional><Input value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder="e.g. Salary band agreed on call with Priya" /></Field>
      {!r.listedOnTalentPage && <Checkbox label="Also publish an anonymised listing on the talent page" hint="Company name stays hidden; candidates see only the public summary." checked={list} onChange={(e) => setList(e.currentTarget.checked)} />}
    </div>
  </Modal>;
}

function SummaryModal({ open, onClose, r }) {
  const s = r.publicSummary || {};
  const [v, setV] = useState({ title: s.title || r.title, function: s.function || r.department || '', seniority: s.seniority || '', city: s.city || r.location, workModel: s.workModel || r.workModel, experienceBand: s.experienceBand || `${r.experienceMin}–${r.experienceMax} years`, industry: s.industry || 'Confidential' });
  const [busy, setBusy] = useState(false);
  const bind = (k) => ({ value: v[k], onInput: (e) => setV({ ...v, [k]: e.currentTarget.value }) });
  const save = async () => { setBusy(true); const ok = await act('hr.setListing', { id: r.id, publicSummary: v }, { success: 'Public summary saved.' }); setBusy(false); if (ok) onClose(); };
  return <Modal open={open} onClose={onClose} title="Anonymised public summary" description="What candidates see before shortlist — on the talent page and in their application. Never include the client's name or identifying details." size="md"
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Save summary</Button></>}>
    <div class="form-grid">
      <Field label="Role title" class="span-2"><Input {...bind('title')} /></Field>
      <Field label="Function"><Input {...bind('function')} /></Field>
      <Field label="Seniority"><Input {...bind('seniority')} placeholder="e.g. Senior" /></Field>
      <Field label="City"><Input {...bind('city')} /></Field>
      <Field label="Work model"><Select value={v.workModel} options={WORK_MODELS} onChange={(e) => setV({ ...v, workModel: e.currentTarget.value })} /></Field>
      <Field label="Experience band"><Input {...bind('experienceBand')} /></Field>
      <Field label="Industry (generic)" hint="e.g. “Healthcare company” — not the client name."><Input {...bind('industry')} /></Field>
    </div>
  </Modal>;
}

export function RequirementDetail({ params, me }) {
  const q = useApi('requirements.get', { id: params.id });
  const recruiters = useApi(me.active.role === 'talhex_hr' ? 'hr.recruiters' : null);
  const [modal, setModal] = useState(null);
  const role = me.active.role;
  const isHr = role === 'talhex_hr';
  return <Query q={q}>{(r) => {
    const terminal = ['filled', 'closed', 'cancelled'].includes(r.status);
    const companyActive = r.companyServiceStatus === 'active';
    const canAdd = ['confirmed', 'on_hold'].includes(r.status);
    const ps = r.publicSummary;
    const hold = async () => {
      const v = await ask({ title: 'Put requirement on hold', message: 'The shortlist SLA pauses until you resume. The client is notified with your reason.', confirmLabel: 'Put on hold', fields: [{ name: 'reason', label: 'What client input is needed?', type: 'textarea', required: true, minLength: 5, placeholder: 'e.g. Confirm salary band for senior candidates' }] });
      if (v) act('hr.holdRequirement', { id: r.id, reason: v.reason.trim() }, { success: 'On hold — SLA paused.' });
    };
    const resume = async () => {
      const v = await ask({ title: 'Resume requirement', message: 'The SLA clock restarts from where it paused; the due date moves by the paused business days.', confirmLabel: 'Resume search', fields: [{ name: 'note', label: 'Note', type: 'text', placeholder: 'e.g. Client confirmed the salary band' }] });
      if (v) act('hr.resumeRequirement', { id: r.id, note: v.note?.trim() || undefined }, { success: (x) => `Resumed. New due date ${formatDate(x.sla.due)}.` });
    };
    const close = async () => {
      const v = await ask({ title: `Close “${r.title}”`, tone: 'danger', confirmLabel: 'Close requirement', message: 'All open applications are closed, their job-specific access grants are revoked and candidates are notified. Talent profiles are kept.',
        fields: [{ name: 'outcome', label: 'Outcome', type: 'select', value: 'closed', options: [['closed', 'Closed — no further hiring'], ['cancelled', 'Cancelled by client']] }, { name: 'reason', label: 'Reason', type: 'textarea', required: true, minLength: 5 }] });
      if (v) act('requirements.close', { id: r.id, reason: v.reason.trim(), outcome: v.outcome }, { success: 'Requirement closed.' });
    };
    const assign = (recruiterUserId) => recruiterUserId && act('hr.assignRecruiter', { id: r.id, recruiterUserId }, { success: 'Recruiter assigned and notified.' });
    const toggleListing = (listed) => act('hr.setListing', { id: r.id, listed }, { success: listed ? 'Anonymised listing published.' : 'Listing removed from the talent page.' });
    const byCol = Object.fromEntries(BOARD.map((c) => [c.id, r.candidates.filter((a) => c.stages.includes(a.stage))]));

    return <div class="stack-lg">
      <PageHeader back={{ to: '/hr/requirements', label: 'Requirements' }} eyebrow={`${r.companyName} · ${r.ref}`} title={r.title}
        meta={<><ReqStatus r={r} /><SlaBadge sla={r.sla} /><span class="muted small">{r.recruiter ? `Recruiter: ${r.recruiter.name}` : 'No recruiter assigned'}</span><Link to={`/hr/companies/${r.companyId}`} class="small">Client profile</Link></>}
        actions={<>
          {isHr && r.status === 'submitted' && <Button icon={CheckCircle2} disabled={!companyActive} onClick={() => setModal('confirm')} title={companyActive ? undefined : 'Activate the client service first'}>{r.revisionPending ? 'Re-confirm brief' : 'Confirm brief'}</Button>}
          {canAdd && <Button variant={r.status === 'confirmed' ? 'primary' : 'secondary'} icon={UserPlus} onClick={() => setModal('add')}>Add candidate</Button>}
          {r.status === 'confirmed' && <Button variant="secondary" icon={Pause} onClick={hold}>Put on hold</Button>}
          {r.status === 'on_hold' && <Button variant="secondary" icon={Play} onClick={resume}>Resume</Button>}
          {isHr && !terminal && <Button variant="danger" icon={XCircle} onClick={close}>Close</Button>}
        </>} />

      {r.status === 'submitted' && !companyActive && <Banner tone="warning" title={`${r.companyName}: ${SERVICE_STATUS[r.companyServiceStatus]?.label}`}
        actions={isHr && <Button size="sm" variant="secondary" to={`/hr/companies/${r.companyId}`}>Open client to activate</Button>}>
        This brief can’t be confirmed yet: confirming starts the 3–5 business-day shortlist SLA, which must not run before the client has accepted the quote. The service layer enforces this as well.
      </Banner>}
      {r.revisionPending && <Banner tone="warning" title="Client revised the confirmed brief">The SLA is paused until TALHEX re-confirms. {r.history[0]?.text}</Banner>}
      {r.status === 'submitted' && companyActive && !isHr && <Banner tone="info" title="Awaiting confirmation by the TALHEX HR manager">The SLA starts when the brief is confirmed and a recruiter is assigned.</Banner>}

      <section class="card" aria-labelledby="hr-board-title">
        <div class="card-head"><div><h2 class="card-title" id="hr-board-title">Candidate pipeline</h2><p class="card-subtitle">{plural(r.counts.total, 'candidate')} · {r.filled}/{r.openings} opening{r.openings === 1 ? '' : 's'} filled. Pre-shortlist columns are never visible to the client.</p></div>
          {canAdd && <div class="card-actions"><Button size="sm" variant="secondary" icon={Plus} onClick={() => setModal('add')}>Add from talent pool</Button></div>}</div>
        {r.status === 'submitted' && !r.counts.total ? <p class="hr-empty-line hr-board-empty"><Lock size={15} aria-hidden="true" />Candidates can be added once TALHEX confirms the brief.</p> : <div class="hr-board" role="list">
          {BOARD.map((c) => <div key={c.id} class={cx('hr-col', c.highlight && 'is-shortlist', c.id === 'closed' && 'is-closed')} role="listitem" aria-label={`${c.label}: ${byCol[c.id].length}`}>
            <div class="hr-col-head"><span>{c.label}</span><span class="hr-col-count">{byCol[c.id].length}</span></div>
            <div class="hr-col-body">{byCol[c.id].length ? byCol[c.id].map((a) => <BoardCard key={a.applicationId} a={a} />) : <span class="hr-col-empty">—</span>}</div>
            {c.id === 'assessment' && <div class="hr-col-gate"><Lock size={12} aria-hidden="true" /> Shortlist gate</div>}
          </div>)}
        </div>}
      </section>

      <div class="split wide-side hr-split">
        <div class="stack">
          <Card title="Brief">
            <div class="stack">
              {r.description && <p class="hr-prose">{r.description}</p>}
              <KV cols={3} items={[
                ['Department', r.department || '—'], ['Location', `${r.location} · ${WORK_MODELS[r.workModel] || r.workModel}`], ['Employment type', r.employmentType],
                ['Experience', `${r.experienceMin}–${r.experienceMax} years`], ['Salary (annual CTC)', formatSalaryRange(r.salaryMin, r.salaryMax)], ['Openings', `${r.openings} (${r.filled} filled)`],
              ]} />
              {r.responsibilities?.length > 0 && <div><h3 class="hr-h3">Responsibilities</h3><ul class="bullets small">{r.responsibilities.map((x) => <li key={x}>{x}</li>)}</ul></div>}
              {r.skills?.length > 0 && <div><h3 class="hr-h3">Skills</h3><div class="row-sm">{r.skills.map((s) => <span key={s} class="tag">{s}</span>)}</div></div>}
              <div class="grid cols-2">
                <div><h3 class="hr-h3">Assessment criteria</h3><p class="small">{r.assessmentCriteria || <span class="muted">Not specified</span>}</p></div>
                <div><h3 class="hr-h3">Hiring criteria</h3><p class="small">{r.hiringCriteria || <span class="muted">Not specified</span>}</p></div>
              </div>
              <div><h3 class="hr-h3">Selection process</h3><ol class="hr-steps">{(r.selectionProcess || []).map((x) => <li key={x}>{x}</li>)}</ol></div>
              <p class="small muted">Hiring managers: {r.hiringManagers.map((x) => x.name).join(', ') || 'none assigned (company admins only)'}</p>
            </div>
          </Card>
          <Card title="History" subtitle="Every change is also in the tamper-evident audit log.">
            <Timeline items={r.history.map((x) => ({ at: x.at, title: x.text, actor: `${x.byName}` }))} />
          </Card>
        </div>

        <div class="stack">
          <Card title="Shortlist SLA" subtitle={`Target ${r.sla.target} after confirmation`}>
            <div class="stack-sm">
              <SlaBadge sla={r.sla} showDetail />
              <KV cols={2} items={[
                ['Clock started', r.sla.start ? formatDate(r.sla.start) : 'On confirmation'],
                ['Target window', r.sla.due ? `${formatDate(r.sla.earliest)} – ${formatDate(r.sla.due)}` : '—'],
                ['Business days elapsed', r.sla.elapsed ?? (r.sla.businessDaysTaken ?? '—')],
                ['Remaining', r.sla.remaining ?? '—'],
                ['Paused business days', r.sla.pausedDays ?? 0],
                ['First shortlist', r.firstShortlistAt ? formatDate(r.firstShortlistAt) : 'Not yet'],
              ]} />
              {r.sla.holidaysInWindow?.length > 0 && <p class="small">Holidays skipped: {r.sla.holidaysInWindow.map((h) => `${h.name} (${formatDate(h.date)})`).join(', ')}</p>}
              {r.slaPauses?.length > 0 && <div><h3 class="hr-h3">Pauses</h3><ul class="hr-pauses">{r.slaPauses.map((p, i) => <li key={i}><span>{formatDate(p.from)} → {p.to ? formatDate(p.to) : 'ongoing'}</span><span class="muted">{p.reason}</span></li>)}</ul></div>}
              <p class="xsmall muted">A shortlist target, not a guaranteed hire. Weekends and listed holidays (IST) are excluded.</p>
            </div>
          </Card>

          <Card title="Recruiter">
            {isHr && !terminal
              ? <Field label="Assigned recruiter" hint="Reassigning moves open applications to the new recruiter.">
                <Select value={r.recruiter?.id || ''} placeholder="Unassigned" options={(recruiters.data || []).map((x) => [x.userId, `${x.name} (${x.openRequirements} active)`])} onChange={(e) => assign(e.currentTarget.value)} />
              </Field>
              : <p>{r.recruiter?.name || <span class="muted">Unassigned</span>}</p>}
          </Card>

          <Card title="Talent-page listing" subtitle="Opt-in, anonymised. The client’s name is never shown before shortlist."
            actions={isHr && <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setModal('summary')}>Edit summary</Button>}>
            <div class="stack-sm">
              {isHr ? <Toggle label={r.listedOnTalentPage ? 'Listed on the talent page' : 'Not listed'} hint={r.status === 'confirmed' ? 'Candidates can express interest; you review every application.' : 'Only confirmed requirements can be listed.'}
                checked={r.listedOnTalentPage} disabled={r.status !== 'confirmed' && !r.listedOnTalentPage} onChange={(e) => toggleListing(e.currentTarget.checked)} />
                : <Pill tone={r.listedOnTalentPage ? 'success' : 'neutral'} icon={r.listedOnTalentPage ? Eye : EyeOff}>{r.listedOnTalentPage ? 'Listed' : 'Not listed'}</Pill>}
              {ps ? <dl class="hr-public">
                {[['Title', ps.title], ['Function', ps.function], ['Seniority', ps.seniority], ['City', ps.city], ['Work model', WORK_MODELS[ps.workModel] || ps.workModel], ['Experience', ps.experienceBand], ['Industry', ps.industry]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '—'}</dd></div>)}
              </dl> : <p class="small muted">A default anonymised summary is generated when the brief is confirmed.</p>}
            </div>
          </Card>
          <Note>The pipeline board is TALHEX-only. Clients see aggregate counts for pre-shortlist stages and candidate details only after the shortlist gate.</Note>
        </div>
      </div>

      {modal === 'confirm' && <ConfirmModal open onClose={() => setModal(null)} r={r} />}
      {modal === 'summary' && <SummaryModal open onClose={() => setModal(null)} r={r} />}
      <AddToRequirementModal open={modal === 'add'} onClose={() => setModal(null)} requirementId={r.id} requirementTitle={r.title} />
    </div>;
  }}</Query>;
}

