// Company portal routes. Module keys gate each route by role × plan × release (see core/features.js).
import { Compare } from './Compare.jsx';
import { Documents } from './Documents.jsx';
import { Dossier } from './Dossier.jsx';
import { EmployeeDetail, EmployeeList } from './Employees.jsx';
import { Helpdesk, TicketDetail } from './Helpdesk.jsx';
import { Leave } from './Leave.jsx';
import { Onboarding } from './Onboarding.jsx';
import { Overview } from './Overview.jsx';
import { Planned } from './Planned.jsx';
import { Position } from './Position.jsx';
import { EditRequirement, NewRequirement, RequirementList } from './Recruitment.jsx';
import { Reports } from './Reports.jsx';
import { Settings } from './Settings.jsx';

// Order matters: literal segments ('/new') must precede parameterised ones ('/:id').
export const companyRoutes = [
  { path: '/company', view: Overview, title: 'Overview', module: 'overview' },
  { path: '/company/recruitment', view: RequirementList, title: 'Recruitment', module: 'recruitment' },
  { path: '/company/recruitment/new', view: NewRequirement, title: 'New requirement', module: 'recruitment' },
  { path: '/company/recruitment/:id', view: Position, title: 'Position', module: 'recruitment' },
  { path: '/company/recruitment/:id/edit', view: EditRequirement, title: 'Edit requirement', module: 'recruitment' },
  { path: '/company/recruitment/:id/compare', view: Compare, title: 'Compare candidates', module: 'recruitment' },
  { path: '/company/recruitment/:id/candidates/:appId', view: Dossier, title: 'Candidate', module: 'recruitment' },
  { path: '/company/employees', view: EmployeeList, title: 'Employees', module: 'employees' },
  { path: '/company/employees/:id', view: EmployeeDetail, title: 'Employee', module: 'employees' },
  { path: '/company/documents', view: Documents, title: 'Documents', module: 'documents' },
  { path: '/company/onboarding', view: Onboarding, title: 'Onboarding', module: 'onboarding' },
  { path: '/company/leave', view: Leave, title: 'Leave & attendance', module: 'leave' },
  { path: '/company/helpdesk', view: Helpdesk, title: 'HR helpdesk', module: 'helpdesk' },
  { path: '/company/helpdesk/:id', view: TicketDetail, title: 'HR request', module: 'helpdesk' },
  { path: '/company/reports', view: Reports, title: 'Reports', module: 'reports' },
  { path: '/company/settings', view: Settings, title: 'Settings', module: 'settings' },
  { path: '/company/payroll', view: () => <Planned module="payroll" />, title: 'Payroll', module: 'payroll' },
  { path: '/company/performance', view: () => <Planned module="performance" />, title: 'Performance', module: 'performance' },
  { path: '/company/benefits', view: () => <Planned module="benefits" />, title: 'Benefits & expenses', module: 'benefits' },
];
