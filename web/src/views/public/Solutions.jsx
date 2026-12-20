import { ArrowRight, Check, Minus } from 'lucide-preact';
import { SOLUTIONS } from '../../content/site.js';
import { Link } from '../../lib/router.jsx';
import { Button, EmptyState, Icon, Note } from '../../ui/index.jsx';
import { CheckList, ClassicTree, CtaBand, DeliveryCards, Faq, PageHero, PreviewDashboard, Section, ShortlistGate, SLA_FOOTNOTE, StepsRow, TextLink, useSiteConfig } from './shared.jsx';

/** Plans (core/features.js PLANS ids) that include each offering. */
const IN_PLANS = { recruitment: ['recruit', 'managed', 'complete'], 'managed-hr': ['managed', 'complete'], onboarding: ['managed', 'complete'], payroll: ['complete'], 'hr-technology': ['recruit', 'managed', 'complete'] };

const CONTENT = {
  recruitment: {
    headline: 'Structured, human-led recruitment',
    lead: 'TALHEX recruiters source, screen and assess candidates against your confirmed brief, then share a structured, consented shortlist. You interview and decide.',
    includes: ['Role brief review and confirmation with a named recruiter', 'Sourcing from our talent pool and targeted search', 'Screening calls, experience and notice-period checks', 'Job-relevant assessments, recorded with source and notes', 'Structured candidate dossiers: summary, CV, screening report, assessment and interview notes', 'Interview scheduling, feedback tracking and offer coordination'],
    steps: [
      ['Brief confirmed', 'You submit a requirement. TALHEX confirms the role, recruiter, working calendar and target shortlist date. The SLA clock starts on confirmation.'],
      ['Search and screening', 'Recruiters identify candidates, record their consent and screen against your must-haves.'],
      ['Assessment', 'Job-relevant assessments with recorded scores and notes. No automated rejection or selection.'],
      ['Shortlist', 'An authorised recruiter approves the shortlist. You receive dossiers containing only the fields each candidate agreed to share.'],
      ['Interview, offer, hire', 'You give feedback, interview and approve the offer. On confirmed hire, the employee record is created once.'],
    ],
    gate: true,
    notes: [SLA_FOOTNOTE, 'Recruitment fees are agreed per engagement during consultation.'],
    faq: [
      ['Do we see candidates before the shortlist?', <p>You see live aggregate counts (for example “6 in screening”) so you know the search is progressing. Names, CVs and contact details are shared only after the shortlist gate and the candidate’s consent.</p>],
      ['What if our requirements change?', <p>Material changes to a confirmed brief are re-confirmed by TALHEX and restart the shortlist target, so dates stay honest. Minor edits don’t affect the timer.</p>],
      ['Can candidates keep their current employer confidential?', <p>Yes. Candidates choose which fields to share. Identity details such as name, contact details and CV can be released only after the candidate confirms interest in your specific company.</p>],
    ],
  },
  'managed-hr': {
    headline: 'Everyday people operations, handled',
    lead: 'A TALHEX HR team runs routine people operations on one employee record — from documents and leave to policies and employee questions — with your team approving what matters.',
    includes: ['Employee records: role, team, manager, history and documents', 'Leave policy, balances, requests and approvals', 'Letters, policies and acknowledgements', 'HR helpdesk with an assigned TALHEX professional', 'Policies and compliance-calendar coordination, with specialist review where required', 'Offboarding tasks and exit letters'],
    steps: [
      ['Set up', 'We import your employee list and policies into a structured record and agree the service scope.'],
      ['Run', 'Employees request leave, documents and help in their own portal; managers approve.'],
      ['Report', 'Headcount, leave and HR workload reports — filtered by role.'],
    ],
    notes: ['Statutory and legal matters are coordinated with appropriate specialists; TALHEX does not provide legal advice.'],
    faq: [
      ['Can our managers approve leave?', <p>Yes. Managers see and approve requests for their own team only. Company admins see the whole company.</p>],
      ['Who sees an employee’s sensitive requests?', <p>Requests marked sensitive or confidential are visible only to TALHEX HR — not to company admins.</p>],
    ],
  },
  onboarding: {
    headline: 'From accepted offer to a confident first day',
    lead: 'On an authorised hire, TALHEX creates one employment record and a joining checklist. New joiners complete their tasks in the employee portal; you see progress at a glance.',
    includes: ['Joining checklist created automatically after hire confirmation', 'Document collection with restricted handling of identity and bank details', 'Appointment letters and policy acknowledgements', 'Access and asset tasks for your team', 'Progress tracking for HR and managers'],
    steps: [
      ['Hire confirmed', 'Your authorised approver confirms the hire. One employment record is created — retries never duplicate it.'],
      ['Checklist', 'Tasks are assigned to the new joiner, your team and TALHEX, with due dates around the start date.'],
      ['Day one', 'Letters issued, policies acknowledged and documents verified before the start date.'],
    ],
    notes: ['E-signature integration can be added if selected; it is not part of the prototype.'],
    faq: [
      ['Does the new joiner need a new account?', <p>No. If they joined through TALHEX recruitment, the same identity gets a new, company-specific employee workspace. Their talent history stays separate.</p>],
    ],
  },
  payroll: {
    headline: 'Payroll coordination with your provider',
    lead: 'TALHEX collects and checks authorised payroll inputs — attendance, leave, deductions and reimbursements — and coordinates approval and payslip distribution with your payroll provider.',
    includes: ['Monthly input collection and checks', 'Leave and attendance inputs from the same record', 'Approval workflow for your finance team', 'Payslip distribution to the employee portal', 'Payroll summary reports for authorised users'],
    steps: [
      ['Inputs', 'Attendance, leave and changes are collected from the employee record.'],
      ['Approve', 'Your finance approver reviews and approves the inputs.'],
      ['Distribute', 'Your payroll provider processes payroll; payslips are shared securely with employees.'],
    ],
    notes: ['Payroll is coordinated with your payroll provider. Statutory calculations and any provider integration will be validated before automation — integration is to be verified per provider.', 'Planned for Release 3.'],
    faq: [
      ['Does TALHEX calculate statutory deductions?', <p>Not in the initial service. We coordinate inputs, approvals and distribution with your payroll provider. Automating statutory calculations requires validation and a verified integration first.</p>],
    ],
  },
  'hr-technology': {
    headline: 'A workspace for every role — or organised files, or both',
    lead: 'Company, talent and employee portals on one underlying record, with permissions enforced on every request. Prefer documents? Receive the same approved data as organised Drive folders.',
    includes: ['Company workspace with pipeline, dossiers, employees, documents and reports', 'Separate talent and employee portals', 'Role-based access for admins, hiring managers and finance', 'Classic exports to template-based Drive folders', 'Audit log of access grants, downloads and workflow changes', 'Tali AI assistant for routine help, with a visible route to a human'],
    steps: [
      ['Choose a format', 'Digital, Classic or Hybrid — change it any time.'],
      ['Invite your team', 'Add admins, hiring managers and finance users with the right scope.'],
      ['Work in one place', 'Decisions, documents and history stay together.'],
    ],
    preview: true,
    notes: ['Optional Google/Microsoft sign-in and Drive integration are subject to integration and are simulated in this prototype.'],
    faq: [
      ['Can a hiring manager see every role?', <p>No. Hiring managers see only the positions they are assigned to, and their own team.</p>],
    ],
  },
};

export function SolutionsIndex() {
  return <>
    <PageHero eyebrow="Solutions" title="Services that grow with your team" actions={<><Button to="/contact?intent=demo">Book a demo</Button><Button variant="secondary" to="/pricing">View packages</Button></>}>
      <p>Start with structured recruitment, then add the people operations you need. Every service runs on the same organised record and is delivered the way you prefer.</p>
    </PageHero>
    <Section tone="white">
      <div class="pub-solution-list">
        {SOLUTIONS.map((s) => <Link key={s.slug} to={`/solutions/${s.slug}`} class="pub-card pub-solution-row">
          <span class="pub-icon-tile"><Icon name={s.icon} size={22} /></span>
          <div class="pub-solution-text"><h2 class="pub-h3">{s.title}</h2><p>{s.summary}</p></div>
          <span class="pub-card-link">Learn more<ArrowRight size={15} aria-hidden="true" /></span>
        </Link>)}
      </div>
    </Section>
    <Section eyebrow="How it fits together" title="Which package includes what" tone="ivory">
      <PlanMatrix />
    </Section>
    <CtaBand />
  </>;
}

function PlanMatrix() {
  const cfg = useSiteConfig();
  const plans = cfg.data?.plans || [];
  return <div class="pub-table-wrap">
    <table class="pub-table">
      <thead><tr><th scope="col">Service</th>{plans.map((p) => <th key={p.id} scope="col">{p.name}</th>)}</tr></thead>
      <tbody>{SOLUTIONS.map((s) => <tr key={s.slug}>
        <th scope="row"><Link to={`/solutions/${s.slug}`}>{s.title}</Link></th>
        {plans.map((p) => <td key={p.id}>{IN_PLANS[s.slug]?.includes(p.id) ? <span class="pub-yes"><Check size={16} aria-hidden="true" />Included</span> : <span class="pub-no"><Minus size={16} aria-hidden="true" />Not included</span>}</td>)}
      </tr>)}</tbody>
    </table>
    <p class="pub-small pub-mt">Package names and inclusions are proposals pending TALHEX approval.</p>
  </div>;
}

export function SolutionPage({ params }) {
  const s = SOLUTIONS.find((x) => x.slug === params.slug);
  const c = CONTENT[params.slug];
  const cfg = useSiteConfig();
  if (!s || !c) return <div class="container section-pad"><EmptyState title="Service not found" action={<Button variant="secondary" to="/solutions">All solutions</Button>}>We couldn’t find that service.</EmptyState></div>;
  const plans = (cfg.data?.plans || []).filter((p) => IN_PLANS[s.slug]?.includes(p.id));
  const others = SOLUTIONS.filter((x) => x.slug !== s.slug);
  return <>
    <PageHero eyebrow={<><Link to="/solutions">Solutions</Link> / {s.title}</>} title={c.headline}
      actions={<><Button to="/contact?intent=demo">Book a demo</Button><Button variant="secondary" to="/pricing">View packages</Button></>}>
      <p>{c.lead}</p>
    </PageHero>
    <Section tone="white">
      <div class="pub-split is-top">
        <div>
          <h2 class="pub-h3">What’s included</h2>
          <CheckList items={c.includes} />
          {plans.length > 0 && <p class="pub-small pub-mt">Available in: {plans.map((p) => p.name).join(', ')}.</p>}
        </div>
        <div class="pub-card pub-steps-card">
          <h2 class="pub-h3">How it works</h2>
          <ol class="pub-numbered">{c.steps.map(([t, d]) => <li key={t}><strong>{t}</strong><span>{d}</span></li>)}</ol>
        </div>
      </div>
      {c.notes?.length > 0 && <div class="pub-notes">{c.notes.map((n) => <p key={n} class="pub-footnote">{n}</p>)}</div>}
    </Section>
    {c.gate && <Section eyebrow="Privacy by design" title="The shortlist gate" intro="Company details and candidate identities are released only when an authorised recruiter approves the shortlist — and only what each side is entitled to see." tone="ivory">
      <ShortlistGate />
    </Section>}
    {s.slug === 'recruitment' && <Section eyebrow="The full journey" title="Recruitment is the start, not the end" tone="white"><StepsRow compact /></Section>}
    {c.preview && <Section eyebrow="Preview" title="Your company workspace" tone="ivory"><PreviewDashboard /></Section>}
    {(s.slug === 'hr-technology' || s.slug === 'recruitment') && cfg.data && <Section eyebrow="Delivery" title="Digital, Classic or Hybrid" tone={s.slug === 'recruitment' ? 'ivory' : 'white'}>
      <div class="pub-split is-top"><DeliveryCards delivery={cfg.data.delivery} /><ClassicTree /></div>
    </Section>}
    {c.faq?.length > 0 && <Section title="Questions" tone="white"><div class="pub-faq-wrap is-left"><Faq items={c.faq} /></div></Section>}
    <Section eyebrow="Other services" tone="ivory">
      <div class="pub-other">{others.map((o) => <Link key={o.slug} to={`/solutions/${o.slug}`} class="pub-card pub-other-card"><Icon name={o.icon} size={18} /><span>{o.title}</span><ArrowRight size={15} aria-hidden="true" /></Link>)}</div>
      {s.slug === 'payroll' && <Note>Payroll modules appear in the company and employee portals when previewing Release 3 or later.</Note>}
    </Section>
    <CtaBand secondary={{ to: '/how-it-works', label: 'How it works' }} />
  </>;
}

export { TextLink };
