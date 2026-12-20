// Tamper-evident audit log: each entry carries the hash of the previous entry, so editing or
// deleting any historical record breaks verification from that point onward.
import { clock, sha256, stableStringify } from './util.js';

export function appendAudit(db, entry) {
  const prev = db.audit[db.audit.length - 1];
  const rec = {
    seq: (prev?.seq || 0) + 1,
    at: clock.iso(),
    actorUserId: entry.actorUserId ?? null,
    actorName: entry.actorName ?? 'System',
    actorRole: entry.actorRole ?? 'system',
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId ?? null,
    companyId: entry.companyId ?? null,
    details: entry.details ?? {},
    prevHash: prev?.hash || 'GENESIS',
  };
  rec.hash = sha256(stableStringify(rec));
  db.audit.push(rec);
  return rec;
}

export function verifyAudit(db) {
  let prevHash = 'GENESIS';
  for (let i = 0; i < db.audit.length; i++) {
    const { hash, ...rest } = db.audit[i];
    if (rest.prevHash !== prevHash || sha256(stableStringify(rest)) !== hash) {
      return { ok: false, checked: i, total: db.audit.length, brokenAt: rest.seq };
    }
    prevHash = hash;
  }
  return { ok: true, checked: db.audit.length, total: db.audit.length, head: prevHash };
}

/** Human-readable labels for audit actions shown in the UI. */
export const AUDIT_LABELS = {
  'requirement.created': 'Requirement created',
  'requirement.updated': 'Requirement updated',
  'requirement.submitted': 'Requirement submitted',
  'requirement.revised': 'Requirement revised (re-confirmation needed)',
  'requirement.confirmed': 'Brief confirmed — SLA started',
  'requirement.recruiter_assigned': 'Recruiter assigned',
  'requirement.on_hold': 'Requirement on hold — SLA paused',
  'requirement.resumed': 'Requirement resumed — SLA running',
  'requirement.closed': 'Requirement closed',
  'requirement.listing_changed': 'Anonymised listing changed',
  'requirement.hiring_managers': 'Hiring managers assigned',
  'application.created': 'Candidate added to requirement',
  'application.consent_recorded': 'Consent recorded',
  'application.consent_updated': 'Consent updated by candidate',
  'application.screening_recorded': 'Screening outcome recorded',
  'application.assessment_recorded': 'Assessment recorded',
  'application.assessment_waived': 'Assessment waived',
  'application.recommendation': 'Recruiter recommendation saved',
  'application.stage_changed': 'Stage changed',
  'application.dossier_approved': 'Dossier version approved',
  'application.shortlisted': 'Shortlist approved',
  'application.candidate_decision': 'Candidate decision recorded',
  'application.client_feedback': 'Client feedback recorded',
  'application.interview_requested': 'Interview requested',
  'application.interview_scheduled': 'Interview scheduled',
  'application.interview_feedback': 'Interview feedback recorded',
  'application.offer_approved': 'Offer authorised by client',
  'application.offer_response': 'Offer response recorded',
  'application.closed': 'Application closed',
  'grant.created': 'Access granted',
  'grant.revoked': 'Access revoked',
  'employment.created': 'Employment record created',
  'employment.hire_retry_ignored': 'Duplicate hire request ignored (idempotent)',
  'document.uploaded': 'Document uploaded',
  'document.downloaded': 'Document downloaded',
  'document.blocked': 'Document blocked by malware scan',
  'dossier.viewed': 'Dossier viewed',
  'export.requested': 'Export requested',
  'export.completed': 'Export delivered',
  'export.failed': 'Export delivery failed',
  'export.deduplicated': 'Duplicate export request reused existing job',
  'export.manual_delivery': 'Export marked as manually delivered',
  'export.downloaded': 'Export downloaded',
  'company.created': 'Company workspace created',
  'company.activated': 'Service activated',
  'company.updated': 'Company settings updated',
  'member.invited': 'User invited',
  'member.updated': 'User role updated',
  'ticket.created': 'Support ticket created',
  'ticket.escalated_from_tali': 'Escalated from Tali to a human',
  'ticket.updated': 'Ticket updated',
  'onboarding.task_updated': 'Onboarding task updated',
  'leave.requested': 'Leave requested',
  'leave.decided': 'Leave decision recorded',
  'break_glass.opened': 'Break-glass access opened',
  'break_glass.closed': 'Break-glass access closed',
  'settings.updated': 'Workflow settings updated',
  'talent.registered': 'Talent profile created',
  'talent.profile_updated': 'Talent profile updated',
  'talent.data_export': 'Personal data export generated',
  'talent.deletion_requested': 'Deletion request submitted',
  'auth.login': 'Signed in',
  'auth.login_failed': 'Failed sign-in attempt',
};
