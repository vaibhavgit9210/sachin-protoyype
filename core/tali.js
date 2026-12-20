// Tali — rules-based assistant (Release 4 preview). Design constraints from the handover:
//  * routine navigation, FAQs and approved document lookup only;
//  * must NOT reject, shortlist, assess suitability or make employment/pay decisions;
//  * data access limited to the user's role — Tali retrieves data ONLY through the same
//    permission-checked service methods as the signed-in user (`call`), never the database;
//  * clearly labelled as AI, with a visible route to a human HR professional.

import { firstName } from './format.js';

export const TALI_DISCLAIMER = 'Tali is an AI assistant, not a human HR professional. Decisions are always made by people.';

const DECISION = [
  /\b(should|can|could|would|shall)\s+(i|we)\s+(hire|reject|shortlist|select|fire|terminate|dismiss|promote|demote|pay|offer)\b/,
  /\b(is|are)\s+[\w\s.'-]{1,60}\s+(suitable|a good fit|good fit|right fit|the right person|qualified enough|worth hiring)\b/,
  /\b(rank|score|rate|evaluate|compare and pick|assess)\s+(the\s+|these\s+|my\s+|our\s+)?(candidates?|applicants?|employees?|shortlist)\b/,
  /\b(rank|score|rate|grade|evaluate|assess|compare and pick)\b(\s+[\w-]+){0,3}\s+(candidates?|applicants?|employees?|people|profiles?|shortlist)\b/,
  /\b(shortlist|reject|select|hire|fire)\s+(the\s+|these\s+|some\s+|a\s+|an\s+)?(best|top|right|strongest|weakest)?\s*(candidates?|applicants?|employees?|people)\b/,
  /\bwho\s+(should|do|would)\s+(i|we|you)\s+(hire|pick|choose|select|shortlist|reject)\b/,
  /\b(best|top|strongest|weakest)\s+(candidate|applicant|employee)\b/,
  /\b(how much|what salary|what ctc|what pay|what raise)\s+(should|to|do|would)\b/,
  /\b(approve|reject|decline)\s+(this|the|my)?\s*(offer|leave|candidate|application)\s+for\s+(me|us)\b/,
];
const SENSITIVE = /\b(harass\w*|posh|discriminat\w*|grievance|complain\w*\s+against|bull(y|ying|ied)|abus\w*|threat\w*|unsafe|terminat\w*|dismiss\w*|fired|layoff|laid off|medical|pregnan\w*|maternity|disabilit\w*|mental health|salary dispute|unpaid salary|legal notice|lawsuit|whistle\w*)\b/;

const say = (reply, extra = {}) => ({ reply, kind: 'answer', links: [], sources: [], suggestEscalation: false, disclaimer: TALI_DISCLAIMER, ...extra });
const has = (m, ...words) => words.some((w) => m.includes(w));

export function taliRespond({ ctx, message, call, release = 4 }) {
  const m = String(message || '').toLowerCase().trim();
  const role = ctx?.role || 'visitor';
  if (!m) return say('Ask me about using TALHEX — for example “where are my payslips?” or “how long does a shortlist take?”.');

  if (DECISION.some((re) => re.test(m))) {
    return say('I can’t assess suitability, rank people, or make hiring, rejection, shortlisting, employment or pay decisions. Those are made by people — your TALHEX recruiter and your own team. I can open the information you already have access to, or connect you with a TALHEX HR professional.', {
      kind: 'guardrail', suggestEscalation: true,
      links: role === 'company_admin' || role === 'hiring_manager' ? [{ label: 'Open recruitment', href: '/company/recruitment' }] : [],
    });
  }
  if (SENSITIVE.test(m)) {
    return say('This sounds like a sensitive or confidential matter. It should be handled by a TALHEX HR professional, not an AI assistant, so I won’t go further here. You can talk to a human now — you’ll see exactly what is shared before anything is sent.', { kind: 'sensitive', suggestEscalation: true, priority: 'high', category: 'grievance' });
  }
  if (/^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b/.test(m)) {
    return say(`Hello${ctx?.name ? `, ${firstName(ctx.name)}` : ''}. I’m Tali, TALHEX’s AI assistant. I can help you find your way around, answer common questions and look up approved documents. For decisions or anything sensitive, I’ll connect you with a human HR professional.`);
  }
  if (has(m, 'human', 'real person', 'someone from talhex', 'talk to hr', 'agent', 'call me')) {
    return say('Of course. A TALHEX HR professional can take this over. Choose “Chat with a human” — you’ll confirm what context is shared first.', { kind: 'handoff', suggestEscalation: true });
  }

  // ---------------- role-aware retrieval (always through permission-checked calls)
  if (role === 'candidate') {
    if (has(m, 'which company', 'what company', 'company name', 'who is the client', 'which employer', 'name of the company')) {
      const apps = call('talent.applications');
      const locked = apps.filter((a) => a.role.locked && !a.terminal);
      const unlocked = apps.filter((a) => !a.role.locked && !a.terminal);
      const parts = [];
      if (unlocked.length) parts.push(`Unlocked after shortlist: ${unlocked.map((a) => `${a.role.summary.title} at ${a.role.company?.name}`).join('; ')}.`);
      if (locked.length) parts.push(`For ${locked.map((a) => a.role.summary.title).join(', ')}, the company is shared only if you are shortlisted — I can’t see it either.`);
      return say(parts.join(' ') || 'You have no open applications right now.', { links: [{ label: 'My applications', href: '/talent-portal' }], sources: [{ type: 'applications', title: 'Your applications' }] });
    }
    if (has(m, 'status', 'my application', 'progress', 'update on', 'shortlisted', 'interview')) {
      const apps = call('talent.applications');
      if (!apps.length) return say('You have no applications yet. You can browse open roles or keep your profile up to date so recruiters can find you.', { links: [{ label: 'Open roles', href: '/talent-portal/roles' }] });
      return say(apps.map((a) => `${a.ref} · ${a.role.summary.title}${a.role.locked ? '' : ` at ${a.role.company?.name}`}: ${a.stageLabel}${a.nextStep ? ` — ${a.nextStep}` : ''}`).join('\n'), { links: apps.slice(0, 3).map((a) => ({ label: `Open ${a.ref}`, href: `/talent-portal/applications/${a.id}` })), sources: [{ type: 'applications', title: 'Your applications' }] });
    }
    if (has(m, 'privacy', 'consent', 'delete', 'my data', 'block')) return say('You control what is shared, per application, and can block companies (for example your current employer). You can also download your data or request deletion.', { links: [{ label: 'Privacy & consent', href: '/talent-portal/privacy' }] });
    if (has(m, 'cv', 'resume', 'profile')) return say('Keep your CV and skills current in My profile. Recruiters see updates; clients only see what you consent to share after a shortlist.', { links: [{ label: 'My profile', href: '/talent-portal/profile' }] });
  }

  if (role === 'employee') {
    if (has(m, 'leave balance', 'how many leave', 'leaves left', 'remaining leave', 'leave left', 'balance')) {
      const b = call('leave.balances');
      return say(`Your balances: ${b.map((x) => `${x.label} ${x.total - x.used}/${x.total}`).join(', ')}.`, { links: [{ label: 'Apply for leave', href: '/employee/leave' }], sources: [{ type: 'leave', title: 'Your leave balances' }] });
    }
    if (has(m, 'apply leave', 'take leave', 'day off', 'holiday request', 'leave request')) return say('Go to Leave, choose the type and dates. Your manager or company HR approves it, and you’ll be notified.', { links: [{ label: 'Apply for leave', href: '/employee/leave' }] });
    if (has(m, 'payslip', 'salary slip', 'pay slip')) return release >= 3 ? say('Your payslips are under Payslips.', { links: [{ label: 'Payslips', href: '/employee/payslips' }] })
      : say('Payslips arrive with payroll coordination (Release 3). Until then, request a salary document from HR and it will be shared securely.', { links: [{ label: 'Request a document', href: '/employee/requests' }] });
    if (has(m, 'onboarding', 'checklist', 'joining', 'first day')) {
      const home = call('employee.home');
      return say(`Onboarding: ${home.onboarding.done} of ${home.onboarding.total} tasks complete.${home.onboarding.next[0] ? ` Next: ${home.onboarding.next[0].title}.` : ''}`, { links: [{ label: 'Onboarding checklist', href: '/employee/onboarding' }] });
    }
    if (has(m, 'experience letter', 'salary certificate', 'employment letter', 'address proof', 'letter')) return say('Request letters from HR requests. A TALHEX HR professional prepares and approves them; you’ll get a notification when it’s ready.', { links: [{ label: 'HR requests', href: '/employee/requests' }] });
  }

  if (role === 'company_admin' || role === 'hiring_manager') {
    if (has(m, 'create requirement', 'new requirement', 'new role', 'open a role', 'post a job', 'hire a', 'raise a requirement')) return say('Create a requirement with the role details, salary range, location and assessment criteria, then submit it. TALHEX confirms the brief and recruiter; the 3–5 business-day shortlist target starts on confirmation.', { links: [{ label: 'Create requirement', href: '/company/recruitment/new' }] });
    if (has(m, 'shortlist', 'candidates', 'review', 'dossier')) {
      const o = call('company.overview');
      const n = o.tasks.filter((t) => t.kind === 'candidate').length;
      return say(`You have ${o.metrics.inReview} candidate${o.metrics.inReview === 1 ? '' : 's'} in review and ${n} waiting on your action. I can’t judge suitability, but I can take you to the dossiers.`, { links: [{ label: 'Open recruitment', href: '/company/recruitment' }], sources: [{ type: 'overview', title: 'Your company overview' }] });
    }
    if (has(m, 'sla', 'how long', 'when will', 'shortlist date', 'deadline', 'due')) {
      const reqs = call('requirements.list', { status: 'active' });
      const lines = reqs.filter((r) => r.sla.state !== 'not_started').map((r) => `${r.title}: ${r.sla.label}${r.sla.due ? ` (target ${r.sla.earliest} to ${r.sla.due})` : ''}`);
      return say(`The target is a first structured shortlist in 3–5 business days after TALHEX confirms the brief (not a guaranteed hire).${lines.length ? `\n${lines.join('\n')}` : ''}`, { links: [{ label: 'Recruitment', href: '/company/recruitment' }] });
    }
  }

  if (role === 'company_admin' && has(m, 'export', 'classic', 'drive', 'folder', 'download all', 'files')) {
    return say('Classic delivery builds organised folders (CV, screening report, assessment, interview notes, candidate summary) from approved records. Request an export from Documents; it is delivered to restricted Drive or as a ZIP.', { links: [{ label: 'Documents & exports', href: '/company/documents' }] });
  }

  if (ctx && has(m, 'policy', 'handbook', 'code of conduct', 'leave policy', 'document')) {
    const scope = role === 'employee' ? 'mine' : role === 'candidate' ? null : 'company';
    if (scope) {
      const docs = call('documents.list', { scope }).filter((d) => d.category === 'policy');
      const words = m.split(/\W+/).filter((w) => w.length > 3 && !['policy', 'document', 'where', 'find', 'show'].includes(w));
      const hits = docs.filter((d) => words.some((w) => d.title.toLowerCase().includes(w)));
      const list = (hits.length ? hits : docs).slice(0, 4);
      if (list.length) return say(`Approved documents you can open: ${list.map((d) => d.title).join(', ')}.`, { links: list.map((d) => ({ label: d.title, docId: d.id })), sources: list.map((d) => ({ type: 'document', id: d.id, title: d.title })) });
      return say('I couldn’t find an approved policy document for you. A TALHEX HR professional can help.', { suggestEscalation: true });
    }
  }

  // ---------------- general FAQs (also for website visitors)
  if (has(m, 'sla', 'how long', 'how fast', '3-5', '3–5', 'turnaround')) return say('TALHEX targets a first structured shortlist within 3–5 business days after your role requirements are confirmed. Specialised roles and exceptions are agreed in your SLA. It is a shortlist target, not a guaranteed hire.');
  if (has(m, 'price', 'pricing', 'cost', 'fee')) return say('Pricing is shared on consultation while packages are finalised. Book a consultation and we’ll prepare a quote for your needs.', { links: [{ label: 'Pricing', href: '/pricing' }, { label: 'Book a demo', href: '/contact?intent=demo' }] });
  if (has(m, 'digital', 'classic', 'hybrid', 'delivery')) return say('Choose how you receive work: Digital (structured workspace), Classic (organised Drive folders and PDF/Word/Excel files) or Hybrid (workspace plus selected exports). All come from the same approved records.', { links: [{ label: 'Our platform', href: '/platform' }] });
  if (has(m, 'job', 'apply', 'candidate', 'career', 'opening')) return say('Candidates have a separate talent profile. Create one on the Talent page — company details are shared only if you are shortlisted for a role.', { links: [{ label: 'Talent', href: '/talent' }] });
  if (has(m, 'service', 'what do you do', 'talhex', 'offer')) return say('TALHEX provides human-led recruitment and managed HR — onboarding, documentation, payroll coordination and compliance coordination — delivered digitally, as organised files, or both.', { links: [{ label: 'Solutions', href: '/solutions' }] });
  if (has(m, 'password', 'sign in', 'login', 'log in')) return say('Use Sign in with your work or personal email. If you forgot your password, choose “Forgot password” — we’ll email a link that expires in 30 minutes.', { links: [{ label: 'Sign in', href: '/login' }] });

  return say('I’m not sure about that one. I can help with navigation, common questions and approved documents — or connect you with a TALHEX HR professional.', { kind: 'fallback', suggestEscalation: true });
}
