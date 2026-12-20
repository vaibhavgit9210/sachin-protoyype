// Plans, release phases and module visibility. The handover: "Show only features in the active plan
// and release phase" and "Structure the navigation so new HR capabilities can be introduced without
// redesigning the platform". Navigation in every portal is generated from these definitions.

export const RELEASES = {
  1: { name: 'Release 1 — Foundation & recruiting', short: 'R1' },
  2: { name: 'Release 2 — Core employee HR', short: 'R2' },
  3: { name: 'Release 3 — Full HR operations', short: 'R3' },
  4: { name: 'Release 4 — Advanced automation', short: 'R4' },
};

/** Proposed packages — names, inclusions and limits are placeholders pending TALHEX approval. No prices. */
export const PLANS = {
  recruit: {
    name: 'Recruit', tagline: 'Human-led recruitment with structured shortlists.',
    modules: ['overview', 'recruitment', 'documents', 'helpdesk', 'reports', 'settings'],
    inclusions: ['Requirement intake and brief confirmation', 'Human-led sourcing, screening and assessment', 'Structured, consented candidate dossiers', 'Shortlist target: 3–5 business days*', 'Digital, Classic or Hybrid delivery'],
    limits: ['Active requirements: to be agreed', 'Recruitment fee: on consultation'],
  },
  managed: {
    name: 'Managed HR', tagline: 'Recruitment plus everyday people operations.',
    modules: ['overview', 'recruitment', 'employees', 'documents', 'onboarding', 'leave', 'helpdesk', 'reports', 'settings'],
    inclusions: ['Everything in Recruit', 'Onboarding and documentation', 'Letters, policies and acknowledgements', 'Leave and attendance', 'Human HR helpdesk'],
    limits: ['Employees covered: to be agreed', 'Per-employee fee: on consultation'],
  },
  complete: {
    name: 'Complete HR', tagline: 'End-to-end people operations with a dedicated HR partner.',
    modules: ['overview', 'recruitment', 'employees', 'documents', 'onboarding', 'payroll', 'leave', 'performance', 'benefits', 'helpdesk', 'reports', 'settings'],
    inclusions: ['Everything in Managed HR', 'Payroll coordination (provider integration to be verified)', 'Performance and growth', 'Benefits and expenses', 'Compliance-calendar coordination'],
    limits: ['Custom SLA and scope', 'Custom quote'],
  },
};

/** Company portal modules. `roles` limits who sees the module inside the company. */
export const COMPANY_MODULES = [
  { key: 'overview', label: 'Overview', path: '/company', icon: 'LayoutDashboard', release: 1 },
  { key: 'recruitment', label: 'Recruitment', path: '/company/recruitment', icon: 'Briefcase', release: 1, roles: ['company_admin', 'hiring_manager'] },
  { key: 'employees', label: 'Employees', path: '/company/employees', icon: 'Users', release: 2, roles: ['company_admin', 'hiring_manager'] },
  { key: 'documents', label: 'Documents', path: '/company/documents', icon: 'FolderOpen', release: 1, roles: ['company_admin', 'hiring_manager'] },
  { key: 'onboarding', label: 'Onboarding', path: '/company/onboarding', icon: 'ClipboardCheck', release: 2, roles: ['company_admin'] },
  { key: 'payroll', label: 'Payroll', path: '/company/payroll', icon: 'Wallet', release: 3, roles: ['company_admin', 'finance'] },
  { key: 'leave', label: 'Leave & attendance', path: '/company/leave', icon: 'CalendarDays', release: 2, roles: ['company_admin', 'hiring_manager'] },
  { key: 'performance', label: 'Performance', path: '/company/performance', icon: 'TrendingUp', release: 3, roles: ['company_admin', 'hiring_manager'] },
  { key: 'benefits', label: 'Benefits & expenses', path: '/company/benefits', icon: 'HeartHandshake', release: 3, roles: ['company_admin', 'finance'] },
  { key: 'helpdesk', label: 'HR helpdesk', path: '/company/helpdesk', icon: 'Headset', release: 2 },
  { key: 'reports', label: 'Reports', path: '/company/reports', icon: 'BarChart3', release: 1, roles: ['company_admin', 'hiring_manager', 'finance'] },
  { key: 'settings', label: 'Settings', path: '/company/settings', icon: 'Settings', release: 1, roles: ['company_admin', 'finance'] },
];

export const TALENT_MODULES = [
  { key: 'home', label: 'My applications', path: '/talent-portal', icon: 'Briefcase', release: 1 },
  { key: 'profile', label: 'My profile', path: '/talent-portal/profile', icon: 'UserRound', release: 1 },
  { key: 'roles', label: 'Open roles', path: '/talent-portal/roles', icon: 'Search', release: 1 },
  { key: 'messages', label: 'Messages', path: '/talent-portal/messages', icon: 'MessageSquare', release: 1 },
  { key: 'privacy', label: 'Privacy & consent', path: '/talent-portal/privacy', icon: 'ShieldCheck', release: 1 },
];

export const EMPLOYEE_MODULES = [
  { key: 'home', label: 'Home', path: '/employee', icon: 'Home', release: 2 },
  { key: 'onboarding', label: 'Onboarding', path: '/employee/onboarding', icon: 'ClipboardCheck', release: 2 },
  { key: 'documents', label: 'Documents', path: '/employee/documents', icon: 'FileText', release: 2 },
  { key: 'leave', label: 'Leave', path: '/employee/leave', icon: 'CalendarDays', release: 2 },
  { key: 'attendance', label: 'Attendance', path: '/employee/attendance', icon: 'Clock', release: 2 },
  { key: 'payslips', label: 'Payslips', path: '/employee/payslips', icon: 'Wallet', release: 3 },
  { key: 'benefits', label: 'Benefits', path: '/employee/benefits', icon: 'HeartHandshake', release: 3 },
  { key: 'requests', label: 'HR requests', path: '/employee/requests', icon: 'Headset', release: 2 },
  { key: 'profile', label: 'My profile', path: '/employee/profile', icon: 'UserRound', release: 2 },
];

export const HR_MODULES = [
  { key: 'queue', label: 'Work queue', path: '/hr', icon: 'Inbox', release: 1, roles: ['talhex_recruiter', 'talhex_hr'] },
  { key: 'requirements', label: 'Requirements', path: '/hr/requirements', icon: 'Briefcase', release: 1, roles: ['talhex_recruiter', 'talhex_hr'] },
  { key: 'talent', label: 'Talent pool', path: '/hr/talent', icon: 'Users', release: 1, roles: ['talhex_recruiter', 'talhex_hr'] },
  { key: 'companies', label: 'Clients', path: '/hr/companies', icon: 'Building2', release: 1, roles: ['talhex_hr', 'super_admin'] },
  { key: 'documents', label: 'Document hub', path: '/hr/documents', icon: 'FolderOpen', release: 1, roles: ['talhex_recruiter', 'talhex_hr'] },
  { key: 'exports', label: 'Deliveries & exports', path: '/hr/exports', icon: 'PackageCheck', release: 1, roles: ['talhex_hr'] },
  { key: 'support', label: 'Support tickets', path: '/hr/support', icon: 'Headset', release: 1, roles: ['talhex_recruiter', 'talhex_hr'] },
  { key: 'audit', label: 'Audit log', path: '/hr/audit', icon: 'ScrollText', release: 1, roles: ['talhex_hr', 'super_admin'] },
  { key: 'admin', label: 'Super admin', path: '/hr/admin', icon: 'ShieldCheck', release: 1, roles: ['super_admin'] },
];

/** Pass `plan` only for company modules (other portals are not plan-gated). */
export function visibleModules(modules, { role, plan, release }) {
  return modules.filter((m) => m.release <= release
    && (!m.roles || m.roles.includes(role))
    && (!plan || !PLANS[plan] || PLANS[plan].modules.includes(m.key)));
}
