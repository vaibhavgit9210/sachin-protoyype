// Website content shared by the header, footer and public pages. Copy is draft pending TALHEX approval
// (handover: "final website copy" is an open item) — keep claims factual and avoid unverified credentials.
export const SOLUTIONS = [
  { slug: 'recruitment', title: 'Recruitment', icon: 'Briefcase', summary: 'Human-led sourcing, screening and assessment with structured, consented shortlists.' },
  { slug: 'managed-hr', title: 'Managed HR', icon: 'Users', summary: 'Everyday people operations handled by a TALHEX HR team, on one employee record.' },
  { slug: 'onboarding', title: 'Onboarding & documentation', icon: 'ClipboardCheck', summary: 'Offer-to-day-one checklists, letters, policies and acknowledgements.' },
  { slug: 'payroll', title: 'Payroll coordination', icon: 'Wallet', summary: 'Inputs, approvals and payslip distribution coordinated with your payroll provider.' },
  { slug: 'hr-technology', title: 'HR technology', icon: 'LayoutDashboard', summary: 'Company, talent and employee portals — or organised Drive folders, or both.' },
];

export const PUBLIC_NAV = [
  { label: 'Solutions', to: '/solutions', children: SOLUTIONS.map((s) => ({ label: s.title, to: `/solutions/${s.slug}`, hint: s.summary })) },
  { label: 'Our platform', to: '/platform' },
  { label: 'How it works', to: '/how-it-works' },
  { label: 'Pricing', to: '/pricing' },
  { label: 'About', to: '/about' },
];

export const FOOTER_COLUMNS = [
  { title: 'Solutions', links: SOLUTIONS.map((s) => ({ label: s.title, to: `/solutions/${s.slug}` })) },
  { title: 'Company', links: [{ label: 'About', to: '/about' }, { label: 'Our platform', to: '/platform' }, { label: 'How it works', to: '/how-it-works' }, { label: 'Pricing', to: '/pricing' }] },
  { title: 'Help', links: [{ label: 'Contact', to: '/contact' }, { label: 'Book a demo', to: '/contact?intent=demo' }, { label: 'Sign in', to: '/login' }, { label: 'For talent', to: '/talent' }] },
  { title: 'Legal', links: [{ label: 'Privacy', to: '/privacy' }, { label: 'Terms', to: '/terms' }] },
];

export const LEGAL_ENTITY = 'SABLINOR DIGITAL PRIVATE LIMITED';
export const BRAND = 'TALHEX – People & HR Solutions';
