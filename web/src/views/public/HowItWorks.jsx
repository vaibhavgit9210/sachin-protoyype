import { Bot, CalendarDays, Clock, PauseCircle, RotateCcw, UserRound, Zap } from 'lucide-preact';
import { DEFAULT_SLA_CALENDAR } from '../../../../core/sla.js';
import { REQUIREMENT_STATUS, STAGE } from '../../../../core/workflow.js';
import { Pill } from '../../ui/index.jsx';
import { CheckList, CtaBand, PageHero, Section, SLA_FOOTNOTE, StepsRow } from './shared.jsx';

/** Journey phases, labelled with the canonical requirement statuses and application stages. */
const PHASES = [
  { title: 'Requirement', tags: [REQUIREMENT_STATUS.draft.short, REQUIREMENT_STATUS.submitted.short, REQUIREMENT_STATUS.confirmed.short], text: 'You create a brief (title, description, experience, salary range, location and work model, assessment and hiring criteria). TALHEX reviews it, assigns a recruiter and confirms the target shortlist date. The SLA clock starts only on confirmation.' },
  { title: 'Recruit', tags: [STAGE.sourcing.label, STAGE.screening.label, STAGE.assessment.label], text: 'Recruiters identify candidates and record their consent, screen experience and checks, and run job-relevant assessments. Candidates see their own status and a general role summary only.' },
  { title: 'Shortlist', tags: [STAGE.shortlisted.label], gold: true, text: 'An authorised TALHEX recruiter approves the shortlist after a checklist of stage and consent checks. The candidate gains access to your company and full role details; you receive only the dossier fields they consented to share. Both grants are logged.' },
  { title: 'Selection', tags: [STAGE.interview.label, STAGE.offer.label], text: 'The candidate confirms interest. You review dossiers, compare profiles, give feedback and interview. Your authorised approver approves the offer and the candidate accepts or declines.' },
  { title: 'Hire', tags: [STAGE.hired.label], text: 'On confirmed hire, one company-specific employment record is created and the person is invited to the employee portal. Other open applications for the role are closed and their access revoked.' },
  { title: 'Employee lifecycle', tags: ['Onboarding', 'Documents', 'Leave', 'Helpdesk', 'Offboarding'], text: 'Onboarding checklist, letters and policies, leave and attendance, HR requests and — when you are ready — payroll coordination, performance and offboarding, all on the same record.' },
];

const WHO = [
  ['Sourcing and screening candidates', 'TALHEX recruiter', 'human'],
  ['Assessment scoring and notes', 'TALHEX recruiter', 'human'],
  ['Recommending and approving the shortlist', 'Authorised TALHEX recruiter', 'human'],
  ['Interviews, feedback and the final hiring decision', 'Your team', 'human'],
  ['Offer approval and hire confirmation', 'Your authorised approver', 'human'],
  ['Granting and revoking access at each stage', 'Automated after an authorised action', 'auto'],
  ['SLA tracking, reminders and task lists', 'Automated', 'auto'],
  ['Folder creation, document templates and exports', 'Automated after an authorised trigger', 'auto'],
  ['Employment record and onboarding checklist on hire', 'Automated after hire confirmation', 'auto'],
  ['Routine questions and navigation', 'Tali (AI) — with a route to a human', 'ai'],
];

export function HowItWorks() {
  const cal = DEFAULT_SLA_CALENDAR;
  return <>
    <PageHero eyebrow="How it works" title="From a confirmed brief to a structured shortlist — and every day after">
      <p>People make the decisions. Automation keeps the work organised: reminders, access, documents and records happen at the right moment, after an authorised action.</p>
    </PageHero>
    <Section tone="white" eyebrow="At a glance"><StepsRow /></Section>

    <Section eyebrow="The journey" title="Every stage, in order" tone="ivory">
      <ol class="pub-journey">
        {PHASES.map((p, i) => <li key={p.title} class={p.gold ? 'is-gold' : ''}>
          <span class="pub-journey-num" aria-hidden="true">{i + 1}</span>
          <div class="pub-card pub-journey-card">
            <div class="pub-journey-head"><h2 class="pub-h3">{p.title}</h2><div class="pub-tags">{p.tags.map((t) => <Pill key={t} size="sm" tone={p.gold ? 'gold' : 'neutral'} icon={false}>{t}</Pill>)}</div></div>
            <p>{p.text}</p>
          </div>
        </li>)}
      </ol>
      <p class="pub-footnote">Closing is always available: a rejected, withdrawn or closed application is closed individually, its role-specific access and document links are revoked, and the candidate’s own talent profile is kept.</p>
    </Section>

    <Section eyebrow="Service timer" title="How the shortlist target is measured" tone="white">
      <div class="pub-sla-grid">
        <div class="pub-sla-item"><Clock size={20} aria-hidden="true" /><strong>{cal.targetMinDays}–{cal.targetMaxDays} business days</strong><span>Target for a first structured shortlist after the brief is confirmed.</span></div>
        <div class="pub-sla-item"><CalendarDays size={20} aria-hidden="true" /><strong>Working calendar</strong><span>Monday–Friday, India Standard Time, excluding listed public holidays.</span></div>
        <div class="pub-sla-item"><PauseCircle size={20} aria-hidden="true" /><strong>Paused while waiting</strong><span>If we need your input, the requirement goes on hold and the clock pauses.</span></div>
        <div class="pub-sla-item"><RotateCcw size={20} aria-hidden="true" /><strong>Restarts on material change</strong><span>A materially revised brief is re-confirmed and the target restarts.</span></div>
      </div>
      <p class="pub-footnote">{SLA_FOOTNOTE} The working calendar, holidays and exception rules are agreed with each client before launch.</p>
    </Section>

    <Section eyebrow="Human-led vs automated" title="Who does what" tone="ivory">
      <div class="pub-table-wrap">
        <table class="pub-table">
          <thead><tr><th scope="col">Task</th><th scope="col">Done by</th><th scope="col">Type</th></tr></thead>
          <tbody>{WHO.map(([task, by, kind]) => <tr key={task}>
            <th scope="row">{task}</th><td>{by}</td>
            <td>{kind === 'human' ? <Pill size="sm" tone="plum" icon={UserRound}>Human decision</Pill> : kind === 'auto' ? <Pill size="sm" tone="slate" icon={Zap}>Automated</Pill> : <Pill size="sm" tone="neutral" icon={Bot}>AI assistance</Pill>}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </Section>

    <Section eyebrow="Tali, our AI assistant" title="Helpful for routine questions — never for decisions" tone="white">
      <div class="pub-split is-top">
        <div>
          <h3 class="pub-h4">Tali can</h3>
          <CheckList items={['Help you find your way around the workspace', 'Answer common questions about the service', 'Look up approved documents you already have access to', 'Hand you over to a human, showing exactly what will be shared']} />
        </div>
        <div>
          <h3 class="pub-h4">Tali will never</h3>
          <CheckList tone="no" items={['Shortlist, reject or rank candidates', 'Assess anyone’s suitability', 'Make employment or pay decisions', 'See data your role is not allowed to see']} />
        </div>
      </div>
    </Section>
    <CtaBand />
  </>;
}
