// Talent portal — profile and CV. Edits flag open dossiers for the recruiter to re-review before a new
// version is approved for any client (the client keeps seeing the last approved version meanwhile).
import { useEffect, useState } from 'preact/hooks';
import { FileText, Info, Save, ShieldCheck } from 'lucide-preact';
import { formatDate, formatLPA } from '../../../../core/format.js';
import { act, useApi } from '../../lib/store.js';
import { Banner, Button, Card, DocActions, Field, FileDrop, FileIcon, Input, PageHeader, Pill, Progress, Query, Textarea } from '../../ui/index.jsx';

const toForm = (d) => ({
  fullName: d.person.fullName || '', phone: d.person.phone || '', city: d.person.city || '',
  headline: d.profile.headline || '', summary: d.profile.summary || '', currentEmployer: d.profile.currentEmployer || '', education: d.profile.education || '',
  experienceYears: d.profile.experienceYears ?? '', noticePeriodDays: d.profile.noticePeriodDays ?? '',
  currentLpa: d.profile.currentCtc ? String(+(d.profile.currentCtc / 100000).toFixed(2)) : '', expectedLpa: d.profile.expectedCtc ? String(+(d.profile.expectedCtc / 100000).toFixed(2)) : '',
  skills: (d.profile.skills || []).join(', '),
});

function ProfileForm({ data }) {
  const [v, setV] = useState(toForm(data));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  useEffect(() => setV(toForm(data)), [data.profile.updatedAt]);
  const bind = (k) => ({ value: v[k], onInput: (e) => setV({ ...v, [k]: e.currentTarget.value }) });
  const lpa = (x) => (x === '' ? null : Math.round(Number(x) * 100000));
  const submit = async (e) => {
    e.preventDefault();
    setErr(null);
    if (v.fullName.trim().length < 2) return setErr('Enter your full name.');
    for (const k of ['experienceYears', 'noticePeriodDays', 'currentLpa', 'expectedLpa']) if (v[k] !== '' && (Number.isNaN(Number(v[k])) || Number(v[k]) < 0)) return setErr('Numbers must be zero or more.');
    setBusy(true);
    await act('talent.updateProfile', {
      fullName: v.fullName.trim(), phone: v.phone.trim(), city: v.city.trim(), headline: v.headline.trim(), summary: v.summary.trim(), currentEmployer: v.currentEmployer.trim(), education: v.education.trim(),
      experienceYears: v.experienceYears, noticePeriodDays: v.noticePeriodDays, currentCtc: lpa(v.currentLpa), expectedCtc: lpa(v.expectedLpa),
      skills: v.skills.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 30),
    }, { success: 'Profile saved' });
    setBusy(false);
  };
  return <form class="stack" onSubmit={submit}>
    <Card title="About you">
      <div class="form-grid">
        <Field label="Full name" required><Input {...bind('fullName')} autoComplete="name" /></Field>
        <Field label="Email" hint="Contact TALHEX to change your sign-in email."><Input value={data.person.email} disabled /></Field>
        <Field label="Phone" optional><Input {...bind('phone')} type="tel" autoComplete="tel" /></Field>
        <Field label="City" optional><Input {...bind('city')} autoComplete="address-level2" /></Field>
      </div>
    </Card>
    <Card title="Experience">
      <div class="form-grid">
        <Field label="Headline" class="span-2" hint="e.g. Senior Backend Engineer · Payments"><Input {...bind('headline')} maxLength={120} /></Field>
        <Field label="Summary" class="span-2" hint="A few lines about your experience and what you’re looking for."><Textarea rows={4} {...bind('summary')} maxLength={1500} /></Field>
        <Field label="Years of experience"><Input {...bind('experienceYears')} type="number" min="0" max="60" inputMode="numeric" /></Field>
        <Field label="Current employer" optional hint="Shared with a client only if you consent, after you confirm interest."><Input {...bind('currentEmployer')} /></Field>
        <Field label="Skills" class="span-2" hint="Separate with commas"><Input {...bind('skills')} /></Field>
        <Field label="Education" class="span-2" optional><Input {...bind('education')} /></Field>
      </div>
    </Card>
    <Card title="Availability & compensation" subtitle="Shared with a client only if you consent to share salary and notice period.">
      <div class="form-grid">
        <Field label="Notice period (days)"><Input {...bind('noticePeriodDays')} type="number" min="0" max="180" inputMode="numeric" /></Field>
        <div />
        <Field label="Current annual CTC (₹ lakhs)" optional hint={v.currentLpa ? formatLPA(Number(v.currentLpa) * 100000) : 'e.g. 18 for ₹18 LPA'}><Input {...bind('currentLpa')} type="number" min="0" step="0.1" inputMode="decimal" /></Field>
        <Field label="Expected annual CTC (₹ lakhs)" optional hint={v.expectedLpa ? formatLPA(Number(v.expectedLpa) * 100000) : 'e.g. 24 for ₹24 LPA'}><Input {...bind('expectedLpa')} type="number" min="0" step="0.1" inputMode="decimal" /></Field>
      </div>
    </Card>
    {err && <p class="field-error" role="alert">{err}</p>}
    <div class="tl-sticky-save"><Button type="submit" icon={Save} loading={busy}>Save profile</Button><span class="small muted">Saving tells your recruiter to re-check any open applications before a new version reaches a client.</span></div>
  </form>;
}

function CvCard({ cv }) {
  const [busy, setBusy] = useState(false);
  const upload = async (file) => { setBusy(true); await act('talent.uploadCv', file, { success: 'CV uploaded and scanned' }); setBusy(false); };
  return <Card title="CV" icon={FileText}>
    <div class="stack">
      {cv ? <div class="file-row tl-cv-row">
        <FileIcon name={cv.filename} />
        <div class="grow"><div class="strong">{cv.filename}</div><div class="small muted">Version {cv.version}{cv.uploadedAt ? ` · uploaded ${formatDate(cv.uploadedAt)}` : ''}</div></div>
        {cv.scanStatus === 'clean' ? <DocActions doc={{ id: cv.id, filename: cv.filename, title: 'CV' }} /> : <Pill tone="warning" size="sm">Scanning</Pill>}
      </div> : <p class="muted small">No CV on file yet.</p>}
      <FileDrop label={cv ? 'Upload a new version' : 'Upload your CV'} onFile={upload} disabled={busy} />
      <p class="small muted"><ShieldCheck size={13} aria-hidden="true" class="tl-inline-icon" /> Files are virus-scanned. Your CV reaches a client only if you consented to share it and confirmed interest in that company.</p>
    </div>
  </Card>;
}

export function TalentProfile() {
  const q = useApi('talent.profile');
  return <Query q={q}>{(d) => <>
    <PageHeader eyebrow="Talent portal" title="My profile" subtitle="Keep your profile current so TALHEX recruiters can match you to suitable roles." />
    <div class="split tl-split">
      <ProfileForm data={d} />
      <aside class="stack">
        <Card title="Completeness"><Progress value={d.completeness} label="Profile completeness" tone={d.completeness >= 80 ? 'success' : 'plum'} /></Card>
        <CvCard cv={d.cv} />
        <Banner tone="info" icon={Info} title="Who sees your profile?">TALHEX recruiters see it to match you to roles. Companies see only what you consent to, and only after you are shortlisted.</Banner>
      </aside>
    </div>
  </>}</Query>;
}
