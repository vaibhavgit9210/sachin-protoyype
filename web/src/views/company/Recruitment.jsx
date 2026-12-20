import { useMemo, useState } from 'preact/hooks';
import { Briefcase, Plus, Save, Send } from 'lucide-preact';
import { formatSalaryRange, relativeTime } from '../../../../core/format.js';
import { WORK_MODELS } from '../../../../core/workflow.js';
import { navigate } from '../../lib/router.jsx';
import { act, ask, useApi } from '../../lib/store.js';
import { Banner, Button, Card, EmptyState, Field, Input, Loading, MultiCheck, Note, PageHeader, Pill, Query, RadioCards, Select, Table, Tabs, Textarea, useForm } from '../../ui/index.jsx';
import { canRecruit, isAdmin, PrivacyLine, ReqStatusPill, SlaCell } from './shared.jsx';

const GROUPS = {
  active: { label: 'Active', statuses: ['submitted', 'confirmed', 'on_hold'] },
  draft: { label: 'Drafts', statuses: ['draft'] },
  closed: { label: 'Closed', statuses: ['filled', 'closed', 'cancelled'] },
};

export function RequirementList({ me, query }) {
  const q = useApi('requirements.list');
  const tab = GROUPS[query.tab] ? query.tab : 'active';
  return <div class="stack-lg">
    <PageHeader title="Recruitment" subtitle={me.active.role === 'hiring_manager' ? 'Roles you are assigned to as hiring manager.' : 'Your job requirements, shortlist targets and candidates.'}
      actions={canRecruit(me) && <Button icon={Plus} to="/company/recruitment/new">New requirement</Button>} />
    {me.active.companyStatus !== 'active' && <Banner tone="warning" title="Service not active yet">You can draft and submit requirements now. TALHEX confirms them — and the shortlist SLA starts — once your quote is accepted.</Banner>}
    <Query q={q}>{(rows) => {
      const counts = Object.fromEntries(Object.entries(GROUPS).map(([k, g]) => [k, rows.filter((r) => g.statuses.includes(r.status)).length]));
      const shown = rows.filter((r) => GROUPS[tab].statuses.includes(r.status));
      return <Card pad={false}>
        <div class="co-tabs-pad"><Tabs value={tab} onChange={(t) => navigate(`/company/recruitment?tab=${t}`, { replace: true, keepScroll: true })}
          tabs={Object.entries(GROUPS).map(([id, g]) => ({ id, label: g.label, count: counts[id] }))} /></div>
        <Table rows={shown} rowHref={(r) => `/company/recruitment/${r.id}`}
          empty={<EmptyState icon={Briefcase} title={tab === 'draft' ? 'No drafts' : tab === 'closed' ? 'No closed requirements' : 'No active requirements'}
            action={canRecruit(me) && tab !== 'closed' && <Button icon={Plus} to="/company/recruitment/new">New requirement</Button>}>
            {tab === 'active' ? 'Submit a requirement and TALHEX will confirm the brief, assign a recruiter and set the target shortlist date.' : null}</EmptyState>}
          columns={[
            { key: 'title', label: 'Position', sort: true, width: '27%', render: (r) => <span class="co-pos"><span class="cell-title">{r.title}</span><span class="cell-sub">{r.ref}</span><span class="cell-sub">{[r.department, r.location, r.workModelLabel].filter(Boolean).join(' · ')}</span></span> },
            { key: 'status', label: 'Status', sort: (r) => r.statusLabel, render: (r) => <ReqStatusPill req={r} /> },
            { key: 'sla', label: 'Shortlist SLA', render: (r) => <SlaCell sla={r.sla} /> },
            { key: 'candidates', label: 'Candidates', sort: (r) => r.counts.shortlisted + r.counts.interview + r.counts.offer, render: (r) => <CandidatesCell r={r} /> },
            { key: 'awaitingClient', label: 'Awaiting you', align: 'center', sort: true, render: (r) => r.awaitingClient ? <Pill tone="plum" size="sm" icon={false}>{r.awaitingClient}</Pill> : <span class="muted">—</span> },
            { key: 'updatedAt', label: 'Recruiter', sort: true, render: (r) => <span class="co-pos"><span class="small">{r.recruiter?.name || <span class="muted">To be assigned</span>}</span><span class="cell-sub nowrap">Updated {relativeTime(r.updatedAt)}</span></span> },
          ]} />
        <div class="card-body"><PrivacyLine>Sourcing, screening and assessment counts are aggregates. You see named candidates only after TALHEX approves the shortlist (and, with blind shortlisting, after each candidate confirms interest).</PrivacyLine></div>
      </Card>;
    }}</Query>
  </div>;
}

function CandidatesCell({ r }) {
  const c = r.counts;
  const parts = [c.shortlisted && `${c.shortlisted} shortlisted`, c.interview && `${c.interview} interviewing`, c.offer && `${c.offer} offer`, c.hired && `${c.hired} hired`].filter(Boolean);
  const pre = c.screening + c.assessed;
  return <span class="co-cands">
    <span class="small">{parts.join(' · ') || <span class="muted">None shared yet</span>}</span>
    {pre > 0 && <span class="cell-sub">{pre} in screening/assessment</span>}
  </span>;
}

// ------------------------------------------------------------------ requirement form (new + edit)
const toLpa = (n) => (n == null || n === '' ? '' : String(Number(n) / 100000));
const fromLpa = (s) => (s === '' || s == null ? '' : Math.round(Number(s) * 100000));
const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
const csv = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

function initialValues(r) {
  return {
    title: r?.title || '', department: r?.department || '', location: r?.location || '', workModel: r?.workModel || 'hybrid', employmentType: r?.employmentType || 'Full-time',
    openings: String(r?.openings ?? 1), experienceMin: r ? String(r.experienceMin ?? '') : '', experienceMax: r ? String(r.experienceMax ?? '') : '',
    salaryMin: toLpa(r?.salaryMin), salaryMax: toLpa(r?.salaryMax), skills: (r?.skills || []).join(', '), description: r?.description || '',
    responsibilities: (r?.responsibilities || []).join('\n'), hiringCriteria: r?.hiringCriteria || '', assessmentCriteria: r?.assessmentCriteria || '',
    selectionProcess: (r?.selectionProcess || ['TALHEX screening', 'Client interview', 'Offer']).join('\n'), hiringManagerUserIds: (r?.hiringManagers || []).map((m) => m.id),
  };
}

function toPayload(v) {
  return {
    title: v.title.trim(), department: v.department.trim(), location: v.location.trim(), workModel: v.workModel, employmentType: v.employmentType,
    openings: v.openings === '' ? 1 : Number(v.openings), experienceMin: v.experienceMin === '' ? 0 : Number(v.experienceMin), experienceMax: v.experienceMax === '' ? 0 : Number(v.experienceMax),
    salaryMin: fromLpa(v.salaryMin) || null, salaryMax: fromLpa(v.salaryMax) || null, skills: csv(v.skills), description: v.description.trim(), responsibilities: lines(v.responsibilities),
    hiringCriteria: v.hiringCriteria.trim(), assessmentCriteria: v.assessmentCriteria.trim(), selectionProcess: lines(v.selectionProcess),
  };
}

export function NewRequirement({ me }) {
  return <div class="stack-lg">
    <PageHeader back={{ to: '/company/recruitment', label: 'Recruitment' }} title="New requirement" subtitle="Share the role brief. TALHEX reviews it, assigns a recruiter and confirms your target shortlist date." />
    <RequirementForm me={me} />
  </div>;
}

export function EditRequirement({ me, params }) {
  const q = useApi('requirements.get', { id: params.id });
  return <Query q={q}>{(r) => <div class="stack-lg">
    <PageHeader back={{ to: `/company/recruitment/${r.id}`, label: r.title }} eyebrow={r.ref} title="Edit requirement" />
    {['confirmed', 'on_hold'].includes(r.status) && <Banner tone="warning" title="This brief is already confirmed">Changes to the title, description, experience, salary, location, work model, skills or openings are material: the brief returns to TALHEX for re-confirmation and the shortlist clock {r.firstShortlistAt ? 'pauses until it is re-confirmed' : 'restarts on re-confirmation'}.</Banner>}
    <RequirementForm me={me} existing={r} />
  </div>}</Query>;
}

const MATERIAL = ['title', 'description', 'experienceMin', 'experienceMax', 'salaryMin', 'salaryMax', 'location', 'workModel', 'skills', 'openings'];

function RequirementForm({ me, existing }) {
  const f = useForm(initialValues(existing));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null);
  const admin = isAdmin(me);
  const members = useApi(admin && !existing ? 'company.members' : null);
  const hmOptions = useMemo(() => (members.data || []).filter((m) => ['hiring_manager', 'company_admin'].includes(m.role) && m.status !== 'disabled').map((m) => ({ value: m.userId, label: `${m.name} (${m.roleLabel})` })), [members.data]);
  const v = f.values;

  const validate = () => {
    const e = {};
    if (!v.title.trim()) e.title = 'Enter the job title.';
    if (!v.location.trim()) e.location = 'Enter the city or location.';
    if (v.experienceMin !== '' && v.experienceMax !== '' && Number(v.experienceMin) > Number(v.experienceMax)) e.experienceMin = 'Minimum cannot exceed maximum.';
    if (v.salaryMin !== '' && v.salaryMax !== '' && Number(v.salaryMin) > Number(v.salaryMax)) e.salaryMin = 'Minimum cannot exceed maximum.';
    if (v.openings !== '' && (Number(v.openings) < 1 || !Number.isInteger(Number(v.openings)))) e.openings = 'Enter a whole number of openings (1 or more).';
    setErrors(e);
    return !Object.keys(e).length;
  };
  const onError = (e) => { const fields = e.details?.fields || []; if (fields.length) setErrors(Object.fromEntries(fields.map((k) => [k, e.message]))); };

  const create = async (submit) => {
    if (!validate()) return;
    setBusy(submit ? 'submit' : 'draft');
    const r = await act('requirements.create', { ...toPayload(v), hiringManagerUserIds: v.hiringManagerUserIds, submit }, { success: submit ? 'Requirement submitted to TALHEX for confirmation.' : 'Draft saved.', onError });
    setBusy(null);
    if (r) navigate(`/company/recruitment/${r.id}`);
  };
  const save = async () => {
    if (!validate()) return;
    const payload = toPayload(v);
    const changedMaterial = MATERIAL.some((k) => JSON.stringify(payload[k] ?? null) !== JSON.stringify(normal(existing, k)));
    if (['confirmed', 'on_hold'].includes(existing.status) && changedMaterial) {
      const ok = await ask({ title: 'Send revised brief to TALHEX?', message: 'This is a material change. The requirement goes back to TALHEX for re-confirmation and the shortlist SLA is paused until then. Shortlisted candidates stay available to you.', confirmLabel: 'Save and send for re-confirmation' });
      if (!ok) return;
    }
    setBusy('save');
    const r = await act('requirements.update', { id: existing.id, ...payload }, { success: 'Requirement updated.', onError });
    setBusy(null);
    if (r) navigate(`/company/recruitment/${existing.id}`);
  };

  return <form class="split wide-side co-form" onSubmit={(e) => { e.preventDefault(); existing ? save() : create(true); }} noValidate>
    <div class="stack-lg">
      <Card title="Role">
        <div class="form-grid">
          <Field label="Job title" required error={errors.title} class="span-2"><Input {...f.bind('title')} placeholder="e.g. Senior Product Manager" maxLength={120} /></Field>
          <Field label="Function / department" optional><Input {...f.bind('department')} placeholder="e.g. Product" /></Field>
          <Field label="Employment type"><Select {...f.bind('employmentType')} options={['Full-time', 'Contract', 'Internship']} /></Field>
          <Field label="City / location" required error={errors.location}><Input {...f.bind('location')} placeholder="e.g. Bengaluru" /></Field>
          <Field label="Openings" error={errors.openings}><Input type="number" min="1" step="1" {...f.bind('openings')} /></Field>
          <Field label="Work model" required class="span-2">
            <RadioCards name="workModel" columns={3} value={v.workModel} onChange={(x) => f.set('workModel', x)} options={Object.entries(WORK_MODELS).map(([value, label]) => ({ value, label }))} />
          </Field>
        </div>
      </Card>
      <Card title="Experience & compensation">
        <div class="form-grid">
          <Field label="Minimum experience (years)" error={errors.experienceMin}><Input type="number" min="0" {...f.bind('experienceMin')} /></Field>
          <Field label="Maximum experience (years)"><Input type="number" min="0" {...f.bind('experienceMax')} /></Field>
          <Field label="Salary range from (₹ LPA)" optional error={errors.salaryMin} hint="Annual CTC in lakhs per annum"><Input type="number" min="0" step="0.5" {...f.bind('salaryMin')} placeholder="e.g. 18" /></Field>
          <Field label="Salary range to (₹ LPA)" optional hint={v.salaryMin || v.salaryMax ? `Shown to TALHEX as ${formatSalaryRange(fromLpa(v.salaryMin), fromLpa(v.salaryMax))}` : 'Never shown to candidates without your approval'}><Input type="number" min="0" step="0.5" {...f.bind('salaryMax')} placeholder="e.g. 24" /></Field>
        </div>
      </Card>
      <Card title="Brief">
        <div class="stack">
          <Field label="Role brief" hint="What the role is for, the team, and what success looks like in the first 6–12 months."><Textarea rows={5} {...f.bind('description')} /></Field>
          <Field label="Key responsibilities" optional hint="One per line"><Textarea rows={4} {...f.bind('responsibilities')} /></Field>
          <Field label="Must-have skills" optional hint="Comma separated, e.g. SQL, Power BI, stakeholder management"><Input {...f.bind('skills')} /></Field>
          <Field label="Hiring criteria / deal-breakers" optional><Textarea rows={3} {...f.bind('hiringCriteria')} /></Field>
          <Field label="How should candidates be assessed?" optional hint="Job-relevant assessments only. TALHEX records the source and notes for each result."><Textarea rows={3} {...f.bind('assessmentCriteria')} /></Field>
          <Field label="Selection process" hint="One step per line"><Textarea rows={3} {...f.bind('selectionProcess')} /></Field>
        </div>
      </Card>
      {admin && !existing && <Card title="Hiring managers" subtitle="Hiring managers see only the requirements they are assigned to.">
        {members.loading ? <Loading inline /> : hmOptions.length ? <MultiCheck options={hmOptions} value={v.hiringManagerUserIds} onChange={(x) => f.set('hiringManagerUserIds', x)} /> : <p class="small muted">No hiring managers yet — invite them from Settings › Users & roles.</p>}
      </Card>}
    </div>
    <div class="stack co-sticky">
      <Card title={existing ? 'Save changes' : 'Submit to TALHEX'}>
        <div class="stack">
          {existing
            ? <Button type="submit" icon={Save} loading={busy === 'save'} block>Save changes</Button>
            : <>
              <Button type="submit" icon={Send} loading={busy === 'submit'} block>Submit to TALHEX</Button>
              <Button variant="secondary" icon={Save} loading={busy === 'draft'} onClick={() => create(false)} block>Save as draft</Button>
            </>}
          <ol class="co-steps">
            <li><strong>TALHEX confirms the brief</strong><span>Reviews requirements, assigns a recruiter and sets the target shortlist date.</span></li>
            <li><strong>The shortlist clock starts</strong><span>Target: first shortlist in 3–5 business days after confirmation (weekends and listed holidays excluded).</span></li>
            <li><strong>You review structured dossiers</strong><span>Consented, recruiter-approved profiles — in your workspace{me.active.delivery !== 'digital' ? ' and as organised files' : ''}.</span></li>
          </ol>
          <Note kind="info" title="Shortlist target, not a guarantee">The SLA covers delivery of a structured shortlist. Hiring decisions are always yours.</Note>
          {me.active.companyStatus !== 'active' && <Note kind="warning">Your service is not active yet — TALHEX can confirm this requirement once your quote is accepted.</Note>}
          <PrivacyLine>Candidates only see a general role summary (no company name) until they are shortlisted.</PrivacyLine>
        </div>
      </Card>
    </div>
  </form>;
}

function normal(r, k) {
  const v = r[k];
  if (v === undefined || v === '') return null;
  return v;
}
