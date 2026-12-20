// Talent portal — privacy & consent: per-application consent, talent-pool consent, company blocklist,
// and data rights (download / deletion request) under India's Digital Personal Data Protection Act, 2023.
import { useState } from 'preact/hooks';
import { Ban, Download, FileText, Plus, ShieldCheck, Trash2, X } from 'lucide-preact';
import { formatDate } from '../../../../core/format.js';
import { CONSENT_FIELDS } from '../../../../core/workflow.js';
import { Link } from '../../lib/router.jsx';
import { act, api, ask, toast, useApi } from '../../lib/store.js';
import { Button, Card, ChevronLink, Input, Locked, Note, PageHeader, Pill, Query, Table, Toggle } from '../../ui/index.jsx';
import { saveFile } from './shared.jsx';

const DSR_STATUS = { received: { label: 'Received', tone: 'info' }, in_progress: { label: 'In progress', tone: 'slate' }, completed: { label: 'Completed', tone: 'success' }, rejected: { label: 'Declined', tone: 'danger' } };

function Blocklist({ names }) {
  const [value, setValue] = useState('');
  const save = (list, msg) => act('talent.setBlockedCompanies', { names: list }, { success: msg });
  const add = async (e) => {
    e.preventDefault();
    const n = value.trim();
    if (n.length < 2) return;
    if (names.some((x) => x.toLowerCase() === n.toLowerCase())) { setValue(''); return; }
    const r = await save([...names, n], `${n} added to your blocklist`);
    if (r) setValue('');
  };
  return <Card title="Companies you don’t want to be put forward to" icon={Ban} subtitle="For example your current employer. TALHEX will never shortlist you for these companies.">
    <div class="stack">
      {names.length ? <ul class="tl-block-list">{names.map((n) => <li key={n}><span>{n}</span>
        <button type="button" class="icon-btn" aria-label={`Remove ${n}`} onClick={() => save(names.filter((x) => x !== n), `${n} removed`)}><X size={15} aria-hidden="true" /></button></li>)}</ul>
        : <p class="small muted">No companies blocked.</p>}
      <form class="row" onSubmit={add}>
        <label class="sr-only" for="tl-block-input">Company name</label>
        <Input id="tl-block-input" class="grow tl-block-input" value={value} placeholder="Company name" maxLength={80} onInput={(e) => setValue(e.currentTarget.value)} />
        <Button type="submit" variant="secondary" icon={Plus} disabled={value.trim().length < 2}>Block</Button>
      </form>
      <p class="small muted">Matching uses the company’s name, so add the names you know it by. The list is private to you and TALHEX.</p>
    </div>
  </Card>;
}

function DataRights({ d }) {
  const [busy, setBusy] = useState(null);
  const open = d.dataRequests.find((r) => r.type === 'deletion' && r.status !== 'completed');
  const download = async () => {
    setBusy('x');
    try { saveFile(await api.call('talent.exportData', {})); toast('Your data was downloaded', 'success'); } catch (e) { toast(e.message, 'error'); }
    setBusy(null);
  };
  const del = async () => {
    const v = await ask({ title: 'Request deletion of your data?', size: 'md',
      message: <div class="stack-sm"><p>TALHEX HR will delete your talent profile, CV and application history within 30 days, and confirm what was deleted.</p>
        <p>Some records must be kept for a legally required period — for example consent and audit records, and an employment record if you were hired through TALHEX. HR will tell you what is retained and why.</p>
        <p>If you have open applications, consider withdrawing them first.</p></div>,
      fields: [{ name: 'reason', label: 'Anything you’d like us to know? (optional)', type: 'textarea' }], confirmLabel: 'Request deletion', tone: 'danger' });
    if (!v) return;
    setBusy('d');
    await act('talent.requestDeletion', { reason: v.reason }, { success: 'Deletion request received — HR will confirm within 30 days' });
    setBusy(null);
  };
  return <Card title="Your data rights" icon={ShieldCheck} subtitle="Under India’s Digital Personal Data Protection Act, 2023 you can access, correct and erase your personal data.">
    <div class="stack">
      <div class="tl-right"><Download size={18} aria-hidden="true" /><div class="grow"><strong>Download a copy of your data</strong><p class="small muted">Profile, applications (as you see them) and your messages, as a JSON file.</p></div>
        <Button variant="secondary" size="sm" loading={busy === 'x'} onClick={download}>Download</Button></div>
      <div class="tl-right"><FileText size={18} aria-hidden="true" /><div class="grow"><strong>Correct your data</strong><p class="small muted">Update your details any time in your profile.</p></div>
        <ChevronLink to="/talent-portal/profile">My profile</ChevronLink></div>
      <div class="tl-right"><Trash2 size={18} aria-hidden="true" /><div class="grow"><strong>Delete your data</strong><p class="small muted">{open ? `Request received ${formatDate(open.createdAt)} · due by ${formatDate(open.dueBy)}.` : 'Ask TALHEX to erase your talent profile.'}</p></div>
        <Button variant="danger" size="sm" loading={busy === 'd'} disabled={!!open} onClick={del}>{open ? 'Requested' : 'Request deletion'}</Button></div>
      {d.dataRequests.length > 0 && <ul class="list-plain tl-dsr">{d.dataRequests.map((r) => { const s = DSR_STATUS[r.status] || { label: r.status, tone: 'neutral' }; return <li key={r.id}>
        <span>{r.type === 'deletion' ? 'Deletion request' : r.type} · {formatDate(r.createdAt)}</span><Pill tone={s.tone} size="sm">{s.label}</Pill></li>; })}</ul>}
    </div>
  </Card>;
}

export function TalentPrivacy() {
  const q = useApi('talent.privacy');
  return <Query q={q}>{(d) => {
    const total = CONSENT_FIELDS.length;
    const cols = [
      { key: 'title', label: 'Application', render: (a) => <div><div class="cell-title"><Link to={`/talent-portal/applications/${a.id}`} class="row-link">{a.title}</Link></div>
        <div class="cell-sub">{a.ref} · {a.companyName ? a.companyName : <Locked>{a.terminal ? 'Company not disclosed' : 'Company revealed after shortlist'}</Locked>}</div></div> },
      { key: 'stage', label: 'Status', render: (a) => <div><div class={a.terminal ? 'muted' : ''}>{a.stageLabel}</div>
        <div class="cell-sub">{a.terminal ? (a.retentionUntil ? `Data kept until ${formatDate(a.retentionUntil)}` : 'Kept per retention policy') : 'Data kept while open'}</div></div> },
      { key: 'consent', label: 'You share', render: (a) => (a.consent
        ? <div title={CONSENT_FIELDS.filter((f) => a.consent[f.key]).map((f) => f.label).join(', ')}><div>{CONSENT_FIELDS.filter((f) => a.consent[f.key]).length} of {total} fields</div>{a.consentMethod && a.consentMethod !== 'portal' ? <div class="cell-sub">Recorded by recruiter ({a.consentMethod})</div> : null}</div>
        : <Pill tone="warning" size="sm">Not given</Pill>) },
      { key: 'go', label: <span class="sr-only">Manage</span>, align: 'right', render: (a) => !a.terminal && <ChevronLink to={`/talent-portal/applications/${a.id}`}>Manage</ChevronLink> },
    ];
    return <>
      <PageHeader eyebrow="Talent portal" title="Privacy & consent" subtitle="You decide what companies may see, and when. Here’s everything in one place." />
      <div class="stack-lg">
        <Card title="Consent by application" subtitle="Companies only ever see the fields you consent to — and your name, contact details, CV and current employer only after you confirm interest in that company." pad={false}>
          <div class="tl-stack-table"><Table columns={cols} rows={d.applications} empty="You have no applications yet." caption="Consent by application" /></div>
        </Card>
        <div class="grid cols-2 gap-lg tl-privacy-grid">
          <Card title="Talent pool" icon={ShieldCheck}>
            <div class="stack">
              <Toggle label="Keep me in the TALHEX talent pool" hint="Recruiters may contact you about future roles. Turning this off doesn’t affect open applications."
                checked={d.talentPoolConsent} onChange={(e) => act('talent.updateProfile', { talentPoolConsent: e.currentTarget.checked }, { success: e.currentTarget.checked ? 'You’re in the talent pool' : 'You’ve left the talent pool' })} />
              <p class="small muted">Privacy notice {d.privacyNotice ? <>version <strong>{d.privacyNotice.version}</strong>, accepted {formatDate(d.privacyNotice.acceptedAt)}</> : 'not yet accepted'}. <Link to="/privacy">Read the privacy notice</Link></p>
              <p class="small muted">Closed applications are kept for {d.retentionMonths} months, then deleted or anonymised.</p>
            </div>
          </Card>
          <Blocklist names={d.blockedCompanies} />
        </div>
        <DataRights d={d} />
        <Note>Consent is captured per application and per field, so the same rules drive the client’s screen, downloads, Classic Drive exports and Tali answers.</Note>
      </div>
    </>;
  }}</Query>;
}
