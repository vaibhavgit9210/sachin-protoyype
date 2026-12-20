// Release 3 placeholders. Visible only when "release preview" is on (otherwise the shell shows
// ModuleUnavailable). They describe what the module will do without pretending to process anything.
import { HeartHandshake, TrendingUp, Wallet } from 'lucide-preact';
import { Banner, Card, Note, PageHeader, ReleaseBadge } from '../../ui/index.jsx';

const PLANNED = {
  payroll: {
    icon: Wallet, title: 'Payroll',
    intro: 'Payroll coordination with TALHEX HR: collect authorised inputs, approve them and receive payslips and reports — without sharing spreadsheets over email.',
    capabilities: [
      ['Monthly inputs', 'New joiners, exits, attendance and leave-without-pay, deductions and reimbursements collected per payroll cycle.'],
      ['Approval', 'Company admin or finance approves the cycle before TALHEX HR coordinates processing.'],
      ['Payslips & reports', 'Payslips published to each employee’s portal; payroll summary in “04 Payroll” for Classic delivery.'],
      ['Compliance calendar', 'Reminders for statutory filings coordinated with your payroll provider.'],
    ],
    guardrails: ['Starts as coordination and export — statutory calculations and the payroll-provider integration are validated before any automation.', 'Bank and salary data are restricted to authorised finance users and TALHEX payroll staff.'],
    notice: 'No payroll is processed in this prototype.',
  },
  performance: {
    icon: TrendingUp, title: 'Performance & growth',
    intro: 'Lightweight goals and review cycles your managers will actually use, supported by TALHEX HR.',
    capabilities: [
      ['Goals', 'Quarterly goals agreed between employee and manager, with check-ins.'],
      ['Review cycles', 'Self, manager and optional peer feedback with configurable templates.'],
      ['Training & certifications', 'Track development plans, certifications and renewal dates.'],
      ['Reports', 'Completion and calibration views for admins; individual records stay private to the employee and their manager.'],
    ],
    guardrails: ['Ratings are never generated automatically — people make the judgements.', 'Review content is visible only to the employee, their manager, company admins and TALHEX HR.'],
    notice: 'No performance data is collected in this prototype.',
  },
  benefits: {
    icon: HeartHandshake, title: 'Benefits & expenses',
    intro: 'One place for benefits information and expense claims, with clear approval and reimbursement status.',
    capabilities: [
      ['Expense claims', 'Employees submit claims with receipts; managers approve; finance sees reimbursement status.'],
      ['Benefits information', 'Eligibility and plan summaries (insurance, allowances) published per employee group.'],
      ['Approvals', 'Configurable approval chains with limits agreed with your finance team.'],
      ['Payroll hand-off', 'Approved reimbursements flow into the payroll inputs for the cycle.'],
    ],
    guardrails: ['Receipts are scanned for malware and stored with the employee’s record.', 'Finance sees claim amounts; candidates never see any benefits or payroll data.'],
    notice: 'No claims or reimbursements are processed in this prototype.',
  },
};

export function Planned({ module }) {
  const p = PLANNED[module];
  return <div class="stack-lg">
    <PageHeader eyebrow={<span class="row-sm">Planned module <ReleaseBadge release={3} /></span>} title={p.title} subtitle={p.intro} />
    <Banner tone="info" icon={p.icon} title="Release 3 preview">{p.notice} This page shows the planned scope so you can give feedback before it is built.</Banner>
    <div class="grid cols-2">
      {p.capabilities.map(([t, d]) => <Card key={t} title={t}><p class="small">{d}</p></Card>)}
    </div>
    <Card title="Guardrails">
      <ul class="bullets small">{p.guardrails.map((g) => <li key={g}>{g}</li>)}</ul>
    </Card>
    <Note kind="prototype">Release 3 — Full HR operations: payroll coordination and verified integrations, benefits, performance, expenses, training, analytics and offboarding. Scope and timing to be confirmed with TALHEX.</Note>
  </div>;
}
