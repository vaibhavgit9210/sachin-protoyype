import { DEFAULT_SLA_CALENDAR } from './sla.js';

export const DEFAULT_SETTINGS = {
  // Workflow rules (super admin)
  blindShortlist: true, // identity fields + CV released to the client only after the candidate confirms interest in that company
  requireAssessmentOrWaiver: true,
  retentionMonths: 12, // closed applications: personal history retained for N months, then anonymised (to be agreed)
  pricingApproved: false, // website shows "on consultation" until management approves prices
  slaCalendar: DEFAULT_SLA_CALENDAR,
  // Prototype-only switches
  releasePreview: 4,
  annotations: true,
  simulateDriveOutage: false,
};

export const TABLES = ['users', 'persons', 'profiles', 'memberships', 'companies', 'requirements', 'applications', 'documents', 'grants',
  'employments', 'onboardingTasks', 'leaveRequests', 'leaveBalances', 'tickets', 'notifications', 'exportJobs', 'audit', 'enquiries',
  'signups', 'invoices', 'announcements', 'dataRequests'];

export function emptyDb() {
  const db = { schemaVersion: 1, settings: structuredClone(DEFAULT_SETTINGS), counters: {} };
  for (const t of TABLES) db[t] = [];
  return db;
}
