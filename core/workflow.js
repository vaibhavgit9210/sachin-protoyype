// Canonical workflow definitions — the single source of truth for server-side transition checks
// AND every pipeline/status shown in the UI (client, talent, employee and internal views).
//
// Improvement over the handover: Job Requirements and Applications have separate state machines.
// The handover table mixes "Draft / confirmed" (a requirement state) into the application workflow,
// and the dashboard mock-up orders "Interview" before "Shortlisted". Both views are derived from here.

export const REQUIREMENT_STATUS = {
  draft: { label: 'Draft', short: 'Draft', tone: 'neutral', description: 'Being prepared by the client. Not yet sent to TALHEX.' },
  submitted: { label: 'Submitted — awaiting TALHEX confirmation', short: 'Awaiting confirmation', tone: 'info', description: 'TALHEX reviews the brief, assigns a recruiter and confirms the SLA. The SLA clock has not started.' },
  confirmed: { label: 'Confirmed — search in progress', short: 'Active', tone: 'success', description: 'Brief confirmed. The shortlist SLA clock is running.' },
  on_hold: { label: 'On hold — SLA paused', short: 'On hold', tone: 'warning', description: 'Waiting for client input. The SLA clock is paused.' },
  filled: { label: 'Filled', short: 'Filled', tone: 'success', terminal: true, description: 'All openings filled.' },
  closed: { label: 'Closed', short: 'Closed', tone: 'muted', terminal: true, description: 'Closed without further hiring.' },
  cancelled: { label: 'Cancelled', short: 'Cancelled', tone: 'muted', terminal: true, description: 'Cancelled before completion.' },
};
export const ACTIVE_REQUIREMENT_STATUSES = ['submitted', 'confirmed', 'on_hold'];

/** Application stages in canonical order. `group`: pre = before the shortlist gate, shared = visible to the client. */
export const STAGES = [
  { id: 'sourcing', label: 'Sourcing', candidateLabel: 'Under review', group: 'pre', tone: 'neutral', description: 'TALHEX recruiter identifies the candidate and records consent.' },
  { id: 'screening', label: 'Screening', candidateLabel: 'Screening', group: 'pre', tone: 'neutral', description: 'Recruiter screens CV, experience and relevant checks.' },
  { id: 'assessment', label: 'Assessment', candidateLabel: 'Assessment', group: 'pre', tone: 'neutral', description: 'Job-relevant assessments recorded with source and notes. No automated rejection or selection.' },
  { id: 'shortlisted', label: 'Shortlisted', candidateLabel: 'Shortlisted', group: 'shared', tone: 'gold', description: 'Authorised recruiter approved the shortlist. Candidate sees the company; client sees the consented dossier.' },
  { id: 'interview', label: 'Client interview', candidateLabel: 'Interview', group: 'shared', tone: 'slate', description: 'Client reviews the dossier, interviews and gives feedback.' },
  { id: 'offer', label: 'Offer', candidateLabel: 'Offer', group: 'shared', tone: 'slate', description: 'Client authorised the offer; candidate accepts or declines.' },
  { id: 'hired', label: 'Hired', candidateLabel: 'Hired', group: 'done', tone: 'success', terminal: true, description: 'Hire confirmed. One employment record created.' },
  { id: 'rejected', label: 'Not selected', candidateLabel: 'Not selected', group: 'closed', tone: 'muted', terminal: true, description: 'Application closed. Job-specific access revoked.' },
  { id: 'withdrawn', label: 'Withdrawn', candidateLabel: 'Withdrawn', group: 'closed', tone: 'muted', terminal: true, description: 'Candidate withdrew or declined. Job-specific access revoked.' },
  { id: 'closed', label: 'Closed', candidateLabel: 'Closed', group: 'closed', tone: 'muted', terminal: true, description: 'Requirement filled or closed. Job-specific access revoked.' },
];
export const STAGE = Object.fromEntries(STAGES.map((s, i) => [s.id, { ...s, order: i }]));
export const OPEN_STAGES = ['sourcing', 'screening', 'assessment', 'shortlisted', 'interview', 'offer'];
export const PRE_SHORTLIST = ['sourcing', 'screening', 'assessment'];
export const CLIENT_VISIBLE = ['shortlisted', 'interview', 'offer', 'hired'];
export const TERMINAL = ['hired', 'rejected', 'withdrawn', 'closed'];

/** Forward moves (closing moves — rejected/withdrawn/closed — are always allowed from an open stage, subject to role). */
export const NEXT_STAGE = { sourcing: 'screening', screening: 'assessment', assessment: 'shortlisted', shortlisted: 'interview', interview: 'offer', offer: 'hired' };

/**
 * The client-facing pipeline shown on the company overview ("Requirements → Screening → Assessed →
 * Shortlisted → Interview → Offer → Hire"), mapped onto canonical stages. Pre-shortlist columns are
 * aggregate counts only — clients never see candidate identities before the shortlist gate.
 */
export const CLIENT_PIPELINE = [
  { key: 'requirements', label: 'Requirements', stages: [], hint: 'Active requirements' },
  { key: 'screening', label: 'Screening', stages: ['sourcing', 'screening'], aggregateOnly: true },
  { key: 'assessed', label: 'Assessed', stages: ['assessment'], aggregateOnly: true },
  { key: 'shortlisted', label: 'Shortlisted', stages: ['shortlisted'], highlight: true },
  { key: 'interview', label: 'Interview', stages: ['interview'] },
  { key: 'offer', label: 'Offer', stages: ['offer'] },
  { key: 'hired', label: 'Hired', stages: ['hired'] },
];

/** Canonical "How it works" steps used on the website, so marketing copy cannot drift from the workflow. */
export const SERVICE_STEPS = [
  { key: 'submit', title: 'Submit requirement', text: 'Share the role brief in your workspace. TALHEX confirms requirements, recruiter and target shortlist date.', owner: 'You' },
  { key: 'screen', title: 'TALHEX screens', text: 'Our recruiters source, screen and assess candidates against job-relevant criteria.', owner: 'TALHEX' },
  { key: 'review', title: 'Review structured candidates', text: 'Receive consented, structured dossiers — in your workspace, as organised files, or both.', owner: 'You' },
  { key: 'hire', title: 'Hire', text: 'Interview, give feedback and approve the offer. You make the final decision.', owner: 'You + TALHEX' },
  { key: 'manage', title: 'Manage employees', text: 'Onboarding, documents, leave and HR support continue on the same record.', owner: 'TALHEX' },
];

export const OFFER_STATUS = {
  extended: { label: 'Offer extended — awaiting candidate', tone: 'slate' },
  accepted: { label: 'Offer accepted — confirm hire', tone: 'success' },
  declined: { label: 'Offer declined', tone: 'muted' },
};

export const CANDIDATE_DECISION = {
  pending: { label: 'Awaiting candidate confirmation', tone: 'warning' },
  proceed: { label: 'Candidate confirmed interest', tone: 'success' },
  declined: { label: 'Candidate declined', tone: 'muted' },
};

export const CLIENT_FEEDBACK = {
  interested: { label: 'Interested', tone: 'success' },
  hold: { label: 'On hold', tone: 'warning' },
  not_suitable: { label: 'Not suitable', tone: 'muted' },
};

/** Fields the candidate (via the recruiter at sourcing, or later in the talent portal) can consent to share with a client. */
export const CONSENT_FIELDS = [
  { key: 'profile', label: 'Experience & skills summary', required: true, help: 'Needed for any shortlist.' },
  { key: 'assessments', label: 'Assessment results', help: 'Scores and results recorded by TALHEX.' },
  { key: 'cv', label: 'CV document', help: 'Shared only after you confirm interest in the specific company.', identity: true },
  { key: 'contact', label: 'Name & contact details', help: 'Shared only after you confirm interest in the specific company.', identity: true },
  { key: 'currentEmployer', label: 'Current employer', help: 'Often withheld to protect confidentiality.', identity: true },
  { key: 'salary', label: 'Current & expected salary' },
  { key: 'noticePeriod', label: 'Notice period' },
];

export const REQUIREMENT_FIELDS_PUBLIC = ['title', 'function', 'seniority', 'city', 'workModel', 'experienceBand', 'industry'];

export const WORK_MODELS = { onsite: 'On-site', hybrid: 'Hybrid', remote: 'Remote' };
export const DELIVERY = {
  digital: { label: 'Digital workspace', text: 'Structured profiles, pipeline and documents in your TALHEX workspace.' },
  classic: { label: 'Classic', text: 'Organised Drive folders with PDF, Word, Excel or Google files.' },
  hybrid: { label: 'Hybrid', text: 'Workspace plus selected file exports.' },
};

export const SERVICE_STATUS = {
  pending_verification: { label: 'Email verification pending', tone: 'warning' },
  quote_pending: { label: 'Quote pending — service not yet active', tone: 'warning' },
  active: { label: 'Service active', tone: 'success' },
  suspended: { label: 'Suspended', tone: 'danger' },
};

export const TICKET_CATEGORIES = {
  general: 'General HR question', policy: 'Policy question', document_request: 'Document request', leave: 'Leave & attendance', payroll: 'Payroll',
  recruitment: 'Recruitment', grievance: 'Sensitive / confidential', technical: 'Platform help', data_request: 'Personal data request',
};

export function stageLabel(id, audience = 'internal') {
  const s = STAGE[id];
  if (!s) return id;
  return audience === 'candidate' ? s.candidateLabel : s.label;
}
export function isOpen(stage) { return OPEN_STAGES.includes(stage); }
export function isClientVisibleStage(stage) { return CLIENT_VISIBLE.includes(stage); }
