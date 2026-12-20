// Talent pool: search, create (with duplicate detection), profile detail, add to a requirement.
import { useEffect, useState } from 'preact/hooks';
import { FileText, Plus, UserPlus, Users } from 'lucide-preact';
import { formatDate, formatLPA } from '../../../../core/format.js';
import { Link, navigate } from '../../lib/router.jsx';
import { act, useApi } from '../../lib/store.js';
import {
  Banner, Button, Card, DocActions, EmptyState, Field, Input, KV, Modal, Note, PageHeader, Pill, Query, StagePill, Table, Textarea,
} from '../../ui/index.jsx';
import { AddToRequirementModal, Count, FilterBar, PersonCell, SearchBox, useDebounced, useQueryFilters, When } from './shared.jsx';

export function TalentList({ query }) {
  const f = useQueryFilters(query, ['q']);
  const [q, setQ] = useState(f.values.q || '');
  const dq = useDebounced(q, 250);
  useEffect(() => { if (dq !== (f.values.q || '')) f.set('q', dq); }, [dq]);
  const res = useApi('hr.talentSearch', { q: dq });
  const [create, setCreate] = useState(false);
  return <div class="stack">
    <PageHeader title="Talent pool" subtitle="TALHEX-owned profiles. Clients never search the pool; they only see consented dossiers after the shortlist gate."
      actions={<Button icon={UserPlus} onClick={() => setCreate(true)}>Add talent</Button>} />
    <FilterBar active={!!q} onReset={() => setQ('')}>
      <SearchBox value={q} onInput={setQ} placeholder="Name, email, city, headline or skill" label="Search talent" />
      {res.data && <Count n={res.data.length} label={res.data.length === 1 ? 'profile' : 'profiles'} />}
    </FilterBar>
    <Query q={res}>{(rows) => <Card pad={false}>
      <Table rowKey="personId" rows={rows} rowHref={(p) => `/hr/talent/${p.personId}`} initialSort={{ key: 'updated', dir: 'desc' }}
        empty={<EmptyState icon={Users} title="No matching talent">Try a skill or city, or add a new profile.</EmptyState>}
        columns={[
          { key: 'name', label: 'Talent', sort: (p) => p.fullName, render: (p) => <PersonCell name={p.fullName} sub={p.headline || '—'} /> },
          { key: 'exp', label: 'Experience', sort: (p) => p.experienceYears ?? -1, render: (p) => (p.experienceYears != null ? `${p.experienceYears} yrs` : '—') },
          { key: 'city', label: 'City', sort: (p) => p.city || '', render: (p) => p.city || '—' },
          { key: 'skills', label: 'Skills', render: (p) => <span class="hr-tags">{p.skills.slice(0, 3).map((s) => <span key={s} class="tag">{s}</span>)}{p.skills.length > 3 && <span class="muted xsmall">+{p.skills.length - 3}</span>}</span> },
          { key: 'apps', label: 'Applications', sort: (p) => p.openApplications, render: (p) => <span class="small">{p.openApplications} open · {p.totalApplications} total</span> },
          { key: 'status', label: 'Status', render: (p) => <span class="row-sm">{p.employed && <Pill size="sm" tone="success">Employed via TALHEX</Pill>}<Pill size="sm" tone={p.hasAccount ? 'slate' : 'muted'} icon={false}>{p.hasAccount ? 'Has account' : 'No account'}</Pill></span> },
          { key: 'updated', label: 'Updated', sort: (p) => p.updatedAt || '', render: (p) => <When at={p.updatedAt} /> },
        ]} />
    </Card>}</Query>
    <Note>Search covers name, email, city, headline and skills. A person has one profile; each role they are considered for is a separate application.</Note>
    {create && <CreateTalentModal onClose={() => setCreate(false)} />}
  </div>;
}

const EMPTY = { fullName: '', email: '', phone: '', city: '', headline: '', experienceYears: '', currentEmployer: '', skills: '', summary: '', education: '', noticePeriodDays: '', currentCtc: '', expectedCtc: '' };

function CreateTalentModal({ onClose }) {
  const [v, setV] = useState(EMPTY);
  const [dup, setDup] = useState(null);
  const [busy, setBusy] = useState(false);
  const bind = (k) => ({ value: v[k], onInput: (e) => { setV({ ...v, [k]: e.currentTarget.value }); if (dup && (k === 'email' || k === 'phone')) setDup(null); } });
  const submit = async (linkExisting = false) => {
    setBusy(true);
    const args = { ...v, skills: v.skills.split(',').map((s) => s.trim()).filter(Boolean), linkExisting,
      experienceYears: v.experienceYears === '' ? undefined : Number(v.experienceYears), noticePeriodDays: v.noticePeriodDays === '' ? undefined : Number(v.noticePeriodDays),
      currentCtc: v.currentCtc === '' ? undefined : Number(v.currentCtc), expectedCtc: v.expectedCtc === '' ? undefined : Number(v.expectedCtc) };
    const r = await act('hr.createTalent', args, { quiet: false });
    setBusy(false);
    if (!r) return;
    if (r.status === 'duplicate_found') { setDup(r.duplicate); return; }
    onClose();
    navigate(`/hr/talent/${r.personId}`);
  };
  const ok = v.fullName.trim().length >= 2 && /.+@.+\..+/.test(v.email.trim());
  return <Modal open onClose={onClose} title="Add talent" description="Create a profile for someone you sourced. Duplicates are detected by email or phone." size="lg"
    footer={dup ? <><Button variant="ghost" onClick={() => setDup(null)}>Edit details</Button><Button onClick={() => submit(true)} loading={busy}>Open existing profile</Button></>
      : <><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => submit(false)} loading={busy} disabled={!ok}>Create profile</Button></>}>
    <div class="stack">
      {dup && <Banner tone="warning" title="This person is already in the talent pool">
        {dup.fullName} ({dup.email}) matches on <strong>{dup.matchedOn}</strong>. Use the existing profile instead of creating a duplicate — one person, one profile.
      </Banner>}
      <div class="form-grid">
        <Field label="Full name" required><Input {...bind('fullName')} autoComplete="off" /></Field>
        <Field label="Email" required><Input type="email" {...bind('email')} autoComplete="off" /></Field>
        <Field label="Phone" optional><Input type="tel" {...bind('phone')} placeholder="+91 …" /></Field>
        <Field label="City" optional><Input {...bind('city')} /></Field>
        <Field label="Headline" optional class="span-2"><Input {...bind('headline')} placeholder="e.g. Senior Backend Engineer · Payments" /></Field>
        <Field label="Experience (years)" optional><Input type="number" min="0" step="0.5" {...bind('experienceYears')} /></Field>
        <Field label="Current employer" optional hint="Withheld from clients unless the candidate consents."><Input {...bind('currentEmployer')} /></Field>
        <Field label="Skills" optional class="span-2" hint="Comma-separated."><Input {...bind('skills')} placeholder="Go, PostgreSQL, Kafka" /></Field>
        <Field label="Summary" optional class="span-2"><Textarea rows={3} {...bind('summary')} /></Field>
        <Field label="Education" optional><Input {...bind('education')} /></Field>
        <Field label="Notice period (days)" optional><Input type="number" min="0" {...bind('noticePeriodDays')} /></Field>
        <Field label="Current CTC (₹/yr)" optional><Input type="number" min="0" {...bind('currentCtc')} /></Field>
        <Field label="Expected CTC (₹/yr)" optional><Input type="number" min="0" {...bind('expectedCtc')} /></Field>
      </div>
      <p class="hint small">Record only job-relevant information. The person can claim their profile later from the talent portal; consent is recorded per application.</p>
    </div>
  </Modal>;
}

export function TalentDetail({ params }) {
  const q = useApi('hr.talent', { personId: params.personId });
  const [add, setAdd] = useState(false);
  return <Query q={q}>{(t) => {
    const p = t.person; const prof = t.profile || {};
    const hidden = t.applications.filter((a) => !a.visibleToYou).length;
    return <div class="stack">
      <PageHeader back={{ to: '/hr/talent', label: 'Talent pool' }} title={p.fullName} subtitle={prof.headline}
        meta={<><Pill size="sm" tone={t.hasAccount ? 'slate' : 'muted'} icon={false}>{t.hasAccount ? 'Has talent account' : 'No account yet'}</Pill>{p.city && <span class="small muted">{p.city}</span>}<span class="small muted">Source: {prof.source === 'recruiter_sourced' ? 'Sourced by recruiter' : 'Registered via talent page'}</span></>}
        actions={<Button icon={Plus} onClick={() => setAdd(true)}>Add to requirement</Button>} />
      <div class="split wide-side hr-split">
        <div class="stack">
          <Card title="Profile">
            <div class="stack-sm">
              <KV cols={3} items={[
                ['Email', p.email], ['Phone', p.phone || '—'], ['City', p.city || '—'],
                ['Experience', prof.experienceYears != null ? `${prof.experienceYears} years` : '—'], ['Current employer', prof.currentEmployer || '—'], ['Notice period', prof.noticePeriodDays != null ? `${prof.noticePeriodDays} days` : '—'],
                ['Current CTC', formatLPA(prof.currentCtc)], ['Expected CTC', formatLPA(prof.expectedCtc)], ['Education', prof.education || '—'],
              ]} />
              {prof.summary && <p class="small">{prof.summary}</p>}
              {prof.skills?.length > 0 && <div class="hr-tags">{prof.skills.map((s) => <span key={s} class="tag">{s}</span>)}</div>}
              {prof.blockedCompanies?.length > 0 && <Banner tone="info" title="Do not share with">{prof.blockedCompanies.join(', ')} — enforced when adding to a requirement and at the shortlist gate.</Banner>}
            </div>
          </Card>
          <Card title="Applications" subtitle="Each role is a separate application with its own consent and access grants.">
            {t.applications.length ? <Table dense rowKey="ref" rows={t.applications} rowHref={(a) => (a.visibleToYou && a.applicationId ? `/hr/applications/${a.applicationId}` : null)} columns={[
              { key: 'ref', label: 'Ref', render: (a) => <span class="mono small">{a.ref}</span> },
              { key: 'role', label: 'Role', render: (a) => (a.visibleToYou ? <span class="hr-cell-text"><span class="cell-title">{a.requirementTitle}</span><span class="cell-sub">{a.companyName}</span></span>
                : <span class="redacted" title="Assigned to another recruiter's client">Not assigned to you</span>) },
              { key: 'stage', label: 'Stage', render: (a) => <StagePill stage={a.stage} /> },
              { key: 'updated', label: 'Updated', render: (a) => <When at={a.updatedAt} /> },
            ]} /> : <p class="small muted">Not considered for any role yet.</p>}
            {hidden > 0 && <p class="xsmall muted mt-8">{hidden} application(s) belong to clients you are not assigned to — only the stage is shown.</p>}
          </Card>
          {t.employments.length > 0 && <Card title="Employment records">
            <ul class="hr-doclist">{t.employments.map((e) => <li key={e.id}><span class="hr-cell-text"><span class="cell-title">{e.title}</span><span class="cell-sub">{e.companyName} · started {formatDate(e.startDate)}</span></span><Pill size="sm" tone={e.status === 'active' ? 'success' : 'neutral'}>{e.status}</Pill></li>)}</ul>
          </Card>}
        </div>
        <div class="stack">
          <Card title="CV" icon={FileText}>
            {t.cv ? <div class="stack-sm"><p class="small"><strong>{t.cv.filename}</strong><br /><span class="muted">v{t.cv.version} · uploaded {formatDate(t.cv.uploadedAt)} · scan {t.cv.scanStatus}</span></p>
              {t.cv.scanStatus === 'clean' ? <DocActions doc={{ id: t.cv.id, version: t.cv.version, filename: t.cv.filename, title: 'CV' }} /> : <p class="small muted">Downloads are blocked until the file scan is clean.</p>}
            </div> : <p class="small muted">No CV uploaded. The candidate can upload one from the talent portal.</p>}
          </Card>
          <Note kind="privacy">The talent account and profile are kept when an application is rejected or withdrawn; only job-specific access is revoked. Profiles follow the retention policy in Admin settings.</Note>
          <p class="small"><Link to="/hr/requirements">Browse open requirements</Link></p>
        </div>
      </div>
      <AddToRequirementModal open={add} onClose={() => setAdd(false)} personId={p.id} personName={p.fullName} />
    </div>;
  }}</Query>;
}
