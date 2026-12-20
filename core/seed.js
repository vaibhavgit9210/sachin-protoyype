// Demo data. All people and companies are fictional. Rather than hand-writing database rows, the
// seed replays realistic workflows through the real service API with the clock shifted into the
// past — so grants, audit chain, notifications and SLA history are produced by the same code paths
// a production system would run. Dates are relative to "today", so the demo always looks current.
import { emptyDb } from './db.js';
import { addBusinessDays, addDays, localDate, previousBusinessDays } from './sla.js';
import { createService } from './service/index.js';
import { LEAVE_TYPES } from './service/recruitment.js';
import { clock, uid } from './util.js';

const PEOPLE = {
  arjun: { name: 'Arjun Kapoor', city: 'Bengaluru', headline: 'Product Manager, Payments', employer: 'Northstar Fintech', years: 8, notice: 60, cur: 3200000, exp: 4000000, edu: 'MBA, IIM Kozhikode (2016)', skills: ['Product strategy', 'B2B SaaS', 'Payments', 'Roadmapping', 'SQL', 'Stakeholder management'], summary: 'Leads a payments platform squad of nine engineers. Launched UPI AutoPay for SME invoicing and reduced failed collections by 18%. Comfortable with discovery, pricing experiments and regulated launches.' },
  karan: { name: 'Karan Malhotra', city: 'Bengaluru', headline: 'Senior Product Manager, Platform', employer: 'Bluepeak Software', years: 10, notice: 30, cur: 3800000, exp: 4400000, edu: 'B.Tech, NIT Trichy (2014)', skills: ['Product discovery', 'Enterprise SaaS', 'Pricing & packaging', 'Analytics', 'Team leadership'], summary: 'Owns the workflow automation platform used by 1,200 enterprise accounts. Led a pricing redesign and an API marketplace launch; mentors three associate PMs.' },
  ishita: { name: 'Ishita Banerjee', city: 'Kolkata (relocating to Bengaluru)', headline: 'Product Manager, Growth', employer: 'Quanta Retail', years: 7, notice: 90, cur: 2800000, exp: 3500000, edu: 'B.E., Jadavpur University (2017)', skills: ['Growth product', 'Experimentation', 'Mobile apps', 'Funnel analytics', 'Lifecycle'], summary: 'Runs onboarding and activation for a 4M MAU retail app; built an experimentation cadence of 12 tests a month.' },
  rohan: { name: 'Rohan Desai', city: 'Mumbai', headline: 'Growth Marketing Lead', employer: 'Kestrel Analytics', years: 6, notice: 60, cur: 2000000, exp: 2600000, edu: 'PGDM Marketing, MICA (2018)', skills: ['Demand generation', 'Performance marketing', 'HubSpot', 'Content strategy', 'Marketing analytics'], summary: 'Built the inbound engine for a B2B analytics company: 3x qualified pipeline in 18 months with a team of four.' },
  sameer: { name: 'Sameer Kulkarni', city: 'Pune', headline: 'Senior Growth Marketer', employer: 'Orbit Commerce', years: 7, notice: 30, cur: 2200000, exp: 2700000, edu: 'MBA, SIBM Pune (2017)', skills: ['B2B demand generation', 'ABM', 'Paid social', 'Marketing automation', 'Attribution'], summary: 'Leads account-based campaigns for mid-market SaaS; owns a ₹2.4 crore annual budget and attribution reporting.' },
  tanvi: { name: 'Tanvi Joshi', city: 'Bengaluru', headline: 'Digital Marketing Manager', employer: 'Saffron Media', years: 6, notice: 45, cur: 1800000, exp: 2400000, edu: 'BMS, Mumbai University (2018)', skills: ['Social media', 'Brand campaigns', 'SEO', 'Influencer marketing'], summary: 'Runs brand and social campaigns for consumer clients across eight categories.' },
  neha: { name: 'Neha Iyer', city: 'Bengaluru', headline: 'People Operations Manager', employer: 'Lumen Edtech', years: 7, notice: 60, cur: 2100000, exp: 2600000, edu: 'MA HRM, TISS Mumbai (2017)', skills: ['HR operations', 'HRIS implementation', 'Employee engagement', 'Policy design', 'Labour law basics'], summary: 'Runs people operations for 600 employees across three cities; led an HRIS migration and a policy refresh.' },
  pooja: { name: 'Pooja Shah', city: 'Ahmedabad', headline: 'HR Generalist', employer: 'Vertex Manufacturing', years: 5, notice: 30, cur: 1100000, exp: 1500000, edu: 'MBA HR, Nirma University (2019)', skills: ['Onboarding', 'Payroll inputs', 'Statutory compliance', 'Employee relations'], summary: 'HR generalist for a 900-person plant; manages onboarding, attendance inputs and compliance calendars.' },
  meera: { name: 'Meera Nair', city: 'Pune', headline: 'HR Business Partner', employer: 'Coral Hospitals', years: 9, notice: 60, cur: 2400000, exp: 2900000, edu: 'MBA HR, XLRI (2015)', skills: ['HR business partnering', 'Talent management', 'Employee relations', 'Workforce planning', 'Healthcare HR'], summary: 'HRBP for clinical and nursing teams (1,400 staff); led a retention programme that cut nurse attrition by 9 points.' },
  aditya: { name: 'Aditya Joshi', city: 'Pune', headline: 'Clinical Operations Lead', employer: 'Helios Health', years: 11, notice: 90, cur: 2600000, exp: 3200000, edu: 'MHA, TISS (2013)', skills: ['Clinical operations', 'NABH accreditation', 'Process improvement', 'Team leadership', 'Patient experience'], summary: 'Leads clinical operations across four multi-speciality centres; led two NABH accreditations and a discharge-time programme.' },
  lakshmi: { name: 'Lakshmi Krishnan', city: 'Chennai (open to Pune)', headline: 'Operations Manager, Diagnostics', employer: 'Cura Diagnostics', years: 9, notice: 60, cur: 2300000, exp: 2900000, edu: 'M.Sc. Biotechnology, Anna University (2014)', skills: ['Lab operations', 'Quality systems', 'Vendor management', 'NABL'], summary: 'Runs operations for a 30-centre diagnostics network; owns turnaround-time and quality metrics.' },
  divya: { name: 'Divya Reddy', city: 'Bengaluru', headline: 'Backend Engineer', employer: 'Tidewater Systems', years: 5, notice: 30, cur: 1900000, exp: 2500000, edu: 'B.Tech, IIIT Hyderabad (2020)', skills: ['Go', 'PostgreSQL', 'Distributed systems', 'AWS', 'Kafka'], summary: 'Built event-driven billing services handling 40M events a day.' },
  rina: { name: 'Rina Thomas', city: 'Pune', headline: 'Clinical Pharmacist', employer: 'Greenleaf Pharmacy', years: 4, notice: 30, cur: 700000, exp: 900000, edu: 'Pharm.D, Manipal (2021)', skills: ['Clinical pharmacy', 'Inventory control', 'Patient counselling'], summary: 'Clinical pharmacist for a 120-bed hospital pharmacy.' },
};

const ALL_CONSENT = { profile: true, assessments: true, cv: true, contact: true, currentEmployer: true, salary: true, noticePeriod: true };

export function seedDemo({ hasher, demo = true } = {}) {
  const db = emptyDb();
  const svc = createService(db, { hasher, demo });
  const realOffset = clock.offsetMs;
  const today = localDate(clock.iso());
  const cal = db.settings.slaCalendar;
  const bd = (n) => previousBusinessDays(today, n, cal);
  const fwd = (n) => addBusinessDays(today, n, cal);
  const T = (date, hm = '10:00') => new Date(`${date}T${hm}:00+05:30`).toISOString();
  const base = T(addDays(today, -130), '09:00');

  // ------------------------------------------------------------ base records
  db.companies.push(
    { id: 'cmp_acme', legalName: 'Acme Technologies Private Limited', displayName: 'Acme Technologies Pvt. Ltd.', industry: 'B2B SaaS', size: '201–500', city: 'Bengaluru', website: 'acme.example', about: 'Acme builds workflow software for mid-market finance teams. Fictional company for the TALHEX prototype.', plan: 'complete', deliveryPreference: 'hybrid', hrNeeds: ['Recruitment', 'Onboarding', 'Payroll coordination', 'Leave & attendance'], serviceStatus: 'active', billing: { mode: 'quote', quoteRef: 'Q-0001', quoteAcceptedAt: base }, createdAt: base },
    { id: 'cmp_meridian', legalName: 'Meridian Healthcare Private Limited', displayName: 'Meridian Healthcare Pvt. Ltd.', industry: 'Healthcare services', size: '501–1000', city: 'Pune', website: 'meridian.example', about: 'Network of multi-speciality clinics in western India. Fictional company for the TALHEX prototype.', plan: 'recruit', deliveryPreference: 'classic', hrNeeds: ['Recruitment'], serviceStatus: 'active', billing: { mode: 'quote', quoteRef: 'Q-0002', quoteAcceptedAt: base }, createdAt: base },
    { id: 'cmp_brightline', legalName: 'Brightline Logistics LLP', displayName: 'Brightline Logistics LLP', industry: 'Logistics', size: '51–200', city: 'Chennai', website: 'brightline.example', about: 'Regional third-party logistics provider. Fictional company for the TALHEX prototype.', plan: 'managed', deliveryPreference: 'digital', hrNeeds: ['Recruitment', 'Onboarding', 'Leave & attendance'], serviceStatus: 'quote_pending', billing: { mode: 'quote', quoteRef: 'Q-0003', quoteRequestedAt: T(bd(2), '12:00') }, createdAt: T(bd(2), '12:00') },
  );
  db.counters.quote = 3;

  const users = {};
  const addUser = (key, { name, email, persona, group, personId }) => {
    const u = { id: `usr_${key}`, email, name, status: 'active', demoAccount: true, persona, demoGroup: group, personId: personId || undefined, createdAt: base };
    db.users.push(u); users[key] = u; return u;
  };
  const addMembership = (userKey, role, extra = {}) => { const m = { id: `mem_${userKey}_${role}`, userId: users[userKey].id, role, status: 'active', createdAt: base, ...extra }; db.memberships.push(m); return m; };

  addUser('kavya', { name: 'Kavya Rao', email: 'kavya.rao@talhex.example', persona: 'Super admin — workflow rules, roles, audit, break-glass access', group: 'TALHEX team' });
  addMembership('kavya', 'super_admin', { title: 'Platform administrator' });
  addUser('ananya', { name: 'Ananya Sharma', email: 'ananya.sharma@talhex.example', persona: 'HR manager — confirms briefs, assigns recruiters, client accounts, exports, support', group: 'TALHEX team' });
  addMembership('ananya', 'talhex_hr', { title: 'HR Manager', companyIds: ['*'] });
  addUser('rahul', { name: 'Rahul Verma', email: 'rahul.verma@talhex.example', persona: 'Recruiter — Acme roles: screening, assessment, shortlist approval', group: 'TALHEX team' });
  addMembership('rahul', 'talhex_recruiter', { title: 'Senior Recruiter' });
  addUser('sneha', { name: 'Sneha Pillai', email: 'sneha.pillai@talhex.example', persona: 'Recruiter — Meridian roles', group: 'TALHEX team' });
  addMembership('sneha', 'talhex_recruiter', { title: 'Recruiter' });

  addUser('priya', { name: 'Priya Menon', email: 'priya.menon@acme.example', persona: 'Client admin — Acme (Complete HR, Hybrid delivery)', group: 'Acme Technologies' });
  addMembership('priya', 'company_admin', { companyId: 'cmp_acme', title: 'HR Manager' });
  addUser('vikram', { name: 'Vikram Desai', email: 'vikram.desai@acme.example', persona: 'Hiring manager — sees only the Senior Product Manager role and his team', group: 'Acme Technologies' });
  addMembership('vikram', 'hiring_manager', { companyId: 'cmp_acme', title: 'VP Product' });
  addUser('farah', { name: 'Farah Khan', email: 'farah.khan@acme.example', persona: 'Finance — billing and payroll only; no recruitment access', group: 'Acme Technologies' });
  addMembership('farah', 'finance', { companyId: 'cmp_acme', title: 'Finance Controller' });
  addUser('suresh', { name: 'Dr. Suresh Iyer', email: 'suresh.iyer@meridian.example', persona: 'Client admin — Meridian (Recruit plan, Classic delivery)', group: 'Meridian Healthcare' });
  addMembership('suresh', 'company_admin', { companyId: 'cmp_meridian', title: 'Head of HR' });
  addUser('neeraj', { name: 'Neeraj Gupta', email: 'neeraj.gupta@brightline.example', persona: 'New client — quote pending, service not active yet', group: 'Brightline Logistics' });
  addMembership('neeraj', 'company_admin', { companyId: 'cmp_brightline', title: 'Operations Director' });

  const persons = {};
  for (const [key, p] of Object.entries(PEOPLE)) {
    const n = Object.keys(persons).length + 1;
    const person = { id: `per_${key}`, fullName: p.name, email: `${p.name.toLowerCase().replace(/[^a-z]+/g, '.')}@mail.example`, phone: `+91 90000 ${String(10000 + n).slice(1)}`, city: p.city.split(' (')[0], createdAt: base };
    db.persons.push(person); persons[key] = person;
    db.profiles.push({ personId: person.id, headline: p.headline, currentEmployer: p.employer, experienceYears: p.years, skills: p.skills, summary: p.summary, education: p.edu, noticePeriodDays: p.notice, currentCtc: p.cur, expectedCtc: p.exp,
      blockedCompanies: [], experience: [{ title: p.headline, company: p.employer, period: `${2026 - Math.min(p.years, 4)}–present`, highlights: p.summary.split('.')[0] }, { title: 'Earlier roles', company: 'Various', period: `${2026 - p.years}–${2026 - Math.min(p.years, 4)}`, highlights: 'See full history on request.' }],
      source: 'recruiter_sourced', privacyNotice: { version: 'privacy-notice-2026-12', acceptedAt: base }, talentPoolConsent: true, updatedAt: base });
    db.documents.push({ id: `doc_cv_${key}`, ownerType: 'person', personId: person.id, kind: 'cv', category: 'cv', title: 'CV', filename: `${p.name.replace(/[^A-Za-z]+/g, '_')}_CV.pdf`, mime: 'application/pdf', visibility: 'person', status: 'approved',
      versions: [{ v: 1, uploadedAt: base, uploadedBy: null, size: 0, sha256: null, scanStatus: 'clean', generator: { type: 'cv' } }], createdAt: base });
  }
  const candidatePersona = {
    neha: 'Candidate before shortlist — company identity locked', rohan: 'Shortlisted — must confirm interest before identity is released', arjun: 'Interview scheduled with Acme',
    karan: 'Offer accepted — waiting for hire confirmation', tanvi: 'Rejected after shortlist — access revoked', pooja: 'Consent requested by recruiter', meera: 'Two applications: closed at Acme, active at Meridian',
    divya: 'Employee at Acme (hired via TALHEX) + talent profile', aditya: 'Shortlisted at Meridian (Classic delivery)', lakshmi: 'Shortlisted at Meridian — decision pending',
    ishita: 'In assessment — ready for shortlist approval', sameer: 'Interview requested — choose a slot',
  };
  for (const key of Object.keys(candidatePersona)) {
    addUser(key, { name: PEOPLE[key].name, email: persons[key].email, persona: candidatePersona[key], group: ['neha', 'rohan', 'arjun', 'karan', 'tanvi', 'pooja', 'meera', 'divya'].includes(key) ? 'Talent & employees' : 'More candidates', personId: persons[key].id });
    addMembership(key, 'candidate');
  }

  // Existing Acme employees under managed HR (imported, no logins).
  const imported = [
    { name: 'Ankit Sharma', title: 'Product Designer', department: 'Product', manager: 'vikram', start: -620 },
    { name: 'Kavitha Nair', title: 'Senior Backend Engineer', department: 'Engineering', start: -900 },
    { name: 'Mohammed Irfan', title: 'Customer Success Executive', department: 'Customer Success', start: -400 },
    { name: 'Sunita Rao', title: 'Finance Executive', department: 'Finance', start: -760 },
    { name: 'Deepak Singh', title: 'Sales Manager', department: 'Sales', start: -300 },
  ];
  imported.forEach((e, i) => {
    const pid = `per_emp${i + 1}`;
    db.persons.push({ id: pid, fullName: e.name, email: `${e.name.toLowerCase().replace(/[^a-z]+/g, '.')}@acme.example`, phone: `+91 90000 2${String(i + 1).padStart(4, '0')}`, city: 'Bengaluru', createdAt: base });
    const emp = { id: `emp_acme_${i + 1}`, employeeCode: `ACM-${String(101 + i).padStart(4, '0')}`, personId: pid, userId: null, companyId: 'cmp_acme', applicationId: null, title: e.title, department: e.department,
      managerUserId: e.manager ? users[e.manager].id : null, workModel: 'hybrid', location: 'Bengaluru', startDate: addDays(today, e.start), status: 'active', source: 'imported', createdBy: null, createdAt: base, version: 1 };
    db.employments.push(emp);
    for (const [type, lt] of Object.entries(LEAVE_TYPES)) db.leaveBalances.push({ id: uid('lb'), employmentId: emp.id, companyId: 'cmp_acme', type, label: lt.label, total: lt.total, used: (i + type.length) % 5 });
  });
  db.counters['emp_cmp_acme'] = imported.length;

  // Company documents (generated PDFs, sample text).
  const cdoc = (id, companyId, title, category, visibility, paragraphs, bullets = [], v = 1) => db.documents.push({ id, ownerType: 'company', companyId, kind: category, category, title, filename: `${title}.pdf`, mime: 'application/pdf', visibility, status: 'approved',
    versions: Array.from({ length: v }, (_, i) => ({ v: i + 1, uploadedAt: T(addDays(today, -60 + i * 40), '11:00'), uploadedBy: users.ananya.id, size: 0, sha256: null, scanStatus: 'clean', generator: { type: 'text', title: `${title}${v > 1 ? ` (v${i + 1})` : ''}`, subtitle: 'Sample policy text for the prototype — not legal advice', paragraphs, bullets } })), createdAt: T(addDays(today, -60), '11:00') });
  cdoc('doc_acme_leave', 'cmp_acme', 'Leave Policy 2026', 'policy', 'employees', ['This sample policy describes leave entitlements for Acme employees. Final policy text must be approved by management and advisors.'], ['Casual leave: 12 days per year', 'Sick leave: 12 days per year', 'Earned leave: 18 days per year, carry-forward up to 30 days', 'Public holidays per the published calendar'], 2);
  cdoc('doc_acme_coc', 'cmp_acme', 'Code of Conduct', 'policy', 'employees', ['Sample code of conduct covering respectful workplace behaviour, conflicts of interest, confidentiality and reporting channels.']);
  cdoc('doc_acme_handbook', 'cmp_acme', 'Employee Handbook', 'policy', 'employees', ['Sample handbook: working hours, hybrid work, expenses, IT security and grievance process.']);
  cdoc('doc_acme_guidelines', 'cmp_acme', 'Interview Guidelines for Hiring Managers', 'guideline', 'company', ['How to use TALHEX dossiers, structured interview scorecards and give timely feedback.'], ['Review the approved dossier before the interview', 'Record feedback within one business day', 'Do not request information the candidate has not consented to share']);
  cdoc('doc_acme_msa', 'cmp_acme', 'TALHEX Master Services Agreement', 'contract', 'finance', ['Sample agreement placeholder. Scope, SLA calendar and fees to be finalised by TALHEX management and advisors.']);
  cdoc('doc_meridian_sla', 'cmp_meridian', 'Recruitment SLA Schedule', 'contract', 'company', ['Target: first structured shortlist within 3–5 business days of brief confirmation. Working calendar: Monday–Friday, IST, excluding agreed holidays. Specialised roles by exception.']);
  cdoc('doc_meridian_policy', 'cmp_meridian', 'Recruitment Privacy Notice for Candidates', 'policy', 'company', ['Sample notice describing how candidate information is collected, shared with consent, retained and deleted.']);

  db.announcements.push(
    { id: uid('ann'), companyId: 'cmp_acme', title: 'Office closed on 25 December', body: 'Christmas holiday — the office and support desk are closed. Emergencies: contact your manager.', at: T(bd(3), '09:30') },
    { id: uid('ann'), companyId: 'cmp_acme', title: 'Health insurance top-up enrolment (sample)', body: 'Optional top-up enrolment closes on 31 December. Details in Benefits.', at: T(bd(6), '10:00') },
  );
  db.invoices.push(
    { id: uid('inv'), companyId: 'cmp_acme', ref: 'INV-2026-0141', description: 'Recruitment services — Backend Engineer', issuedAt: T(addDays(today, -70)), status: 'Paid' },
    { id: uid('inv'), companyId: 'cmp_acme', ref: 'INV-2026-0187', description: 'Managed HR — November 2026', issuedAt: T(addDays(today, -18)), status: 'Due' },
    { id: uid('inv'), companyId: 'cmp_meridian', ref: 'INV-2026-0179', description: 'Recruitment services — retainer', issuedAt: T(addDays(today, -25)), status: 'Paid' },
  );

  // ------------------------------------------------------------ timeline replayed through the API
  const steps = [];
  const at = (iso, fn) => steps.push({ iso, i: steps.length, fn });
  const ctxOf = (key, role) => {
    const u = users[key];
    const m = db.memberships.find((x) => x.userId === u.id && x.status === 'active' && (!role || x.role === role));
    return svc.buildContext(u.id, m?.id);
  };
  const call = (key, method, args, role) => svc.call(method, ctxOf(key, role), args);
  const ids = {};
  const req = (key, actor, args, iso) => at(iso, () => { ids[key] = call(actor, 'requirements.create', args).id; });
  const submit = (key, actor, iso) => at(iso, () => call(actor, 'requirements.submit', { id: ids[key] }));
  const confirm = (key, recruiter, iso) => at(iso, () => call('ananya', 'hr.confirmRequirement', { id: ids[key], recruiterUserId: users[recruiter].id }));
  const add = (reqKey, person, recruiter, iso) => at(iso, () => { ids[`${reqKey}:${person}`] = call(recruiter, 'hr.addToRequirement', { personId: persons[person].id, requirementId: ids[reqKey] }).applicationId; });
  const A = (reqKey, person) => ids[`${reqKey}:${person}`];
  const consent = (reqKey, person, recruiter, iso, fields = ALL_CONSENT) => at(iso, () => call(recruiter, 'hr.recordConsent', { applicationId: A(reqKey, person), method: 'phone', fields, note: `Consent confirmed by phone with ${PEOPLE[person].name}; summary emailed for confirmation.` }));
  const screen = (reqKey, person, recruiter, iso, outcome = 'pass') => at(iso, () => {
    call(recruiter, 'hr.moveStage', { applicationId: A(reqKey, person), to: 'screening' });
    call(recruiter, 'hr.recordScreening', { applicationId: A(reqKey, person), outcome, summary: outcome === 'pass' ? `Strong match on must-haves. ${PEOPLE[person].years} years relevant experience; clear, structured communicator. Expectations within the approved band.` : 'Experience is strong but not aligned with this role’s operations focus; discussed alternatives with the candidate.', checks: [{ name: 'Experience verified (LinkedIn + references requested)', result: 'Verified' }, { name: 'Notice period confirmed', result: `${PEOPLE[person].notice} days` }, { name: 'Work authorisation (India)', result: 'Confirmed' }] });
  });
  const assess = (reqKey, person, recruiter, iso, items) => at(iso, () => {
    if (svc.h.app(A(reqKey, person)).stage === 'screening') call(recruiter, 'hr.moveStage', { applicationId: A(reqKey, person), to: 'assessment' });
    for (const it of items) call(recruiter, 'hr.addAssessment', { applicationId: A(reqKey, person), ...it });
  });
  const recommend = (reqKey, person, recruiter, iso, text) => at(iso, () => { call(recruiter, 'hr.setRecommendation', { applicationId: A(reqKey, person), text }); call(recruiter, 'hr.approveDossier', { applicationId: A(reqKey, person) }); });
  const shortlist = (reqKey, person, recruiter, iso) => at(iso, () => call(recruiter, 'hr.approveShortlist', { applicationId: A(reqKey, person) }));
  const respond = (reqKey, person, iso, decision = 'proceed') => at(iso, () => call(person, 'talent.respond', { applicationId: A(reqKey, person), decision }, 'candidate'));
  const pmAssess = [{ name: 'Product case study', type: 'Case study (take-home)', score: 82, maxScore: 100, result: 'Strong', source: 'TALHEX case library v3, scored by 2 assessors', notes: 'Clear problem framing; strong prioritisation; metrics plan could be sharper.' }, { name: 'Structured competency interview', type: 'Interview (TALHEX)', score: 4.2, maxScore: 5, result: 'Meets bar', source: 'TALHEX structured interview guide', notes: 'Good stakeholder examples; solid on B2B discovery.' }];
  const mktAssess = [{ name: 'Campaign plan exercise', type: 'Work sample', score: 78, maxScore: 100, result: 'Meets bar', source: 'Client-approved brief, scored by TALHEX', notes: 'Well-structured funnel plan; budget allocation reasoning solid.' }, { name: 'Marketing analytics test', type: 'Online test', score: 71, maxScore: 100, result: 'Meets bar', source: 'TALHEX analytics test v2', notes: 'Comfortable with attribution basics.' }];

  // Historical hire: Backend Engineer → Divya Reddy (≈3 months ago)
  const h0 = addDays(today, -96);
  const hb = (n) => addBusinessDays(h0, n, cal);
  req('be', 'priya', { title: 'Backend Engineer', department: 'Engineering', location: 'Bengaluru', workModel: 'hybrid', experienceMin: 4, experienceMax: 7, salaryMin: 2000000, salaryMax: 2800000, skills: ['Go', 'PostgreSQL', 'AWS'], description: 'Build and run billing services.', openings: 1 }, T(h0, '10:00'));
  submit('be', 'priya', T(h0, '10:05'));
  confirm('be', 'rahul', T(h0, '15:00'));
  add('be', 'divya', 'rahul', T(hb(1), '10:00'));
  consent('be', 'divya', 'rahul', T(hb(1), '11:00'));
  screen('be', 'divya', 'rahul', T(hb(1), '15:00'));
  assess('be', 'divya', 'rahul', T(hb(2), '15:00'), [{ name: 'System design exercise', type: 'Technical interview', score: 4.4, maxScore: 5, result: 'Strong', source: 'TALHEX engineering panel', notes: 'Excellent event-driven design.' }]);
  recommend('be', 'divya', 'rahul', T(hb(3), '10:00'), 'Strong backend engineer with directly relevant billing-systems experience; recommend for interview.');
  shortlist('be', 'divya', 'rahul', T(hb(3), '11:00'));
  respond('be', 'divya', T(hb(3), '16:00'));
  at(T(hb(4), '10:00'), () => call('priya', 'client.requestInterview', { applicationId: A('be', 'divya'), slots: [T(hb(6), '11:00'), T(hb(7), '15:00')], mode: 'Video call', panel: ['Priya Menon', 'Kavitha Nair'] }));
  at(T(hb(4), '13:00'), () => { const iv = svc.h.app(A('be', 'divya')).interviews[0]; call('divya', 'talent.scheduleInterview', { applicationId: A('be', 'divya'), interviewId: iv.id, slot: iv.slots[0] }, 'candidate'); });
  at(T(hb(6), '16:00'), () => { const iv = svc.h.app(A('be', 'divya')).interviews[0]; call('priya', 'client.interviewFeedback', { applicationId: A('be', 'divya'), interviewId: iv.id, outcome: 'positive', notes: 'Strong system design; good collaboration signals. Proceed to offer.' }); });
  at(T(hb(7), '11:00'), () => call('priya', 'client.approveOffer', { applicationId: A('be', 'divya'), designation: 'Backend Engineer', ctc: 2500000, joiningDate: addBusinessDays(h0, 20, cal) }));
  at(T(hb(8), '12:00'), () => call('divya', 'talent.respondOffer', { applicationId: A('be', 'divya'), decision: 'accept' }, 'candidate'));
  at(T(hb(8), '15:00'), () => call('priya', 'hire.confirm', { applicationId: A('be', 'divya'), idempotencyKey: 'seed-hire-divya' }));

  // Acme — Senior Product Manager (HM Vikram): SLA met in 3 business days; interview, offer accepted
  req('spm', 'vikram', { title: 'Senior Product Manager', department: 'Product', location: 'Bengaluru', workModel: 'hybrid', experienceMin: 7, experienceMax: 12, salaryMin: 3500000, salaryMax: 4800000, openings: 1,
    skills: ['B2B SaaS', 'Product discovery', 'Pricing', 'Stakeholder management'], description: 'Own the roadmap for our AP automation product, working with engineering, design and go-to-market teams.',
    responsibilities: ['Own product discovery and the quarterly roadmap', 'Define success metrics and run experiments', 'Partner with sales on enterprise deals'], assessmentCriteria: 'Product case study + structured competency interview', hiringCriteria: 'B2B SaaS depth; experience with finance workflows preferred', selectionProcess: ['TALHEX screening & case study', 'Panel interview with VP Product', 'Culture conversation', 'Offer'] }, T(bd(9), '11:00'));
  submit('spm', 'vikram', T(bd(9), '11:10'));
  confirm('spm', 'rahul', T(bd(8), '15:00'));
  add('spm', 'arjun', 'rahul', T(bd(8), '16:00'));
  add('spm', 'karan', 'rahul', T(bd(8), '16:05'));
  add('spm', 'ishita', 'rahul', T(bd(8), '16:10'));
  consent('spm', 'arjun', 'rahul', T(bd(8), '17:00'));
  consent('spm', 'karan', 'rahul', T(bd(8), '17:05'));
  screen('spm', 'arjun', 'rahul', T(bd(7), '11:00'));
  screen('spm', 'karan', 'rahul', T(bd(7), '11:30'));
  assess('spm', 'arjun', 'rahul', T(bd(6), '12:00'), pmAssess);
  assess('spm', 'karan', 'rahul', T(bd(6), '12:30'), pmAssess.map((a, i) => ({ ...a, score: i ? 4.5 : 88, result: 'Strong' })));
  recommend('spm', 'arjun', 'rahul', T(bd(6), '16:00'), 'Recommend for interview: strong payments and B2B depth, structured thinker. Probe experience with enterprise pricing.');
  recommend('spm', 'karan', 'rahul', T(bd(6), '16:30'), 'Highly recommended: platform and pricing experience match the brief closely; proven people leadership.');
  shortlist('spm', 'arjun', 'rahul', T(bd(5), '11:00'));
  shortlist('spm', 'karan', 'rahul', T(bd(5), '11:05'));
  respond('spm', 'arjun', T(bd(5), '14:00'));
  respond('spm', 'karan', T(bd(5), '15:00'));
  at(T(bd(4), '10:00'), () => { call('vikram', 'client.feedback', { applicationId: A('spm', 'arjun'), decision: 'interested', comment: 'Payments background is relevant — let’s meet.' }); call('vikram', 'client.feedback', { applicationId: A('spm', 'karan'), decision: 'interested', comment: 'Strong platform experience.' }); });
  at(T(bd(4), '10:30'), () => { call('vikram', 'client.requestInterview', { applicationId: A('spm', 'karan'), slots: [T(bd(3), '15:00'), T(bd(2), '11:00')], mode: 'In person — Bengaluru office', panel: ['Vikram Desai', 'Priya Menon'] }); call('vikram', 'client.requestInterview', { applicationId: A('spm', 'arjun'), slots: [T(fwd(1), '11:00'), T(fwd(2), '15:30')], mode: 'Video call', panel: ['Vikram Desai', 'Ankit Sharma'] }); });
  at(T(bd(4), '16:00'), () => { for (const p of ['karan', 'arjun']) { const iv = svc.h.app(A('spm', p)).interviews[0]; call(p, 'talent.scheduleInterview', { applicationId: A('spm', p), interviewId: iv.id, slot: iv.slots[0] }, 'candidate'); } });
  consent('spm', 'ishita', 'rahul', T(bd(6), '11:00'), { ...ALL_CONSENT, currentEmployer: false });
  screen('spm', 'ishita', 'rahul', T(bd(5), '12:00'));
  at(T(bd(3), '17:00'), () => { const iv = svc.h.app(A('spm', 'karan')).interviews[0]; call('vikram', 'client.interviewFeedback', { applicationId: A('spm', 'karan'), interviewId: iv.id, outcome: 'positive', notes: 'Excellent product sense and pricing depth. Strong yes from the panel.' }); });
  assess('spm', 'ishita', 'rahul', T(bd(3), '12:00'), pmAssess.map((a, i) => ({ ...a, score: i ? 3.9 : 76, result: 'Meets bar' })));
  at(T(bd(2), '12:00'), () => call('priya', 'client.approveOffer', { applicationId: A('spm', 'karan'), designation: 'Senior Product Manager', ctc: 4400000, joiningDate: fwd(12), notes: 'Joining bonus to be discussed by TALHEX.' }));
  recommend('spm', 'ishita', 'rahul', T(bd(2), '15:00'), 'Recommend as a strong growth-focused alternative; relocation and 90-day notice need discussion with the client.');
  at(T(bd(1), '18:00'), () => call('karan', 'talent.respondOffer', { applicationId: A('spm', 'karan'), decision: 'accept' }, 'candidate'));

  // Acme — Growth Marketing Manager: SLA met; blind shortlist pending (Rohan); client rejected Tanvi
  req('gmm', 'priya', { title: 'Growth Marketing Manager', department: 'Marketing', location: 'Bengaluru', workModel: 'hybrid', experienceMin: 5, experienceMax: 9, salaryMin: 2200000, salaryMax: 3000000, openings: 1,
    skills: ['B2B demand generation', 'Marketing automation', 'Analytics'], description: 'Build a predictable B2B pipeline engine across paid, content and lifecycle channels.', assessmentCriteria: 'Campaign plan exercise + analytics test', selectionProcess: ['TALHEX screening & work sample', 'Interview with Head of Marketing', 'Offer'] }, T(bd(5), '10:00'));
  submit('gmm', 'priya', T(bd(5), '10:05'));
  confirm('gmm', 'rahul', T(bd(5), '14:00'));
  for (const p of ['rohan', 'sameer', 'tanvi']) add('gmm', p, 'rahul', T(bd(5), '16:00'));
  consent('gmm', 'rohan', 'rahul', T(bd(4), '11:00'), { ...ALL_CONSENT, currentEmployer: false });
  consent('gmm', 'sameer', 'rahul', T(bd(4), '11:10'));
  consent('gmm', 'tanvi', 'rahul', T(bd(4), '11:20'));
  for (const p of ['rohan', 'sameer', 'tanvi']) screen('gmm', p, 'rahul', T(bd(4), '15:00'));
  for (const p of ['rohan', 'sameer', 'tanvi']) assess('gmm', p, 'rahul', T(bd(3), '12:00'), mktAssess.map((a) => ({ ...a, score: a.score + (p === 'rohan' ? 8 : p === 'sameer' ? 5 : -3) })));
  recommend('gmm', 'rohan', 'rahul', T(bd(3), '16:00'), 'Strong recommendation: built a B2B inbound engine from scratch and manages a small team. Confidential search — current employer withheld at his request.');
  recommend('gmm', 'sameer', 'rahul', T(bd(3), '16:10'), 'Recommend: ABM and attribution depth suited to mid-market SaaS; quick 30-day notice.');
  recommend('gmm', 'tanvi', 'rahul', T(bd(3), '16:20'), 'Consider: strong brand and social background; B2B demand generation is lighter than the brief.');
  for (const p of ['rohan', 'sameer', 'tanvi']) shortlist('gmm', p, 'rahul', T(bd(2), '11:00'));
  respond('gmm', 'sameer', T(bd(2), '15:00'));
  respond('gmm', 'tanvi', T(bd(2), '16:00'));
  at(T(bd(1), '11:00'), () => call('priya', 'client.feedback', { applicationId: A('gmm', 'sameer'), decision: 'interested', comment: 'Good ABM depth — we would like to interview.' }));
  // Pending interview request, so the candidate's slot picker is visible in the talent portal.
  at(T(bd(1), '14:30'), () => call('priya', 'client.requestInterview', { applicationId: A('gmm', 'sameer'), slots: [T(fwd(2), '11:00'), T(fwd(3), '15:30'), T(fwd(4), '10:00')], mode: 'Video call', panel: ['Priya Menon', 'Kavitha Nair'] }));
  at(T(bd(1), '12:00'), () => call('priya', 'client.reject', { applicationId: A('gmm', 'tanvi'), reason: 'Looking for deeper B2B SaaS demand-generation experience.' }));

  // Acme — People Operations Lead: confirmed 4 business days ago, no shortlist yet → at risk
  const polDue = fwd(1);
  const polStart = previousBusinessDays(polDue, 5, cal);
  req('pol', 'priya', { title: 'People Operations Lead', department: 'People', location: 'Bengaluru', workModel: 'onsite', experienceMin: 6, experienceMax: 10, salaryMin: 2200000, salaryMax: 2800000, openings: 1, skills: ['HR operations', 'HRIS', 'Policy'], description: 'Run day-to-day people operations and policy for 350 employees with TALHEX managed HR.' }, T(previousBusinessDays(polStart, 1, cal), '16:00'));
  submit('pol', 'priya', T(previousBusinessDays(polStart, 1, cal), '16:05'));
  confirm('pol', 'rahul', T(polStart, '10:30'));
  at(T(polStart, '10:45'), () => call('ananya', 'hr.setListing', { id: ids.pol, listed: true })); // anonymised listing on the public /talent page
  add('pol', 'neha', 'rahul', T(polStart, '15:00'));
  add('pol', 'meera', 'rahul', T(polStart, '15:30'));
  consent('pol', 'meera', 'rahul', T(addBusinessDays(polStart, 1, cal), '11:00'));
  at(T(addBusinessDays(polStart, 1, cal), '12:00'), () => call('neha', 'talent.giveConsent', { applicationId: A('pol', 'neha'), fields: { ...ALL_CONSENT, salary: false } }, 'candidate'));
  at(T(addBusinessDays(polStart, 1, cal), '14:00'), () => call('rahul', 'hr.moveStage', { applicationId: A('pol', 'neha'), to: 'screening' }));
  screen('pol', 'meera', 'rahul', T(addBusinessDays(polStart, 1, cal), '15:00'), 'fail');
  at(T(addBusinessDays(polStart, 2, cal), '10:00'), () => call('rahul', 'hr.reject', { applicationId: A('pol', 'meera'), reason: 'Profile is HR business partnering rather than operations; referred to a better-matched opening.' }));
  add('pol', 'pooja', 'rahul', T(addBusinessDays(polStart, 2, cal), '16:00'));

  // Acme — Data Analyst (submitted, awaiting confirmation) and Customer Success Lead (draft)
  req('da', 'priya', { title: 'Data Analyst', department: 'Finance', location: 'Bengaluru', workModel: 'hybrid', experienceMin: 2, experienceMax: 5, salaryMin: 1200000, salaryMax: 1800000, skills: ['SQL', 'Power BI', 'Python'], description: 'Build finance and operations dashboards.', openings: 1 }, T(bd(1), '17:30'));
  submit('da', 'priya', T(bd(1), '17:35'));
  req('csl', 'priya', { title: 'Customer Success Lead', department: 'Customer Success', location: 'Bengaluru', workModel: 'hybrid', experienceMin: 6, experienceMax: 10, salaryMin: 2000000, salaryMax: 2600000, openings: 1, description: 'Lead a team of six CSMs for mid-market accounts.' }, T(bd(2), '18:00'));

  // Meridian — Clinical Operations Manager: shortlisted in 2 business days, Classic delivery
  req('com', 'suresh', { title: 'Clinical Operations Manager', department: 'Operations', location: 'Pune', workModel: 'onsite', experienceMin: 8, experienceMax: 14, salaryMin: 2600000, salaryMax: 3400000, openings: 1, skills: ['Clinical operations', 'NABH', 'Team leadership'], description: 'Run operations for three multi-speciality clinics in Pune.', selectionProcess: ['TALHEX screening', 'Panel with Medical Director', 'Site visit', 'Offer'] }, T(bd(6), '10:00'));
  submit('com', 'suresh', T(bd(6), '10:10'));
  confirm('com', 'sneha', T(bd(6), '13:00'));
  for (const p of ['aditya', 'lakshmi']) add('com', p, 'sneha', T(bd(6), '16:00'));
  for (const p of ['aditya', 'lakshmi']) consent('com', p, 'sneha', T(bd(5), '11:00'));
  for (const p of ['aditya', 'lakshmi']) screen('com', p, 'sneha', T(bd(5), '15:00'));
  for (const p of ['aditya', 'lakshmi']) assess('com', p, 'sneha', T(bd(4), '11:00'), [{ name: 'Operations case review', type: 'Case discussion', score: p === 'aditya' ? 86 : 79, maxScore: 100, result: p === 'aditya' ? 'Strong' : 'Meets bar', source: 'TALHEX healthcare operations panel', notes: 'Discharge-flow and staffing scenario.' }]);
  recommend('com', 'aditya', 'sneha', T(bd(4), '14:00'), 'Highly recommended: multi-site clinical operations and two NABH accreditations; 90-day notice is the main constraint.');
  recommend('com', 'lakshmi', 'sneha', T(bd(4), '14:10'), 'Recommend: strong quality-systems background from diagnostics; would need support on in-patient operations.');
  for (const p of ['aditya', 'lakshmi']) shortlist('com', p, 'sneha', T(bd(4), '17:00'));
  at(T(bd(4), '18:00'), () => call('ananya', 'exports.request', { companyId: 'cmp_meridian', scope: { kind: 'requirement', requirementId: ids.com }, destination: 'drive' }));
  respond('com', 'aditya', T(bd(3), '10:00'));
  at(T(bd(2), '11:00'), () => call('suresh', 'client.feedback', { applicationId: A('com', 'aditya'), decision: 'interested', comment: 'Please arrange a panel with our Medical Director.' }));

  // Meridian — HR Business Partner: on track (3 business days left); Meera re-engaged here
  const hrbpStart = previousBusinessDays(fwd(3), 5, cal);
  req('hrbp', 'suresh', { title: 'HR Business Partner', department: 'Human Resources', location: 'Pune', workModel: 'hybrid', experienceMin: 7, experienceMax: 12, salaryMin: 2400000, salaryMax: 3000000, openings: 1, skills: ['HR business partnering', 'Employee relations'], description: 'Partner with clinical leadership on workforce planning and retention.' }, T(previousBusinessDays(hrbpStart, 1, cal), '17:00'));
  submit('hrbp', 'suresh', T(previousBusinessDays(hrbpStart, 1, cal), '17:05'));
  confirm('hrbp', 'sneha', T(hrbpStart, '11:00'));
  at(T(hrbpStart, '11:15'), () => call('ananya', 'hr.setListing', { id: ids.hrbp, listed: true }));
  add('hrbp', 'meera', 'sneha', T(addBusinessDays(hrbpStart, 1, cal), '10:00'));
  consent('hrbp', 'meera', 'sneha', T(addBusinessDays(hrbpStart, 1, cal), '12:00'));
  screen('hrbp', 'meera', 'sneha', T(addBusinessDays(hrbpStart, 1, cal), '16:00'));

  // Meridian — Medical Coder (on hold, SLA paused) and Pharmacist (target missed)
  req('mc', 'suresh', { title: 'Medical Coder', department: 'Revenue Cycle', location: 'Pune', workModel: 'onsite', experienceMin: 2, experienceMax: 5, salaryMin: 600000, salaryMax: 900000, openings: 2, description: 'ICD-10 coding for outpatient services.' }, T(bd(5), '12:00'));
  submit('mc', 'suresh', T(bd(5), '12:05'));
  confirm('mc', 'sneha', T(bd(4), '10:00'));
  at(T(bd(2), '15:00'), () => call('sneha', 'hr.holdRequirement', { id: ids.mc, reason: 'Please confirm the certification requirement (CPC vs CCS) before we shortlist.' }));
  req('ph', 'suresh', { title: 'Clinical Pharmacist', department: 'Pharmacy', location: 'Pune', workModel: 'onsite', experienceMin: 3, experienceMax: 6, salaryMin: 700000, salaryMax: 1000000, openings: 1, description: 'Hospital pharmacy operations and counselling.' }, T(bd(7), '10:00'));
  submit('ph', 'suresh', T(bd(7), '10:05'));
  confirm('ph', 'sneha', T(bd(7), '16:00'));
  add('ph', 'rina', 'sneha', T(bd(3), '12:00'));

  // Brightline — submitted, but service not active (quote pending)
  req('ws', 'neeraj', { title: 'Warehouse Supervisor', department: 'Operations', location: 'Chennai', workModel: 'onsite', experienceMin: 4, experienceMax: 8, salaryMin: 500000, salaryMax: 750000, openings: 2, description: 'Supervise inbound and outbound operations for a 3PL warehouse.' }, T(bd(1), '10:00'));
  submit('ws', 'neeraj', T(bd(1), '10:05'));

  // Support tickets and leave
  at(T(bd(3), '12:00'), () => { ids.t1 = call('priya', 'tickets.create', { subject: 'Update leave policy for 2027', category: 'policy', message: 'We want to add two wellness days from January. Can TALHEX draft the policy update and employee communication?' }).id; });
  at(T(bd(3), '16:00'), () => call('ananya', 'tickets.reply', { id: ids.t1, message: 'Yes — I will share a draft by Wednesday, with a comparison against current entitlements. Do wellness days need manager approval?' }));
  at(T(bd(2), '10:00'), () => { ids.t2 = call('neha', 'tickets.create', { subject: 'Question about next steps', category: 'recruitment', message: 'Hi, could you share what the next stage involves and roughly when I will hear back?' }, 'candidate').id; });
  at(T(bd(2), '14:00'), () => call('rahul', 'tickets.reply', { id: ids.t2, message: 'Thanks Neha — we are completing screening this week. If shortlisted you will see the company details in your portal and can choose whether to proceed.' }));
  at(T(bd(1), '09:30'), () => call('divya', 'tickets.create', { subject: 'Salary certificate for a home loan', category: 'document_request', message: 'Please share a salary certificate addressed to my bank.' }, 'employee'));
  at(T(bd(1), '10:30'), () => call('divya', 'leave.apply', { type: 'casual', from: fwd(6), to: fwd(6), reason: 'Family function' }, 'employee'));

  // Replay chronologically with the clock shifted to each step's time.
  steps.sort((a, b) => a.iso.localeCompare(b.iso) || a.i - b.i);
  try {
    for (const s of steps) { clock.offsetMs = Date.parse(s.iso) - Date.now(); s.fn(); }
  } finally { clock.offsetMs = realOffset; }

  // Post-replay touches that are not API operations
  const nowIso = clock.iso();
  for (const e of db.employments) e.status = e.startDate <= today ? 'active' : 'pending_start';
  for (const t of db.onboardingTasks.filter((x) => x.employmentId === db.employments.find((e) => e.personId === persons.divya.id)?.id)) { t.status = 'done'; t.completedAt = T(addDays(today, -70)); }
  const divyaEmp = db.employments.find((e) => e.personId === persons.divya.id);
  db.leaveBalances.filter((b) => b.employmentId === divyaEmp.id && b.type === 'earned').forEach((b) => { b.used = 2; });
  db.leaveRequests.push({ id: uid('lv'), employmentId: divyaEmp.id, companyId: 'cmp_acme', type: 'earned', from: addDays(today, -30), to: addDays(today, -29), days: 2, reason: 'Travel', status: 'approved', createdAt: T(addDays(today, -40)), decidedBy: users.priya.id, decidedAt: T(addDays(today, -39)), note: '' });
  db.leaveRequests.push({ id: uid('lv'), employmentId: 'emp_acme_1', companyId: 'cmp_acme', type: 'casual', from: fwd(3), to: fwd(4), days: 2, reason: 'Personal work', status: 'pending', createdAt: T(bd(1), '15:00'), decidedBy: null, decidedAt: null, note: '' });
  const pay = { id: 'doc_divya_payslip', ownerType: 'employment', employmentId: divyaEmp.id, companyId: 'cmp_acme', personId: persons.divya.id, kind: 'payslip', category: 'payroll', title: 'Payslip — November 2026 (sample)', filename: 'Payslip November 2026.pdf', mime: 'application/pdf', visibility: 'employee', status: 'approved',
    versions: [{ v: 1, uploadedAt: T(addDays(today, -19)), uploadedBy: users.ananya.id, size: 0, sha256: null, scanStatus: 'clean', generator: { type: 'text', title: 'Payslip — November 2026', subtitle: 'SAMPLE — payroll coordination is planned for Release 3', paragraphs: ['Illustrative payslip layout only. Statutory calculations must be validated with the payroll provider before automation.'] } }], createdAt: T(addDays(today, -19)) };
  db.documents.push(pay);
  db.documents.push({ id: 'doc_divya_appointment', ownerType: 'employment', employmentId: divyaEmp.id, companyId: 'cmp_acme', personId: persons.divya.id, kind: 'letter', category: 'employment', title: 'Appointment Letter', filename: 'Appointment Letter.pdf', mime: 'application/pdf', visibility: 'employee', status: 'approved',
    versions: [{ v: 1, uploadedAt: divyaEmp.createdAt, uploadedBy: users.ananya.id, size: 0, sha256: null, scanStatus: 'clean', generator: { type: 'text', title: 'Appointment Letter — Divya Reddy', subtitle: 'Acme Technologies Pvt. Ltd. (sample)', paragraphs: ['Sample appointment letter generated from an approved TALHEX template. Final templates must be approved by management and advisors.'] } }], createdAt: divyaEmp.createdAt });
  // Older notifications read; keep the last two days unread.
  const cutoff = T(bd(2), '00:00');
  for (const n of db.notifications) if (n.at < cutoff) n.readAt = nowIso;

  return { db, svc, ids, users, persons };
}
