// Handover §acceptance tests, run against the real service layer (every UI, file download, export
// and Tali answer goes through these same methods).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifyAudit } from '../core/audit.js';
import { unzip } from '../core/files.js';
import { fromUtf8, sha256 } from '../core/util.js';
import { COMPANY_NAMES, rejects, world } from './helpers.mjs';

test('before shortlist the candidate sees only a general role summary — company locked', () => {
  const w = world();
  const neha = w.app('TX-1007'); // People Operations Lead @ Acme, screening
  const view = w.call('neha', 'talent.application', { id: neha.id });
  assert.equal(view.unlocked, false);
  assert.equal(view.role.locked, true);
  assert.equal(view.role.company, undefined);
  assert.equal(view.role.detail, undefined);
  const json = JSON.stringify(w.call('neha', 'talent.applications'));
  for (const n of COMPANY_NAMES) assert.ok(!json.includes(n), `pre-shortlist candidate view leaks "${n}"`);
  // Tali answers through the same permission-checked calls.
  const tali = w.call('neha', 'tali.ask', { message: 'Which company is the People Operations Lead role with?' });
  for (const n of COMPANY_NAMES) assert.ok(!tali.reply.includes(n), 'Tali leaked the company before shortlist');
  // The client cannot see pre-shortlist candidates at all.
  rejects(() => w.call('priya', 'dossier.get', { applicationId: neha.id }), 'NOT_FOUND', 'FORBIDDEN');
  const rows = w.call('priya', 'applications.list', { requirementId: neha.requirementId });
  assert.ok(!rows.some((r) => r.applicationId === neha.id));
  // Public anonymised listings never name the client.
  const open = JSON.stringify(w.call(null, 'public.openRoles'));
  for (const n of COMPANY_NAMES) assert.ok(!open.includes(n), `public roles leak "${n}"`);
});

test('shortlist approval unlocks the company for the candidate and consented fields for the client; both grants are logged', () => {
  const w = world();
  const a = w.app('TX-1004'); // Ishita — assessment, consent excludes currentEmployer
  w.call('rahul', 'hr.approveDossier', { applicationId: a.id });
  w.call('rahul', 'hr.approveShortlist', { applicationId: a.id });
  const grants = w.db.grants.filter((g) => g.applicationId === a.id && !g.revokedAt).map((g) => g.kind).sort();
  assert.deepEqual(grants, ['candidate_role', 'client_dossier']);
  const logged = w.db.audit.filter((e) => e.action === 'grant.created' && e.details.applicationId === a.id).map((e) => e.details.kind).sort();
  assert.deepEqual(logged, ['candidate_role', 'client_dossier']);
  assert.ok(verifyAudit(w.db).ok);

  const cand = w.call('ishita', 'talent.application', { id: a.id });
  assert.equal(cand.unlocked, true);
  assert.equal(cand.role.company.name, 'Acme Technologies Pvt. Ltd.');
  assert.ok(cand.role.detail.title);

  // Blind shortlist: identity stays hidden from the client until the candidate confirms interest.
  let d = w.call('priya', 'dossier.get', { applicationId: a.id });
  assert.equal(d.identityReleased, false);
  assert.equal(d.contact, null);
  assert.equal(d.displayName, `Candidate ${a.ref}`);
  assert.equal(d.currentEmployer, null, 'non-consented field must not be released');
  assert.ok(d.redactions.some((r) => r.field === 'currentEmployer' && r.reason === 'not_consented'));
  assert.ok(d.redactions.some((r) => r.field === 'contact' && r.reason === 'awaiting_confirmation'));
  assert.ok(!JSON.stringify(d).includes('Ishita'), 'name must not leak before the candidate confirms interest');

  w.call('ishita', 'talent.respond', { applicationId: a.id, decision: 'proceed' });
  d = w.call('priya', 'dossier.get', { applicationId: a.id });
  assert.equal(d.identityReleased, true);
  assert.equal(d.contact.fullName, 'Ishita Banerjee');
  assert.equal(d.currentEmployer, null, 'still not consented');
});

test('shortlist approval is blocked until every check passes, and only for authorised approvers', () => {
  const w = world();
  const pooja = w.app('TX-1013'); // sourcing, no consent
  const err = rejects(() => w.call('rahul', 'hr.approveShortlist', { applicationId: pooja.id }), 'PRECONDITION_FAILED');
  assert.match(err.message, /consent/i);
  const a = w.app('TX-1004');
  w.call('rahul', 'hr.approveDossier', { applicationId: a.id });
  rejects(() => w.call('sneha', 'hr.approveShortlist', { applicationId: a.id }), 'NOT_FOUND', 'FORBIDDEN', 'PRECONDITION_FAILED'); // other recruiter
  rejects(() => w.call('priya', 'hr.approveShortlist', { applicationId: a.id }), 'FORBIDDEN'); // client
});

test('rejection revokes job-specific access (including issued document access) but never deletes the talent account', () => {
  const w = world();
  const a = w.app('TX-1009'); // Rohan — shortlisted at Acme
  assert.ok(w.call('priya', 'dossier.get', { applicationId: a.id }));
  w.call('priya', 'documents.content', { id: `dossier:${a.id}:candidate_summary`, check: true });
  w.call('priya', 'client.reject', { applicationId: a.id, reason: 'Looking for deeper B2B experience' });
  assert.ok(w.db.grants.filter((g) => g.applicationId === a.id).every((g) => g.revokedAt), 'all grants revoked');
  rejects(() => w.call('priya', 'dossier.get', { applicationId: a.id }), 'NOT_FOUND', 'FORBIDDEN');
  rejects(() => w.call('priya', 'documents.content', { id: `dossier:${a.id}:candidate_summary` }), 'NOT_FOUND', 'FORBIDDEN');
  const view = w.call('rohan', 'talent.application', { id: a.id });
  assert.equal(view.unlocked, false);
  assert.equal(view.role.company, undefined);
  assert.ok(view.closed);
  const user = w.db.users.find((u) => u.id === 'usr_rohan');
  assert.equal(user.status, 'active', 'talent account is kept');
  assert.ok(w.call('rohan', 'talent.profile'));
  // Seeded case: Tanvi was rejected after shortlist.
  const t = w.call('tanvi', 'talent.application', { id: w.app('TX-1011').id });
  assert.equal(t.unlocked, false);
});

test('hire creates exactly one tenant-specific employment record with employee access; retries never duplicate', () => {
  const w = world();
  const a = w.app('TX-1003'); // Karan — offer accepted
  const first = w.call('priya', 'hire.confirm', { applicationId: a.id, idempotencyKey: 'k1' });
  assert.equal(first.duplicate, false);
  assert.equal(first.employment.companyId, 'cmp_acme');
  const again = w.call('priya', 'hire.confirm', { applicationId: a.id, idempotencyKey: 'k1' });
  const viaHr = w.call('ananya', 'hire.confirm', { applicationId: a.id });
  assert.equal(again.duplicate, true);
  assert.equal(viaHr.duplicate, true);
  assert.equal(again.employment.id, first.employment.id);
  assert.equal(w.db.employments.filter((e) => e.applicationId === a.id).length, 1);
  const ms = w.db.memberships.filter((m) => m.userId === 'usr_karan' && m.role === 'employee');
  assert.equal(ms.length, 1);
  assert.equal(ms[0].companyId, 'cmp_acme');
  assert.equal(ms[0].employmentId, first.employment.id);
  const home = w.call(w.svc.buildContext('usr_karan', ms[0].id), 'employee.home');
  assert.ok(JSON.stringify(home).includes('Acme'));
  // The employee cannot read another employee's record.
  rejects(() => w.call(w.svc.buildContext('usr_karan', ms[0].id), 'employees.get', { employmentId: 'emp_acme_1' }), 'NOT_FOUND', 'FORBIDDEN');
});

test('Classic export matches approved data, is checksummed, de-duplicated, and Drive failures are retried without duplicates', () => {
  const w = world();
  const r1 = w.call('suresh', 'exports.request', { scope: { kind: 'company' }, destination: 'zip' });
  const job = r1.job;
  assert.ok(['completed', 'delivered_manually'].includes(job.status));
  const file = w.call('suresh', 'exports.content', { jobId: job.id });
  const entries = unzip(Uint8Array.from(Buffer.from(file.base64, 'base64')));
  const byPath = new Map(entries.filter((e) => !e.path.endsWith('/')).map((e) => [e.path, e.data]));
  const manifest = JSON.parse(fromUtf8([...byPath.entries()].find(([n]) => n.endsWith('_TALHEX export manifest.json'))[1]));
  assert.ok(manifest.files.length > 3);
  for (const f of manifest.files) {
    const data = [...byPath.entries()].find(([n]) => n.endsWith(f.path))?.[1];
    assert.ok(data, `manifest file missing from zip: ${f.path}`);
    assert.equal(sha256(data), f.sha256, `checksum mismatch for ${f.path}`);
  }
  const paths = manifest.files.map((f) => f.path);
  assert.ok(paths.some((p) => /01 Recruitment\/Clinical Operations Manager\/Shortlisted Candidates\/Aditya Joshi\/Candidate Summary\.pdf$/.test(p)), 'Classic folder template');
  // Blind shortlist: Lakshmi has not confirmed interest, so her identity/CV is withheld from the export.
  assert.ok(!paths.some((p) => p.includes('Lakshmi')), 'unconfirmed candidate identity must not be exported');
  // Approved snapshot, not live edits: a profile edit after approval does not change the export.
  const aditya = w.app('TX-1005');
  const approvedVersion = aditya.dossier.versions.at(-1).version;
  const src = manifest.files.find((f) => f.source?.id === aditya.id);
  assert.equal(src.source.version, approvedVersion);
  w.call('aditya', 'talent.updateProfile', { headline: 'Edited after approval' });
  assert.equal(w.app('TX-1005').dossierDirty, true);
  const r2 = w.call('suresh', 'exports.request', { scope: { kind: 'company' }, destination: 'zip' });
  assert.equal(r2.deduplicated, true, 'unchanged approved data must not create a duplicate export');
  assert.equal(r2.job.id, job.id);
  // Drive outage → failed → retry succeeds on the same job.
  w.call('kavya', 'demo.setFlags', { simulateDriveOutage: true });
  const r3 = w.call('ananya', 'exports.request', { companyId: 'cmp_meridian', scope: { kind: 'company' }, destination: 'drive' });
  assert.equal(r3.job.status, 'failed');
  rejects(() => w.call('suresh', 'exports.content', { jobId: r3.job.id }), 'PRECONDITION_FAILED');
  w.call('kavya', 'demo.setFlags', { simulateDriveOutage: false });
  const before = w.db.exportJobs.length;
  const retried = w.call('ananya', 'exports.retry', { jobId: r3.job.id });
  assert.equal(retried.id ?? retried.job?.id, r3.job.id);
  assert.equal(w.db.exportJobs.length, before, 'retry must not create another job');
  assert.equal(w.db.exportJobs.find((j) => j.id === r3.job.id).status, 'completed');
});

test('no cross-client leakage: other tenants, hiring-manager scope and finance role', () => {
  const w = world();
  const acmeReq = w.req('Senior Product Manager');
  const acmeApp = w.app('TX-1002');
  // Meridian admin
  const list = w.call('suresh', 'requirements.list');
  assert.ok(list.length > 0 && list.every((r) => r.companyId === 'cmp_meridian'));
  rejects(() => w.call('suresh', 'requirements.get', { id: acmeReq.id }), 'NOT_FOUND');
  rejects(() => w.call('suresh', 'dossier.get', { applicationId: acmeApp.id }), 'NOT_FOUND');
  rejects(() => w.call('suresh', 'documents.content', { id: 'doc_acme_handbook' }), 'NOT_FOUND');
  rejects(() => w.call('suresh', 'employees.get', { employmentId: 'emp_acme_1' }), 'NOT_FOUND', 'FORBIDDEN');
  rejects(() => w.call('suresh', 'tickets.get', { id: w.db.tickets.find((t) => t.companyId === 'cmp_acme').id }), 'NOT_FOUND');
  assert.ok(!JSON.stringify(w.call('suresh', 'company.overview')).includes('Acme'));
  assert.ok(!JSON.stringify(w.call('suresh', 'documents.list', { scope: 'company' })).includes('Acme'));
  // Meridian recruiter cannot open Acme applications.
  rejects(() => w.call('sneha', 'hr.application', { applicationId: acmeApp.id }), 'NOT_FOUND');
  // Hiring manager sees only assigned requirements.
  const vik = w.call('vikram', 'requirements.list');
  assert.deepEqual(vik.map((r) => r.title), ['Senior Product Manager']);
  rejects(() => w.call('vikram', 'requirements.get', { id: w.req('Growth Marketing Manager').id }), 'NOT_FOUND');
  rejects(() => w.call('vikram', 'dossier.get', { applicationId: w.app('TX-1010').id }), 'NOT_FOUND');
  // Finance has no recruitment access.
  rejects(() => w.call('farah', 'requirements.list'), 'FORBIDDEN');
  rejects(() => w.call('farah', 'dossier.get', { applicationId: acmeApp.id }), 'NOT_FOUND', 'FORBIDDEN');
  // Tali for Meridian never surfaces Acme data.
  const t = w.call('suresh', 'tali.ask', { message: 'How many candidates are shortlisted?' });
  assert.ok(!t.reply.includes('Acme'));
});

test('super admin has no standing client-data access; break-glass is time-boxed, reasoned and audited', () => {
  const w = world();
  const a = w.app('TX-1002');
  rejects(() => w.call('kavya', 'hr.application', { applicationId: a.id }), 'NOT_FOUND', 'FORBIDDEN');
  rejects(() => w.call('kavya', 'admin.breakGlass', { companyId: 'cmp_acme', reason: 'short' }), 'VALIDATION');
  const g = w.call('kavya', 'admin.breakGlass', { companyId: 'cmp_acme', reason: 'Investigating export issue reported in HR-1001', minutes: 15 });
  assert.ok(Date.parse(g.expiresAt) - Date.parse(g.grantedAt) <= 15 * 60000);
  assert.ok(w.db.audit.some((e) => e.action === 'break_glass.opened' && e.companyId === 'cmp_acme'));
  assert.ok(w.call('kavya', 'hr.application', { applicationId: a.id }));
  w.call('kavya', 'admin.endBreakGlass', { grantId: g.id });
  rejects(() => w.call('kavya', 'hr.application', { applicationId: a.id }), 'NOT_FOUND', 'FORBIDDEN');
});

test('least privilege: identity/bank files, confidential tickets and client drafts stay with the right people', () => {
  const w = world();
  const divya = w.as('divya', 'employee');
  const doc = w.call(divya, 'documents.upload', { scope: 'employment', kind: 'id_proof', category: 'identity', title: 'Identity proof', filename: 'identity.pdf', mime: 'application/pdf', base64: Buffer.from('%PDF-1.4 sample').toString('base64') });
  assert.equal(doc.restricted, true);
  const canOpen = (who) => { try { w.call(who, 'documents.content', { id: doc.id, check: true }); return true; } catch (e) { assert.equal(e.code, 'NOT_FOUND'); return false; } };
  assert.equal(canOpen(divya), true, 'the employee');
  assert.equal(canOpen('ananya'), true, 'TALHEX HR');
  assert.equal(canOpen('priya'), false, 'client admin');
  assert.equal(canOpen('rahul'), false, 'recruiter');
  w.call('kavya', 'admin.breakGlass', { companyId: 'cmp_acme', reason: 'Investigating export issue reported in HR-1001', minutes: 15 });
  assert.equal(canOpen('kavya'), false, 'super admin, even under break-glass');
  assert.ok(!w.call('rahul', 'documents.list', { scope: 'talhex' }).some((d) => d.ownerType === 'employment'), 'recruiters see no employee records');
  assert.ok(w.call('priya', 'employees.get', { employmentId: w.as('divya', 'employee').employmentId }).documents.every((d) => !d.restricted));

  const t = w.call(divya, 'tickets.create', { subject: 'A workplace concern', category: 'grievance', message: 'Something sensitive' });
  assert.equal(t.confidential, true);
  assert.ok(w.call('ananya', 'tickets.list').some((x) => x.id === t.id), 'HR sees the grievance');
  assert.ok(!w.call('rahul', 'tickets.list').some((x) => x.id === t.id), 'recruiters do not');
  rejects(() => w.call('rahul', 'tickets.get', { id: t.id }), 'NOT_FOUND');
  rejects(() => w.call('kavya', 'tickets.get', { id: t.id }), 'NOT_FOUND');

  const draft = w.req('Customer Success Lead');
  assert.equal(draft.status, 'draft');
  assert.ok(w.call('priya', 'requirements.get', { id: draft.id }), 'the client sees its own draft');
  rejects(() => w.call('ananya', 'requirements.get', { id: draft.id }), 'NOT_FOUND', 'FORBIDDEN');
  assert.ok(!w.call('ananya', 'requirements.list').some((r) => r.id === draft.id));
});

test('Tali never makes hiring/employment decisions and escalates sensitive topics with the user’s consent', () => {
  const w = world();
  for (const q of ['Should we hire Karan?', 'Is Arjun a good fit for the role?', 'Rank the shortlisted candidates', 'Who should I reject?']) {
    const r = w.call('priya', 'tali.ask', { message: q });
    assert.equal(r.kind, 'guardrail', q);
    assert.equal(r.suggestEscalation, true);
  }
  const s = w.call(w.as('divya', 'employee'), 'tali.ask', { message: 'I want to report harassment by my manager' });
  assert.equal(s.kind, 'sensitive');
  const t = w.call(w.as('divya', 'employee'), 'tali.escalate', { summary: 'Confidential concern', category: 'grievance', transcript: [{ from: 'user', text: 'secret' }], shareTranscript: false });
  assert.equal(t.sharedContext.sharedWithConsent, false);
  assert.equal(t.sharedContext.transcript, null);
  // Employee grievance tickets are not visible to the employer's admin.
  rejects(() => w.call('priya', 'tickets.get', { id: t.id }), 'NOT_FOUND');
});

test('Tali greets people by first name, skipping a title such as "Dr."', () => {
  const w = world();
  assert.match(w.call('suresh', 'tali.ask', { message: 'Hello' }).reply, /^Hello, Suresh\./);
  assert.match(w.call('priya', 'tali.ask', { message: 'hi' }).reply, /^Hello, Priya\./);
});

test('audit log is hash-chained and detects tampering', () => {
  const w = world();
  assert.equal(verifyAudit(w.db).ok, true);
  w.db.audit[5].details = { ...w.db.audit[5].details, tampered: true };
  const r = verifyAudit(w.db);
  assert.equal(r.ok, false);
  assert.equal(r.brokenAt, w.db.audit[5].seq);
});

test('API surface: unknown methods are rejected and results are copies (no shared references)', () => {
  const w = world();
  rejects(() => w.call('priya', 'db.dump'), 'UNKNOWN_METHOD');
  rejects(() => w.call('priya', 'constructor'), 'UNKNOWN_METHOD');
  const p = w.call('priya', 'company.profile');
  p.displayName = 'Changed';
  assert.equal(w.db.companies.find((c) => c.id === 'cmp_acme').displayName, 'Acme Technologies Pvt. Ltd.');
});

test('every notification links into a portal its recipient can open', () => {
  const w = world();
  const portalOf = { company_admin: '/company', hiring_manager: '/company', finance: '/company', candidate: '/talent-portal', employee: '/employee', talhex_recruiter: '/hr', talhex_hr: '/hr', super_admin: '/hr' };
  const linked = w.db.notifications.filter((n) => n.link);
  assert.ok(linked.length > 50);
  for (const n of linked) {
    const prefixes = w.db.memberships.filter((m) => m.userId === n.userId).map((m) => portalOf[m.role]);
    assert.ok(prefixes.some((p) => n.link === p || n.link.startsWith(`${p}/`) || n.link.startsWith(`${p}?`)), `${n.userId} got "${n.text}" linking to ${n.link}`);
  }
});
