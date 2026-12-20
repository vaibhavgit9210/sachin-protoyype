import { useState } from 'preact/hooks';
import { Check, Lock, Minus } from 'lucide-preact';
import { Avatar, Button, cx, Icon, Pill, Progress } from '../../ui/index.jsx';
import { CheckList, ClassicTree, CtaBand, DemoWalkthrough, PageHero, PreviewDashboard, Section, ShortlistGate } from './shared.jsx';

const PORTALS = [
  { id: 'company', label: 'Company workspace', icon: 'Building2', who: 'Company admins, hiring managers and finance', points: ['Overview with live counts, pipeline, actions and upcoming interviews', 'Requirements with SLA status and a named recruiter', 'Consented candidate dossiers, comparison and feedback', 'Employees, onboarding, leave, documents and reports', 'Plan, users, roles and delivery preference in settings'] },
  { id: 'talent', label: 'Talent portal', icon: 'UserRound', who: 'Candidates', points: ['One profile across opportunities', 'Application status in plain language', 'Company details unlocked only after the shortlist', 'Field-level consent, blocked companies and data requests', 'Proceed, decline, schedule interviews and respond to offers'] },
  { id: 'employee', label: 'Employee portal', icon: 'Users', who: 'Employees, after an authorised hire', points: ['Onboarding checklist and documents', 'Leave balances and requests', 'Payslips and benefits (Release 3)', 'HR requests with an assigned professional', 'Company announcements and policies'] },
  { id: 'hr', label: 'TALHEX HR workspace', icon: 'ShieldCheck', who: 'TALHEX recruiters, HR managers and super admins', points: ['Work queue with SLA deadlines and approvals', 'Talent pool with duplicate detection', 'Shortlist checklist and dossier approval', 'Document hub, exports and delivery retries', 'Audit log and time-boxed, audited exceptional access'] },
];

function TalentPreview() {
  return <div class="pub-mini">
    <div class="pub-mini-title">My applications</div>
    <div class="pub-mini-row"><div><strong>Marketing Executive</strong><span>Mumbai · Hybrid · Consumer brand</span></div><Pill size="sm">Screening</Pill></div>
    <div class="pub-mini-row is-locked"><span class="locked"><Lock size={13} aria-hidden="true" />Company locked until shortlist</span></div>
    <div class="pub-mini-row"><div><strong>Senior Product Manager</strong><span>Bengaluru · Hybrid · Sample company</span></div><Pill size="sm" tone="gold">Shortlisted</Pill></div>
    <div class="pub-mini-actions"><Button size="sm">Proceed</Button><Button size="sm" variant="secondary">Decline</Button></div>
  </div>;
}
function EmployeePreview() {
  return <div class="pub-mini">
    <div class="pub-mini-title">Welcome, Sample Employee</div>
    <Progress value={7} max={11} label="Onboarding checklist" tone="success" />
    <div class="pub-mini-grid">
      <div><span>Casual leave</span><strong>9 days</strong></div>
      <div><span>Pending requests</span><strong>1</strong></div>
    </div>
    <div class="pub-mini-actions"><Button size="sm">Apply leave</Button><Button size="sm" variant="secondary">Request document</Button></div>
  </div>;
}
function HrPreview() {
  return <div class="pub-mini">
    <div class="pub-mini-title">Work queue</div>
    {[['New requirement to confirm', 'Sample company · Data Analyst', 'info', 'Confirm brief'], ['Shortlist due tomorrow', 'People Operations Lead', 'warning', 'At risk'], ['Ready to shortlist', '10 of 10 checks passed', 'success', 'Approve']].map(([t, s, tone, a]) => <div key={t} class="pub-mini-row">
      <div><strong>{t}</strong><span>{s}</span></div><Pill size="sm" tone={tone}>{a}</Pill>
    </div>)}
  </div>;
}

const ROLE_ROWS = [
  ['Candidate', 'Own profile and own applications; company and role detail only after the shortlist gate'],
  ['Company admin', 'Own company’s requirements, authorised dossiers, employees, documents and settings'],
  ['Hiring manager', 'Only assigned positions and their own team'],
  ['Finance', 'Billing and approved payroll data for their own company — no recruitment access'],
  ['Employee', 'Own employment record, documents, leave and requests'],
  ['TALHEX recruiter / HR', 'Assigned clients and talent cases'],
  ['Super admin', 'Configuration and audit; client data only through time-boxed, logged exceptional access'],
];

const DELIVERY_COMPARE = [
  ['Live pipeline and SLA status', true, false, true],
  ['Consented candidate dossiers', true, true, true],
  ['Feedback, interviews and offer approval online', true, false, true],
  ['Organised Drive folders (PDF / Word / Excel / Google)', false, true, true],
  ['Delivery log with source versions and checksums', true, true, true],
  ['Access revoked automatically when an application closes', true, 'Shared links restricted; exports regenerated from approved data', true],
];

export function Platform() {
  const [tab, setTab] = useState('company');
  const p = PORTALS.find((x) => x.id === tab);
  return <>
    <PageHero eyebrow="Our platform" title="One record. The right view for every person." actions={<><Button to="/contact?intent=demo">Book a demo</Button><Button variant="secondary" to="/how-it-works">How it works</Button></>}>
      <p>Company, talent, employee and TALHEX HR views are separate portals on the same underlying data. Permissions are checked on every request — including downloads, exports and the AI assistant.</p>
    </PageHero>

    <Section eyebrow="Portals" title="Four views, one source of truth" tone="white">
      <div class="pub-portal-tabs" role="tablist" aria-label="Portals">
        {PORTALS.map((x) => <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} class={cx('pub-portal-tab', tab === x.id && 'is-active')} onClick={() => setTab(x.id)}>
          <Icon name={x.icon} size={17} />{x.label}
        </button>)}
      </div>
      <div class="pub-split is-top is-preview pub-portal-panel" role="tabpanel" aria-label={p.label}>
        <div>
          <h2 class="pub-h3">{p.label}</h2>
          <p class="pub-small pub-mb">For {p.who.toLowerCase()}.</p>
          <CheckList items={p.points} />
        </div>
        <div>
          {tab === 'company' && <PreviewDashboard compact />}
          {tab === 'talent' && <TalentPreview />}
          {tab === 'employee' && <EmployeePreview />}
          {tab === 'hr' && <HrPreview />}
          {tab !== 'company' && <p class="pub-preview-note">Illustrative preview · sample data</p>}
        </div>
      </div>
      <DemoWalkthrough />
    </Section>

    <Section eyebrow="Permissions" title="Access is granted per application — and revoked when it closes" tone="ivory">
      <ShortlistGate />
      <div class="pub-table-wrap pub-mt-lg">
        <table class="pub-table">
          <caption class="sr-only">What each role can see</caption>
          <thead><tr><th scope="col">Role</th><th scope="col">What they can see</th></tr></thead>
          <tbody>{ROLE_ROWS.map(([r, s]) => <tr key={r}><th scope="row"><span class="pub-role"><Avatar name={r} size={26} tone={r.startsWith('TALHEX') || r === 'Super admin' ? 'slate' : 'plum'} />{r}</span></th><td>{s}</td></tr>)}</tbody>
        </table>
      </div>
    </Section>

    <Section eyebrow="Delivery" title="Digital vs Classic vs Hybrid" intro="All three formats are generated from the same approved master records." tone="white">
      <div class="pub-split is-top">
        <div class="pub-table-wrap">
          <table class="pub-table pub-compare">
            <thead><tr><th scope="col">Capability</th><th scope="col">Digital</th><th scope="col">Classic</th><th scope="col">Hybrid</th></tr></thead>
            <tbody>{DELIVERY_COMPARE.map(([label, ...v]) => <tr key={label}><th scope="row">{label}</th>{v.map((x, i) => <td key={i}>{x === true ? <span class="pub-yes"><Check size={16} aria-hidden="true" />Yes</span> : x === false ? <span class="pub-no"><Minus size={16} aria-hidden="true" />No</span> : <span class="pub-small">{x}</span>}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <ClassicTree />
      </div>
    </Section>
    <CtaBand />
  </>;
}
