// TALHEX internal HR workspace: work queue, requirements, application workbench (shortlist gate), talent, clients,
// documents, exports, support, audit and super-admin controls.
import { AdminPage } from './Admin.jsx';
import { ApplicationDetail } from './Application.jsx';
import { AuditPage } from './Audit.jsx';
import { CompaniesList, CompanyDetail } from './Companies.jsx';
import { DocumentsPage } from './Documents.jsx';
import { ExportsPage } from './Exports.jsx';
import { Queue } from './Queue.jsx';
import { RequirementDetail, RequirementsList } from './Requirements.jsx';
import { SupportDetail, SupportList } from './Support.jsx';
import { TalentDetail, TalentList } from './Talent.jsx';

export const hrRoutes = [
  { path: '/hr', view: Queue, title: 'Work queue', module: 'queue' },
  { path: '/hr/requirements', view: RequirementsList, title: 'Requirements', module: 'requirements' },
  { path: '/hr/requirements/:id', view: RequirementDetail, title: 'Requirement', module: 'requirements' },
  { path: '/hr/applications/:id', view: ApplicationDetail, title: 'Application', module: 'requirements' },
  { path: '/hr/talent', view: TalentList, title: 'Talent pool', module: 'talent' },
  { path: '/hr/talent/:personId', view: TalentDetail, title: 'Talent profile', module: 'talent' },
  { path: '/hr/companies', view: CompaniesList, title: 'Clients', module: 'companies' },
  { path: '/hr/companies/:id', view: CompanyDetail, title: 'Client', module: 'companies' },
  { path: '/hr/documents', view: DocumentsPage, title: 'Document hub', module: 'documents' },
  { path: '/hr/exports', view: ExportsPage, title: 'Deliveries & exports', module: 'exports' },
  { path: '/hr/support', view: SupportList, title: 'Support tickets', module: 'support' },
  { path: '/hr/support/:id', view: SupportDetail, title: 'Support ticket', module: 'support' },
  { path: '/hr/audit', view: AuditPage, title: 'Audit log', module: 'audit' },
  { path: '/hr/admin', view: AdminPage, title: 'Super admin', module: 'admin' },
];
