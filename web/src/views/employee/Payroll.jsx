// Employee portal — payslips and benefits (Release 3 previews).
import { HeartHandshake, Info, Wallet } from 'lucide-preact';
import { formatDate } from '../../../../core/format.js';
import { Link } from '../../lib/router.jsx';
import { useApi } from '../../lib/store.js';
import { Banner, Card, DocActions, EmptyState, FileIcon, PageHeader, Query, ReleaseBadge } from '../../ui/index.jsx';

export function EmployeePayslips() {
  const q = useApi('documents.list', { scope: 'mine', category: 'payroll' });
  return <>
    <PageHeader eyebrow="Employee portal" title="Payslips" subtitle="Monthly payslips published by TALHEX HR after payroll is processed." meta={<ReleaseBadge release={3} />} />
    <div class="mb-16"><Banner tone="info" icon={Info} title="Release 3 preview">Payroll is run by your company’s payroll provider and coordinated by TALHEX — the provider integration is still to be confirmed. The payslip shown is a fictional sample.</Banner></div>
    <Card title="Your payslips" icon={Wallet}>
      <Query q={q}>{(docs) => docs.length
        ? <ul class="list-plain">{docs.map((d) => <li key={d.id} class="file-row"><FileIcon name={d.filename} /><div class="grow"><div class="strong">{d.title}</div><div class="small muted">Published {formatDate(d.updatedAt)}</div></div><DocActions doc={d} /></li>)}</ul>
        : <EmptyState icon={Wallet} title="No payslips yet">Your first payslip appears here after your first payroll run.</EmptyState>}</Query>
    </Card>
    <p class="small muted mt-16">A question about your pay? <Link to="/employee/requests">Raise a payroll request</Link> — it goes to TALHEX HR, not to your company admins.</p>
  </>;
}

export function EmployeeBenefits() {
  return <>
    <PageHeader eyebrow="Employee portal" title="Benefits" subtitle="Health cover, top-ups and reimbursements in one place." meta={<ReleaseBadge release={3} />} />
    <Card>
      <EmptyState icon={HeartHandshake} title="Benefits & expenses arrive in Release 3" action={<Link to="/employee/requests" class="btn btn-secondary btn-md">Ask HR about benefits</Link>}>
        Planned: your insurance cover and dependants, optional top-up enrolment, expense claims with receipts, and reimbursement status. Plan details depend on your employer’s policies.
      </EmptyState>
    </Card>
  </>;
}
