import { useEffect, useState } from 'preact/hooks';
import { Building2, Check, FileText, FolderTree, Laptop, Layers, MessageSquare, Receipt, ShieldCheck, UserPlus, Users } from 'lucide-preact';
import { formatDate, formatDateTime } from '../../../../core/format.js';
import { DELIVERY } from '../../../../core/workflow.js';
import { navigate } from '../../lib/router.jsx';
import { act, ask, useApi } from '../../lib/store.js';
import { Banner, Button, Card, Field, Input, KV, Modal, MultiCheck, Note, PageHeader, Pill, Query, RadioCards, Select, Table, Tabs, Textarea, useForm } from '../../ui/index.jsx';
import { isAdmin } from './shared.jsx';

const ROLE_INFO = {
  company_admin: { label: 'Company admin', text: 'Everything: positions, candidate decisions, offers and hires, employees, documents, users and billing.' },
  hiring_manager: { label: 'Hiring manager', text: 'Only the positions they are assigned to: review shortlists, give feedback, request and assess interviews. No offers, billing or user management.' },
  finance: { label: 'Finance', text: 'Plan, quote and invoices, plus finance documents. No access to candidates or recruitment.' },
};
const MEMBER_STATUS = { active: { label: 'Active', tone: 'success' }, invited: { label: 'Invited', tone: 'info' }, disabled: { label: 'Disabled', tone: 'muted' } };
const DELIVERY_ICON = { digital: Laptop, classic: FolderTree, hybrid: Layers };

export function Settings({ me, query }) {
  const admin = isAdmin(me);
  const tabs = admin
    ? [{ id: 'profile', label: 'Company profile' }, { id: 'users', label: 'Users & roles' }, { id: 'delivery', label: 'Delivery format' }, { id: 'billing', label: 'Plan, quote & billing' }, { id: 'activity', label: 'Activity log' }]
    : [{ id: 'billing', label: 'Plan, quote & billing' }, { id: 'profile', label: 'Company profile' }];
  const tab = tabs.some((t) => t.id === query.tab) ? query.tab : tabs[0].id;
  return <div class="stack-lg">
    <PageHeader title="Settings" subtitle={admin ? 'Manage your company profile, who has access, how you receive candidate files, and your plan.' : 'Your plan, quote and invoices.'} />
    <Tabs value={tab} onChange={(t) => navigate(`/company/settings?tab=${t}`, { replace: true, keepScroll: true })} tabs={tabs} />
    {tab === 'profile' && <Profile admin={admin} />}
    {tab === 'users' && <UsersTab me={me} />}
    {tab === 'delivery' && <DeliveryTab />}
    {tab === 'billing' && <Billing me={me} />}
    {tab === 'activity' && <Activity />}
  </div>;
}

// ------------------------------------------------------------------ profile
const PROFILE_FIELDS = ['displayName', 'legalName', 'industry', 'size', 'city', 'website', 'about'];
function Profile({ admin }) {
  const q = useApi('company.profile');
  return <Query q={q}>{(c) => admin ? <ProfileForm c={c} /> : <Card title="Company profile">
    <KV items={[['Company', c.displayName], ['Legal name', c.legalName], ['Industry', c.industry], ['Size', c.size], ['City', c.city], ['Website', c.website]]} />
    <p class="small muted mt-16">Only company admins can edit the profile.</p>
  </Card>}</Query>;
}
function ProfileForm({ c }) {
  const f = useForm(Object.fromEntries(PROFILE_FIELDS.map((k) => [k, c[k] || ''])));
  const [busy, setBusy] = useState(false);
  const dirty = PROFILE_FIELDS.some((k) => (f.values[k] || '') !== (c[k] || ''));
  const save = async (e) => {
    e.preventDefault();
    if (!f.values.displayName.trim()) return;
    setBusy(true);
    await act('company.updateProfile', Object.fromEntries(PROFILE_FIELDS.map((k) => [k, f.values[k].trim()])), { success: 'Company profile saved.' });
    setBusy(false);
  };
  return <div class="split wide-side">
    <Card title="Company profile">
      <form class="stack" onSubmit={save}>
        <div class="form-grid">
          <Field label="Display name" required><Input {...f.bind('displayName')} /></Field>
          <Field label="Legal name"><Input {...f.bind('legalName')} /></Field>
          <Field label="Industry"><Input {...f.bind('industry')} /></Field>
          <Field label="Company size"><Select {...f.bind('size')} options={['1–50', '51–200', '201–500', '501–1000', '1000+']} placeholder="Select" /></Field>
          <Field label="City"><Input {...f.bind('city')} /></Field>
          <Field label="Website"><Input {...f.bind('website')} /></Field>
          <Field label="About" class="span-2" hint="Used by your recruiter when pitching your role. Never shown to candidates before shortlist."><Textarea rows={3} {...f.bind('about')} /></Field>
        </div>
        <div class="row"><Button type="submit" loading={busy} disabled={!dirty}>Save changes</Button>{dirty && <Button variant="ghost" onClick={() => f.reset()}>Discard</Button>}</div>
      </form>
    </Card>
    <div class="stack">
      <Card title="How your company appears" icon={ShieldCheck}>
        <p class="small">Candidates see an anonymised description (industry, city, role) until they are shortlisted <em>and</em> confirm interest. Your company name is never published on the public jobs page.</p>
      </Card>
      <Note>Changes are recorded in the activity log.</Note>
    </div>
  </div>;
}

// ------------------------------------------------------------------ users & roles
function UsersTab({ me }) {
  const q = useApi('company.members');
  const reqs = useApi('requirements.list');
  const [edit, setEdit] = useState(null); // member | {} for invite
  const reqOptions = (reqs.data || []).filter((r) => !['closed', 'cancelled', 'filled'].includes(r.status)).map((r) => ({ value: r.id, label: r.title }));
  return <div class="split wide-side">
    <Card title="Users" pad={false} actions={<Button size="sm" icon={UserPlus} onClick={() => setEdit({})}>Invite user</Button>}>
      <Query q={q}>{(rows) => <Table rows={rows} rowKey="membershipId" columns={[
        { key: 'name', label: 'User', sort: true, render: (m) => <><div class="cell-title">{m.name}{m.userId === me.user.id && <span class="muted small"> (you)</span>}</div><div class="cell-sub">{m.email} · {m.title}</div></> },
        { key: 'role', label: 'Role', sort: true, render: (m) => m.roleLabel },
        { key: 'requirements', label: 'Assigned positions', render: (m) => m.role === 'hiring_manager' ? (m.requirements.length ? <div class="co-tag-list">{m.requirements.map((r) => <span key={r.id} class="tag">{r.title}</span>)}</div> : <span class="small muted">None yet</span>) : <span class="small muted">{m.role === 'company_admin' ? 'All positions' : 'No recruitment access'}</span> },
        { key: 'status', label: 'Status', render: (m) => <Pill tone={MEMBER_STATUS[m.status]?.tone} size="sm">{MEMBER_STATUS[m.status]?.label || m.status}</Pill> },
        { key: 'actions', label: '', align: 'right', render: (m) => <Button size="sm" variant="ghost" onClick={() => setEdit(m)}>Edit</Button> },
      ]} />}</Query>
    </Card>
    <div class="stack">
      <Card title="Roles" icon={Users}>
        <ul class="co-roles">{Object.entries(ROLE_INFO).map(([k, r]) => <li key={k}><strong class="small">{r.label}</strong><span class="small muted">{r.text}</span></li>)}</ul>
      </Card>
      <Note kind="privacy">Hiring managers only ever see candidates for the positions assigned to them. Access changes take effect immediately and are logged.</Note>
    </div>
    <MemberModal member={edit} reqOptions={reqOptions} me={me} onClose={() => setEdit(null)} />
  </div>;
}

function MemberModal({ member, reqOptions, me, onClose }) {
  const invite = member && !member.membershipId;
  const f = useForm({ name: '', email: '', title: '', role: 'hiring_manager', requirementIds: [], status: 'active' });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  useEffect(() => {
    if (!member) return;
    setErrors({});
    f.reset(invite ? { name: '', email: '', title: '', role: 'hiring_manager', requirementIds: [], status: 'active' }
      : { name: member.name, email: member.email, title: member.title, role: member.role, requirementIds: member.requirements.map((r) => r.id), status: member.status === 'disabled' ? 'disabled' : 'active' });
  }, [member]);
  if (!member) return null;
  const self = member.userId === me.user.id;
  const v = f.values;
  const save = async () => {
    const errs = {};
    if (invite && !v.name.trim()) errs.name = 'Enter a name.';
    if (invite && !/^\S+@\S+\.\S+$/.test(v.email.trim())) errs.email = 'Enter a valid work email.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const ok = invite
      ? await act('company.inviteMember', { name: v.name.trim(), email: v.email.trim(), title: v.title.trim(), role: v.role, requirementIds: v.role === 'hiring_manager' ? v.requirementIds : [] }, { success: (r) => r.message })
      : await act('company.updateMember', { membershipId: member.membershipId, role: v.role, requirementIds: v.role === 'hiring_manager' ? v.requirementIds : [], status: v.status }, { success: 'Access updated.' });
    setBusy(false);
    if (ok) onClose();
  };
  return <Modal open onClose={onClose} title={invite ? 'Invite a user' : `Edit access — ${member.name}`} description={invite ? 'They receive an email invitation to set a password.' : member.email}
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} icon={invite ? UserPlus : Check} onClick={save}>{invite ? 'Send invitation' : 'Save access'}</Button></>}>
    <div class="stack">
      {invite && <div class="form-grid">
        <Field label="Full name" required error={errors.name}><Input {...f.bind('name')} /></Field>
        <Field label="Work email" required error={errors.email}><Input type="email" {...f.bind('email')} /></Field>
        <Field label="Job title" optional class="span-2"><Input {...f.bind('title')} placeholder="e.g. Head of Product" /></Field>
      </div>}
      <Field label="Role">
        <RadioCards name="role" columns={3} value={v.role} onChange={(r) => f.set('role', r)} options={Object.entries(ROLE_INFO).map(([value, r]) => ({ value, label: r.label, description: r.text }))} />
      </Field>
      {self && v.role !== 'company_admin' && <Banner tone="warning">You cannot remove your own admin access. Ask another admin to change your role.</Banner>}
      {v.role === 'hiring_manager' && <Field label="Positions they can see" hint="They will only see shortlisted candidates for these positions.">
        {reqOptions.length ? <MultiCheck options={reqOptions} value={v.requirementIds} onChange={(ids) => f.set('requirementIds', ids)} /> : <p class="small muted">No open positions yet.</p>}
      </Field>}
      {!invite && !self && <Field label="Access">
        <Select value={v.status} onChange={(e) => f.set('status', e.currentTarget.value)} options={[['active', 'Active'], ['disabled', 'Disabled — sign-in blocked, history kept']]} />
      </Field>}
    </div>
  </Modal>;
}

// ------------------------------------------------------------------ delivery
function DeliveryTab() {
  const q = useApi('company.profile');
  return <Query q={q}>{(c) => <DeliveryForm current={c.deliveryPreference} />}</Query>;
}
function DeliveryForm({ current }) {
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState(false);
  useEffect(() => setValue(current), [current]);
  const save = async () => {
    setBusy(true);
    await act('company.setDelivery', { deliveryPreference: value }, { success: `Delivery format set to ${DELIVERY[value].label}.` });
    setBusy(false);
  };
  return <div class="split wide-side">
    <Card title="How would you like to receive candidates and HR files?">
      <div class="stack">
        <RadioCards name="delivery" columns={3} value={value} onChange={setValue}
          options={Object.entries(DELIVERY).map(([k, d]) => ({ value: k, label: d.label, description: d.text, icon: DELIVERY_ICON[k], badge: k === current ? <Pill tone="success" size="sm" icon={false}>Current</Pill> : null }))} />
        <div class="row"><Button loading={busy} disabled={value === current} onClick={save}>Save preference</Button>{value !== current && <span class="small muted">Takes effect for the next delivery.</span>}</div>
      </div>
    </Card>
    <div class="stack">
      <Card title="Classic folder structure" icon={FolderTree}>
        <pre class="co-folder-sample">{`Your Company/
  01 Recruitment/<Role>/
     Shortlisted Candidates/<Name>/
       CV.pdf · Screening Report.docx
       Assessment.pdf · Interview Notes.docx
       Candidate Summary.pdf
  02 Employees/<Name>/
  03 Policies/
  04 Payroll/
  05 HR Reports/`}</pre>
        <Button size="sm" variant="link" to="/company/documents?tab=exports">See your deliveries</Button>
      </Card>
      <Note>All formats are generated from the same approved records, so a change in TALHEX is reflected everywhere. Drive folders use restricted sharing — public links are disabled.</Note>
    </div>
  </div>;
}

// ------------------------------------------------------------------ billing
function Billing({ me }) {
  const q = useApi('company.billing');
  const askTalhex = async () => {
    const v = await ask({ title: 'Message TALHEX about your plan', message: 'Your TALHEX account manager will reply in the HR helpdesk.', confirmLabel: 'Send',
      fields: [{ name: 'topic', label: 'Topic', type: 'select', options: [['quote', 'Question about my quote'], ['change', 'Change my plan'], ['invoice', 'Invoice question']], value: 'quote' }, { name: 'message', label: 'Message', type: 'textarea', required: true, minLength: 10 }] });
    if (!v) return;
    const subject = { quote: 'Question about our quote', change: 'Plan change request', invoice: 'Invoice question' }[v.topic];
    await act('tickets.create', { subject, category: 'general', message: v.message }, { success: (t) => `${t.ref} sent to TALHEX.` });
  };
  return <Query q={q}>{(b) => {
    const pending = b.serviceStatus === 'quote_pending';
    return <div class="stack-lg">
      {pending && <Banner tone="warning" title="Your quote is being prepared">TALHEX will send quote {b.billing.quoteRef} within one business day of signup{b.billing.quoteRequestedAt ? ` (requested ${formatDate(b.billing.quoteRequestedAt)})` : ''}. You can already submit requirements — the recruiter assignment and shortlist SLA start once the quote is accepted and the brief is confirmed.</Banner>}
      <div class="split wide-side">
        <div class="stack">
          <Card title={`${b.planName} plan`} subtitle={b.planDetail.tagline} icon={Building2} actions={<Pill tone={pending ? 'warning' : b.serviceStatus === 'active' ? 'success' : 'neutral'}>{b.serviceStatusLabel}</Pill>}>
            <div class="grid cols-2">
              <div><div class="co-label">Included</div><ul class="co-included">{b.planDetail.inclusions.map((i) => <li key={i}><Check size={14} aria-hidden="true" />{i}</li>)}</ul></div>
              <div><div class="co-label">Scope & limits</div><ul class="bullets small">{b.planDetail.limits.map((i) => <li key={i}>{i}</li>)}</ul>
                <p class="xsmall muted mt-16">*The shortlist target is 3–5 business days after TALHEX confirms the brief. It is a service target, not a guarantee of hire.</p></div>
            </div>
          </Card>
          <Card title="Invoices" icon={Receipt} pad={false}>
            <Table rows={b.invoices} empty="No invoices yet." columns={[
              { key: 'ref', label: 'Invoice', render: (i) => <><div class="cell-title">{i.ref}</div><div class="cell-sub">{i.description}</div></> },
              { key: 'issuedAt', label: 'Issued', sort: true, render: (i) => formatDate(i.issuedAt) },
              { key: 'status', label: 'Status', render: (i) => <Pill tone={i.status === 'Paid' ? 'success' : i.status === 'Due' ? 'warning' : 'neutral'} size="sm">{i.status}</Pill> },
            ]} />
          </Card>
        </div>
        <div class="stack">
          <Card title="Commercials" icon={FileText}>
            <KV cols={1} items={[
              ['Billing basis', b.billing.mode === 'quote' ? 'Custom quote' : b.billing.mode || '—'],
              ['Quote reference', b.billing.quoteRef || '—'],
              b.billing.quoteAcceptedAt ? ['Quote accepted', formatDate(b.billing.quoteAcceptedAt)] : ['Quote status', pending ? 'Awaiting TALHEX' : '—'],
            ]} />
            <Button class="mt-16" variant="secondary" icon={MessageSquare} onClick={askTalhex}>Ask about plan or quote</Button>
          </Card>
          <Note kind="prototype">Prices and invoice amounts are intentionally not shown — pricing is pending TALHEX approval. Packages and limits are placeholders.</Note>
        </div>
      </div>
    </div>;
  }}</Query>;
}

// ------------------------------------------------------------------ activity log (admin)
const ACTOR = (role) => (!role || role === 'system' ? 'System' : role.startsWith('talhex') || role === 'super_admin' ? 'TALHEX' : role === 'candidate' ? 'Candidate' : role === 'employee' ? 'Employee' : 'Your team');
function Activity() {
  const [limit, setLimit] = useState(25);
  const q = useApi('audit.list', { limit });
  return <Card title="Activity log" subtitle="Recent changes in your workspace — who did what, and when." pad={false}
    footer={<span class="co-card-foot"><ShieldCheck size={14} aria-hidden="true" />The log is tamper-evident: each entry is chained to the previous one with a checksum. Candidate identities are never shown here.</span>}>
    <Query q={q}>{(rows) => <>
      <Table rows={rows} rowKey="seq" dense empty="No activity yet." columns={[
        { key: 'at', label: 'When', render: (a) => <span class="small nowrap">{formatDateTime(a.at)}</span> },
        { key: 'actorName', label: 'Who', render: (a) => <><div class="small">{a.actorName}</div><div class="cell-sub">{ACTOR(a.actorRole)}</div></> },
        { key: 'label', label: 'What', render: (a) => <span class="small">{a.label}</span> },
      ]} />
      {rows.length >= limit && limit < 200 && <div class="card-body"><Button variant="secondary" size="sm" onClick={() => setLimit(limit + 25)}>Show older activity</Button></div>}
    </>}</Query>
  </Card>;
}
