// Shared building blocks for the company portal.
import { Clock, Lock, ShieldCheck } from 'lucide-preact';
import { formatDate, formatLPA, formatShortDate, plural } from '../../../../core/format.js';
import { CLIENT_FEEDBACK } from '../../../../core/workflow.js';
import { useStore } from '../../lib/store.js';
import { Avatar, cx, KV, Pill, SlaBadge } from '../../ui/index.jsx';

export const TICKET_STATUS = {
  open: { label: 'Open', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'slate' },
  awaiting_requester: { label: 'Awaiting your reply', tone: 'warning' },
  resolved: { label: 'Resolved', tone: 'success' },
};
export const EMPLOYEE_STATUS = {
  active: { label: 'Active', tone: 'success' },
  pending_start: { label: 'Joining soon', tone: 'info' },
  notice: { label: 'Serving notice', tone: 'warning' },
  exited: { label: 'Exited', tone: 'muted' },
};
export const LEAVE_STATUS = {
  pending: { label: 'Pending approval', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Declined', tone: 'muted' },
  cancelled: { label: 'Cancelled', tone: 'muted' },
};
export const INTERVIEW_STATUS = {
  requested: { label: 'Awaiting candidate’s slot choice', tone: 'warning' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  completed: { label: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'muted' },
};
export const IV_OUTCOME = { positive: { label: 'Positive', tone: 'success' }, neutral: { label: 'Neutral', tone: 'neutral' }, negative: { label: 'Negative', tone: 'danger' } };
export const DECISION_TONE = { pending: 'warning', proceed: 'success', declined: 'muted' };
export const VISIBILITY = { company: 'Company team', employees: 'All employees', finance: 'Admins & finance', talhex_only: 'TALHEX only' };
export const DOC_CATEGORIES = { policy: 'Policies', guideline: 'Guidelines', contract: 'Contracts & agreements', report: 'Reports', letter: 'Letters', general: 'General' };

const ACTION_TONE = { action: 'plum', neutral: 'neutral', info: 'info', success: 'success', muted: 'muted', warning: 'warning' };

export const canRecruit = (me) => ['company_admin', 'hiring_manager'].includes(me?.active?.role);
export const isAdmin = (me) => me?.active?.role === 'company_admin';

/** Prototype "today" (respects the demo clock) as a Date. */
export const protoNow = (me) => new Date(me?.flags?.now || Date.now());
export const isoDate = (d) => new Date(d).toISOString().slice(0, 10);
/** IST wall-clock "YYYY-MM-DDTHH:mm" → ISO string. */
export const istToIso = (local) => new Date(`${local}:00+05:30`).toISOString();
/** Next N weekdays after `from` (IST-agnostic, good enough for proposals). */
export function nextWeekdays(from, n) {
  const out = [];
  const d = new Date(from);
  while (out.length < n) {
    d.setUTCDate(d.getUTCDate() + 1);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) out.push(isoDate(d));
  }
  return out;
}

/** Candidate name cell: the identity is shown only once it has been released to the client. */
export function CandidateCell({ row, sub = true, subText }) {
  const released = row.identityReleased;
  return <span class="person-cell">
    <Avatar name={row.displayName} size={34} locked={!released} tone={released ? 'plum' : 'muted'} />
    <span class="co-person-text">
      <span class="cell-title">{row.displayName}</span>
      {subText ? <span class="cell-sub">{subText}</span> : sub && <span class="cell-sub">{released ? [row.headline, row.experienceYears != null && `${row.experienceYears} yrs`].filter(Boolean).join(' · ') || '—' : <span class="co-locked-sub"><Lock size={11} aria-hidden="true" />Identity released after the candidate confirms interest</span>}</span>}
    </span>
  </span>;
}

/** Hiring managers cannot confirm hires or authorise offers — those client actions belong to a company admin. */
function useViewerAction(action) {
  const role = useStore((s) => s.me?.active?.role);
  if (action && role === 'hiring_manager' && action.actor === 'client' && /confirm hire/i.test(action.text)) return { ...action, text: 'Offer accepted — a company admin confirms the hire', actor: 'admin' };
  return action;
}

export function NextAction({ action: raw, compact }) {
  const action = useViewerAction(raw);
  if (!action) return <span class="muted">—</span>;
  const mine = action.actor === 'client';
  return <span class={cx('co-next', mine && 'is-mine')}>
    <span class="co-next-dot" aria-hidden="true" />
    <span>{action.text}{action.at ? ` · ${formatShortDate(action.at)}` : ''}</span>
    {!compact && mine && <Pill tone="plum" size="sm" icon={false}>Your action</Pill>}
  </span>;
}

export function WaitingOn({ action: raw }) {
  const action = useViewerAction(raw);
  if (!action) return null;
  const map = { client: ['Your action', 'plum'], admin: ['Company admin', 'slate'], candidate: ['Waiting for candidate', 'warning'], talhex: ['With TALHEX', 'slate'], none: [action.tone === 'success' ? 'Complete' : 'On track', action.tone === 'success' ? 'success' : 'info'] };
  const [label, tone] = map[action.actor] || map.none;
  return <Pill tone={tone} size="sm">{label}</Pill>;
}

export function DecisionPill({ decision }) {
  if (!decision) return null;
  return <Pill tone={DECISION_TONE[decision.status] || 'neutral'} size="sm">{decision.label}</Pill>;
}

export function FeedbackPill({ feedback }) {
  if (!feedback) return null;
  return <Pill tone={CLIENT_FEEDBACK[feedback.decision]?.tone || 'neutral'} size="sm">{feedback.label || CLIENT_FEEDBACK[feedback.decision]?.label}</Pill>;
}

export function ReqStatusPill({ req }) {
  if (req.revisionPending) return <Pill tone="warning" title="A material change was made — TALHEX re-confirms the brief">Revision awaiting re-confirmation</Pill>;
  return <Pill tone={req.statusTone} title={req.statusDescription}>{req.statusLabel}</Pill>;
}

/** Compact SLA cell for tables: badge + target date line. */
export function SlaCell({ sla }) {
  if (!sla) return null;
  const line = sla.delivered ? `Delivered ${formatShortDate(sla.delivered)}${sla.businessDaysTaken != null ? ` · ${plural(Math.max(sla.businessDaysTaken, 1), 'business day')}` : ''}`
    : sla.due ? `Target ${formatShortDate(sla.earliest)}–${formatShortDate(sla.due)}` : sla.detail;
  return <span class="co-sla-cell"><SlaBadge sla={sla} /><span class="cell-sub">{line}</span></span>;
}

/** Full SLA explanation (position detail side card). */
export function SlaDetails({ sla, req }) {
  if (!sla) return null;
  return <div class="stack-sm">
    <div class="row-between"><SlaBadge sla={sla} /><span class="small muted">Target: {sla.target}</span></div>
    <p class="small">{sla.detail}</p>
    {sla.start && <KV cols={2} items={[
      ['Brief confirmed', formatDate(req?.confirmedAt)],
      ['Clock started', formatDate(sla.start)],
      ['Earliest shortlist', formatDate(sla.earliest)],
      ['Target date', formatDate(sla.due)],
      sla.delivered && ['First shortlist', formatDate(sla.delivered)],
      sla.businessDaysTaken != null && ['Business days taken', Math.max(sla.businessDaysTaken, 1)],
      sla.remaining != null && !sla.delivered && ['Business days left', sla.remaining],
      sla.pausedDays > 0 && ['Paused business days', sla.pausedDays],
    ]} />}
    {sla.holidaysInWindow?.length > 0 && <p class="xsmall muted"><Clock size={12} aria-hidden="true" /> Holidays skipped: {sla.holidaysInWindow.map((h) => `${h.name} (${formatShortDate(h.date)})`).join(', ')}</p>}
  </div>;
}

export function Redacted({ reason, label, children }) {
  return <div class="co-redacted">
    <Lock size={15} aria-hidden="true" />
    <div><strong>{label || 'Withheld'}</strong><span>{children || reason}</span></div>
  </div>;
}

export function PrivacyLine({ children }) {
  return <p class="co-privacy"><ShieldCheck size={15} aria-hidden="true" /><span>{children}</span></p>;
}

export const money = (n) => (n == null ? '—' : formatLPA(n));
export const pct = (n) => (n == null ? '—' : `${n}%`);
