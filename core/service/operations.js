import { buildClassicExport, renderCv, renderDossierDocument, renderTextDocument, DOSSIER_DOCS } from '../documents.js';
import { PLANS } from '../features.js';
import { MIME, zip } from '../files.js';
import { assertAuth, isCompany, isTalhex, requireRole } from '../policy.js';
import { addDays, isBusinessDay, localDate } from '../sla.js';
import { taliRespond } from '../tali.js';
import { conflict, EMAIL_RE, forbidden, fromBase64, invalid, notFound, pick, precondition, required, sha256, stableStringify, toBase64, uid, utf8 } from '../util.js';
import { OPEN_STAGES, STAGE, TICKET_CATEGORIES, WORK_MODELS } from '../workflow.js';

export { TICKET_CATEGORIES };
import { LEAVE_TYPES } from './recruitment.js';

const ALLOWED_UPLOADS = { 'application/pdf': 'pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'image/png': 'png', 'image/jpeg': 'jpg' };
const MAX_UPLOAD = 5 * 1024 * 1024;

export function installOperations(api, h) {
  const { db, policy, nowIso } = h;

  // ================================================================ documents
  const lastVer = (d) => d.versions[d.versions.length - 1];
  function versionBytes(doc, ver) {
    if (ver.base64) return fromBase64(ver.base64);
    const g = ver.generator || doc.generator;
    if (g?.type === 'cv') return renderCv(h.person(doc.personId), h.profile(doc.personId) || {});
    if (g?.type === 'text') return renderTextDocument(g);
    return utf8('Empty document');
  }
  h.versionBytes = versionBytes;

  function canAccessDocument(ctx, d) {
    if (!ctx?.role) return false;
    if (isTalhex(ctx)) {
      // Identity/bank files are for TALHEX HR only (not recruiters, not break-glass); recruiters never see employee records.
      if (d.restricted && ctx.role !== 'talhex_hr') return false;
      if (d.ownerType === 'employment' && ctx.role === 'talhex_recruiter') return false;
      if (d.companyId) return policy.talhexCanSeeCompany(ctx, d.companyId);
      return ctx.role !== 'super_admin'; // talent documents: recruiters and HR managers
    }
    if (lastVer(d).scanStatus !== 'clean' || d.status === 'archived') return false;
    if (d.ownerType === 'person') return ['candidate', 'employee'].includes(ctx.role) && d.personId === ctx.personId;
    if (d.ownerType === 'company') {
      if (d.companyId !== ctx.companyId) return false;
      if (ctx.role === 'employee') return d.visibility === 'employees';
      if (ctx.role === 'finance') return ['company', 'employees', 'finance'].includes(d.visibility);
      if (ctx.role === 'hiring_manager') return ['company', 'employees'].includes(d.visibility);
      return ctx.role === 'company_admin' && d.visibility !== 'talhex_only';
    }
    if (d.ownerType === 'employment') {
      const emp = h.byId('employments', d.employmentId);
      if (!emp || !policy.canViewEmployment(ctx, emp)) return false;
      if (ctx.role === 'employee') return d.visibility !== 'company_only';
      if (d.restricted) return false; // identity/bank: the employee and TALHEX HR only, as the portals tell users
      if (ctx.role === 'finance') return d.category === 'payroll';
      if (ctx.role === 'hiring_manager') return d.category === 'employment';
      return true;
    }
    return false;
  }
  h.canAccessDocument = canAccessDocument;

  function docView(d) {
    const v = lastVer(d);
    return { id: d.id, title: d.title, filename: d.filename, mime: d.mime, kind: d.kind, category: d.category, ownerType: d.ownerType, companyId: d.companyId || null, companyName: d.companyId ? h.company(d.companyId)?.displayName : null,
      personId: d.personId || null, personName: d.personId ? h.person(d.personId)?.fullName : null, employmentId: d.employmentId || null, visibility: d.visibility, status: d.status,
      version: v.v, scanStatus: v.scanStatus, size: v.size, updatedAt: v.uploadedAt, uploadedByName: h.userName(v.uploadedBy), createdAt: d.createdAt, restricted: !!d.restricted,
      versions: d.versions.map((x) => ({ v: x.v, uploadedAt: x.uploadedAt, uploadedByName: h.userName(x.uploadedBy), size: x.size, sha256: x.sha256, scanStatus: x.scanStatus })).reverse() };
  }

  api['documents.list'] = (ctx, { scope = 'company', id, q, category } = {}) => {
    assertAuth(ctx);
    let docs;
    if (scope === 'company') {
      const cid = isTalhex(ctx) ? id : ctx.companyId;
      if (!cid) throw invalid('Company required.');
      docs = db.documents.filter((d) => d.ownerType === 'company' && d.companyId === cid);
    } else if (scope === 'employment') docs = db.documents.filter((d) => d.ownerType === 'employment' && d.employmentId === (ctx.role === 'employee' ? ctx.employmentId : id));
    else if (scope === 'mine') {
      if (ctx.role === 'employee') docs = db.documents.filter((d) => (d.ownerType === 'employment' && d.employmentId === ctx.employmentId) || (d.ownerType === 'company' && d.companyId === ctx.companyId && d.visibility === 'employees'));
      else if (ctx.role === 'candidate') docs = db.documents.filter((d) => d.ownerType === 'person' && d.personId === ctx.personId);
      else throw forbidden();
    } else if (scope === 'talhex') { requireRole(ctx, 'talhex_recruiter', 'talhex_hr'); docs = db.documents; }
    else throw invalid('Unknown scope.');
    if (category) docs = docs.filter((d) => d.category === category);
    if (q) { const t = q.toLowerCase(); docs = docs.filter((d) => `${d.title} ${d.filename}`.toLowerCase().includes(t)); }
    return docs.filter((d) => canAccessDocument(ctx, d)).sort((a, b) => lastVer(b).uploadedAt.localeCompare(lastVer(a).uploadedAt)).map(docView);
  };

  /** Returns file bytes after re-checking access. Used by in-app downloads AND signed URLs (the server re-runs this on every download). */
  /** `check: true` runs every permission/scan check without producing bytes or an audit entry (used to issue signed links). */
  api['documents.content'] = (ctx, { id, version, check } = {}) => {
    assertAuth(ctx);
    if (String(id).startsWith('dossier:')) {
      const [, appId, kind] = String(id).split(':');
      if (!DOSSIER_DOCS[kind] || ['candidate', 'employee'].includes(ctx.role)) throw notFound('Document not found.');
      const app = h.getApp(ctx, appId);
      const client = isCompany(ctx);
      if (client && !policy.clientCanSeeApplication(ctx, app)) throw notFound('Document not found.');
      const d = client ? h.buildClientDossier(app) : h.buildTalhexDossier(app);
      const entry = d.documents.find((x) => x.kind === kind);
      if (!entry?.available) throw forbidden(entry?.reason || 'This document is not available.');
      if (check) return { ok: true, filename: `${app.ref} ${DOSSIER_DOCS[kind].filename}` };
      let bytes; let mime;
      if (kind === 'cv') {
        const ref = client ? app.dossier.versions[app.dossier.versions.length - 1].snapshot.cv : d.cv;
        const doc = h.byId('documents', ref.id);
        const ver = doc.versions.find((v) => v.v === ref.version) || lastVer(doc);
        bytes = versionBytes(doc, ver); mime = doc.mime;
      } else { const f = renderDossierDocument(kind, d); bytes = f.bytes; mime = f.mime; }
      h.audit(ctx, 'document.downloaded', 'application', app.id, { document: kind, audience: d.audience }, app.companyId);
      return { filename: `${app.ref} ${DOSSIER_DOCS[kind].filename}`, mime, base64: toBase64(bytes), size: bytes.length };
    }
    const d = h.byId('documents', id);
    if (!d || !canAccessDocument(ctx, d)) throw notFound('Document not found.');
    const ver = version ? d.versions.find((v) => v.v === Number(version)) : lastVer(d);
    if (!ver) throw notFound('Version not found.');
    if (ver.scanStatus === 'infected') { h.audit(ctx, 'document.blocked', 'document', d.id, { version: ver.v }, d.companyId); throw forbidden('This file failed the malware scan and cannot be downloaded.'); }
    if (ver.scanStatus !== 'clean') throw precondition('This file is still being scanned.');
    if (check) return { ok: true, filename: d.filename, mime: d.mime };
    const bytes = versionBytes(d, ver);
    h.audit(ctx, 'document.downloaded', 'document', d.id, { version: ver.v, title: d.title }, d.companyId || null);
    return { filename: d.filename, mime: d.mime, base64: toBase64(bytes), size: bytes.length };
  };

  function scan(bytes) {
    // Simulated malware scan: the EICAR test signature is treated as infected.
    const text = new TextDecoder().decode(bytes.subarray(0, 4096));
    return text.includes('EICAR-STANDARD-ANTIVIRUS-TEST-FILE') ? 'infected' : 'clean';
  }
  function storeDocument(ctx, base, { filename, mime, base64 }) {
    if (!ALLOWED_UPLOADS[mime]) throw invalid('Upload a PDF, Word (.docx), PNG or JPG file.', { fields: ['file'] });
    const bytes = fromBase64(base64 || '');
    if (!bytes.length) throw invalid('The file is empty.');
    if (bytes.length > MAX_UPLOAD) throw invalid('Files must be 5 MB or smaller.');
    const ver = { v: 1, uploadedAt: nowIso(), uploadedBy: ctx.userId, size: bytes.length, sha256: sha256(bytes), scanStatus: scan(bytes), base64 };
    const existing = base.replaceId && h.byId('documents', base.replaceId);
    let d;
    if (existing) { ver.v = lastVer(existing).v + 1; existing.versions.push(ver); existing.filename = filename; existing.mime = mime; d = existing; }
    else { d = { id: uid('doc'), ...base, filename, mime, status: base.status || 'approved', versions: [ver], createdAt: nowIso() }; delete d.replaceId; db.documents.push(d); }
    h.audit(ctx, ver.scanStatus === 'infected' ? 'document.blocked' : 'document.uploaded', 'document', d.id, { title: d.title, version: ver.v, scan: ver.scanStatus }, d.companyId || null);
    return d;
  }
  h.storeDocument = storeDocument;

  api['documents.upload'] = (ctx, { scope, id, kind = 'other', category = 'general', title, filename, mime, base64, visibility, replaceId } = {}) => {
    assertAuth(ctx);
    required({ title, filename, mime, base64 }, ['title', 'filename', 'mime', 'base64']);
    let base;
    if (scope === 'company') {
      const cid = isTalhex(ctx) ? id : ctx.companyId;
      if (isTalhex(ctx)) { requireRole(ctx, 'talhex_hr'); if (!policy.talhexCanSeeCompany(ctx, cid)) throw notFound(); } else requireRole(ctx, 'company_admin');
      base = { ownerType: 'company', companyId: cid, kind, category, title, visibility: ['company', 'employees', 'finance', 'talhex_only'].includes(visibility) ? visibility : 'company' };
    } else if (scope === 'employment') {
      requireRole(ctx, 'talhex_hr', 'company_admin', 'employee');
      const emp = h.byId('employments', ctx.role === 'employee' ? ctx.employmentId : id);
      if (!emp || !policy.canViewEmployment(ctx, emp)) throw notFound();
      base = { ownerType: 'employment', employmentId: emp.id, companyId: emp.companyId, personId: emp.personId, kind, category, title, visibility: visibility || 'employee', restricted: ['identity', 'bank'].includes(category) };
    } else throw invalid('Unknown upload scope.');
    if (replaceId) { const ex = h.byId('documents', replaceId); if (!ex || !canAccessDocument(ctx, ex)) throw notFound(); base.replaceId = replaceId; }
    return docView(storeDocument(ctx, base, { filename, mime, base64 }));
  };

  // ================================================================ Classic / Hybrid exports
  const latestDossier = (app) => app.dossier.versions[app.dossier.versions.length - 1];
  function exportSources(company, scope) {
    const reqs = db.requirements.filter((r) => r.companyId === company.id && (scope.kind !== 'requirement' || r.id === scope.requirementId));
    const recruitment = [];
    for (const r of reqs) {
      const apps = db.applications.filter((a) => a.requirementId === r.id && policy.activeGrant('client_dossier', { applicationId: a.id }));
      if (scope.kind === 'company' && !apps.length) continue;
      recruitment.push({ requirement: r, dossiers: apps.map((a) => {
        const dossier = h.buildClientDossier(a);
        let cv = null;
        if (dossier.documents.find((x) => x.kind === 'cv')?.available) {
          const ref = latestDossier(a).snapshot.cv;
          const doc = h.byId('documents', ref.id);
          const ver = doc.versions.find((v) => v.v === ref.version) || lastVer(doc);
          cv = { id: doc.id, version: ver.v, bytes: versionBytes(doc, ver) };
        }
        return { dossier, cv, app: a };
      }) });
    }
    const includeEmployees = scope.kind === 'company' && PLANS[company.plan]?.modules.includes('employees') && h.release() >= 2;
    const employees = includeEmployees ? db.employments.filter((e) => e.companyId === company.id && e.status !== 'exited').map((e) => ({
      employment: e, person: h.person(e.personId), leave: db.leaveBalances.filter((b) => b.employmentId === e.id),
      documents: db.documents.filter((d) => d.ownerType === 'employment' && d.employmentId === e.id && d.category === 'employment' && lastVer(d).scanStatus === 'clean').map((d) => ({ id: d.id, version: lastVer(d).v, folder: '01 Employment', filename: d.filename, bytes: versionBytes(d, lastVer(d)) })),
    })) : [];
    const policies = scope.kind === 'company' ? db.documents.filter((d) => d.ownerType === 'company' && d.companyId === company.id && d.category === 'policy' && d.status === 'approved' && lastVer(d).scanStatus === 'clean')
      .map((d) => ({ id: d.id, version: lastVer(d).v, filename: d.filename, bytes: versionBytes(d, lastVer(d)) })) : [];
    const fingerprintSources = {
      dossiers: recruitment.flatMap((g) => g.dossiers.map(({ app }) => ({ id: app.id, v: latestDossier(app).version, decision: app.candidateDecision?.status || null, consent: app.consent?.fields,
        iv: app.interviews.map((iv) => `${iv.status}:${iv.feedback.length}`), offer: app.offer?.status || null, stage: app.stage }))),
      employees: employees.map((e) => ({ id: e.employment.id, v: e.employment.version, docs: e.documents.map((d) => `${d.id}@${d.version}`) })),
      policies: policies.map((p) => `${p.id}@${p.version}`),
    };
    return { recruitment, employees, policies, fingerprintSources };
  }

  function exportView(j) {
    return { ...pick(j, ['id', 'ref', 'companyId', 'scope', 'scopeLabel', 'destination', 'status', 'attempts', 'error', 'fileCount', 'size', 'warnings', 'deliveryLog', 'requestedAt', 'deliveredAt', 'location', 'fingerprint']),
      companyName: h.company(j.companyId)?.displayName, requestedByName: h.userName(j.requestedBy), manifest: j.manifest ? { files: j.manifest.files, generatedAt: j.manifest.generatedAt } : null };
  }

  function deliver(ctx, job, company) {
    job.attempts++;
    if (job.destination === 'drive' && db.settings.simulateDriveOutage) {
      job.status = 'failed';
      job.error = 'Google Drive API unavailable (simulated HTTP 503). No files were shared.';
      job.deliveryLog.push({ at: nowIso(), event: 'drive_upload_failed', attempt: job.attempts, detail: job.error });
      h.audit(ctx, 'export.failed', 'export', job.id, { attempt: job.attempts, error: job.error }, company.id);
      h.notify(h.talhexHrUserIds(company.id), `Drive delivery failed for ${company.displayName} (${job.ref}) — retry or deliver manually`, '/hr/exports', 'warning');
      return;
    }
    job.status = 'completed'; job.error = null; job.deliveredAt = nowIso();
    const admins = h.companyUserIds(company.id).map((id) => h.user(id)?.email).filter(Boolean);
    if (job.destination === 'drive') {
      job.location = `Shared drive › TALHEX Clients › ${company.displayName} › ${job.ref}`;
      job.deliveryLog.push({ at: nowIso(), event: 'delivered_to_drive', attempt: job.attempts, detail: `Uploaded ${job.fileCount} files to a restricted shared drive. Access: ${admins.join(', ') || 'company admins'}. Public links disabled.` });
    } else {
      job.location = 'Workspace download (ZIP)';
      job.deliveryLog.push({ at: nowIso(), event: 'package_ready', attempt: job.attempts, detail: `ZIP with ${job.fileCount} files ready for restricted download by authorised users.` });
    }
    h.audit(ctx, 'export.completed', 'export', job.id, { destination: job.destination, files: job.fileCount }, company.id);
    h.notify(h.companyUserIds(company.id), `Your organised files are ready (${job.scopeLabel})`, '/company/documents', 'success');
  }

  api['exports.request'] = (ctx, { scope = { kind: 'company' }, destination = 'zip', companyId } = {}) => {
    requireRole(ctx, 'company_admin', 'talhex_hr');
    const cid = isTalhex(ctx) ? companyId : ctx.companyId;
    const company = h.company(cid);
    if (!company || !policy.canAccessCompany(ctx, cid)) throw notFound('Company not found.');
    if (!['zip', 'drive'].includes(destination)) throw invalid('Choose ZIP or Drive delivery.');
    if (scope.kind === 'requirement') {
      const r = h.req(scope.requirementId);
      if (!r || r.companyId !== cid || !policy.canViewRequirement(ctx, r)) throw notFound('Requirement not found.');
    } else if (scope.kind !== 'company') throw invalid('Unknown export scope.');
    const src = exportSources(company, scope);
    const fingerprint = sha256(stableStringify({ companyId: cid, scope, destination, sources: src.fingerprintSources }));
    const dup = db.exportJobs.find((j) => j.fingerprint === fingerprint && ['completed', 'delivered_manually'].includes(j.status));
    if (dup) {
      h.audit(ctx, 'export.deduplicated', 'export', dup.id, { fingerprint }, cid);
      return { job: exportView(dup), deduplicated: true, message: `No changes since ${dup.ref} — the existing delivery was reused instead of creating a duplicate.` };
    }
    const scopeLabel = scope.kind === 'requirement' ? `Recruitment — ${h.req(scope.requirementId).title}` : 'Full client folder';
    const job = { id: uid('exp'), ref: `EXP-${h.pad(h.next('exp'))}`, companyId: cid, scope, scopeLabel, destination, status: 'running', attempts: 0, fingerprint, requestedBy: ctx.userId, requestedAt: nowIso(), deliveryLog: [], warnings: [] };
    const built = buildClassicExport({ company, scopeLabel, recruitment: src.recruitment, employees: src.employees, policies: src.policies,
      reports: scope.kind === 'company' ? [{ id: 'hiring-summary', filename: 'Hiring Summary.pdf', bytes: hiringSummaryPdf(company) }] : [],
      meta: { ref: job.ref, generatedAt: nowIso(), requestedByName: ctx.name, fingerprint } });
    const bytes = zip(built.entries, h.now());
    Object.assign(job, { manifest: built.manifest, warnings: built.warnings, fileCount: built.manifest.files.length, size: bytes.length, zipBase64: toBase64(bytes) });
    db.exportJobs.push(job);
    h.audit(ctx, 'export.requested', 'export', job.id, { scope: scopeLabel, destination, fingerprint }, cid);
    deliver(ctx, job, company);
    return { job: exportView(job), deduplicated: false };
  };
  function hiringSummaryPdf(company) {
    const reqs = db.requirements.filter((r) => r.companyId === company.id);
    return renderTextDocument({ title: `Hiring Summary — ${company.displayName}`, subtitle: `Generated ${localDate(nowIso())}`,
      bullets: reqs.map((r) => { const s = h.sla(r); return `${r.title} (${r.ref}): ${r.status}; shortlist SLA ${s.label.toLowerCase()}${s.due ? `, target ${s.earliest}–${s.due}` : ''}`; }),
      paragraphs: ['Summary of requirements and shortlist SLA status from TALHEX master records.'], footerText: 'Generated by TALHEX from approved master records.' });
  }
  const jobFor = (ctx, jobId) => {
    const j = h.byId('exportJobs', jobId);
    if (!j || !policy.canAccessCompany(ctx, j.companyId) || !['company_admin', 'talhex_hr'].includes(ctx.role)) throw notFound('Export not found.');
    return j;
  };
  api['exports.list'] = (ctx, { companyId } = {}) => {
    requireRole(ctx, 'company_admin', 'talhex_hr');
    return db.exportJobs.filter((j) => policy.canAccessCompany(ctx, j.companyId) && (!companyId || j.companyId === companyId)).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)).map(exportView);
  };
  api['exports.retry'] = (ctx, { jobId } = {}) => {
    requireRole(ctx, 'talhex_hr', 'company_admin');
    const j = jobFor(ctx, jobId);
    if (j.status !== 'failed') throw precondition('Only failed deliveries can be retried.');
    j.deliveryLog.push({ at: nowIso(), event: 'retry_requested', attempt: j.attempts + 1, detail: `Retry requested by ${ctx.name}` });
    deliver(ctx, j, h.company(j.companyId));
    return exportView(j);
  };
  api['exports.markDelivered'] = (ctx, { jobId, note } = {}) => {
    requireRole(ctx, 'talhex_hr');
    const j = jobFor(ctx, jobId);
    if (j.status !== 'failed') throw precondition('Manual delivery is for failed automated deliveries.');
    if (!note || note.trim().length < 10) throw invalid('Describe how the files were delivered (channel, recipient).', { fields: ['note'] });
    j.status = 'delivered_manually'; j.deliveredAt = nowIso(); j.location = 'Manual delivery';
    j.deliveryLog.push({ at: nowIso(), event: 'manual_delivery', detail: `${note.trim()} — recorded by ${ctx.name}` });
    h.audit(ctx, 'export.manual_delivery', 'export', j.id, { note }, j.companyId);
    return exportView(j);
  };
  api['exports.content'] = (ctx, { jobId, check } = {}) => {
    const j = jobFor(ctx, jobId);
    if (!['completed', 'delivered_manually', 'failed'].includes(j.status)) throw precondition('Export is not ready.');
    if (j.status === 'failed' && !isTalhex(ctx)) throw precondition('Delivery failed — TALHEX HR will retry or deliver manually.');
    if (check) return { ok: true };
    h.audit(ctx, 'export.downloaded', 'export', j.id, {}, j.companyId);
    return { filename: `TALHEX ${h.company(j.companyId).displayName} ${j.ref}.zip`, mime: MIME.zip, base64: j.zipBase64, size: j.size };
  };

  // ================================================================ company overview
  api['company.overview'] = (ctx) => {
    const company = h.requireCompanyCtx(ctx);
    const reqs = ctx.role === 'finance' ? [] : h.visibleRequirements(ctx);
    const reqIds = new Set(reqs.map((r) => r.id));
    const apps = db.applications.filter((a) => reqIds.has(a.requirementId));
    const visible = apps.filter((a) => policy.clientCanSeeApplication(ctx, a));
    const rows = visible.map((a) => h.clientRow(a));
    const upcoming = [];
    for (const a of visible) for (const iv of a.interviews) if (['requested', 'scheduled'].includes(iv.status)) upcoming.push({ applicationId: a.id, requirementId: a.requirementId, displayName: rows.find((r) => r.applicationId === a.id).displayName, requirementTitle: h.req(a.requirementId).title, round: iv.round, status: iv.status, scheduledAt: iv.scheduledAt, mode: iv.mode });
    upcoming.sort((a, b) => (a.scheduledAt || '9').localeCompare(b.scheduledAt || '9'));
    const tasks = [];
    if (company.serviceStatus !== 'active') tasks.push({ kind: 'service', text: 'Accept your TALHEX quote to activate the service', link: '/company/settings', tone: 'warning' });
    for (const r of rows) if (r.nextAction.actor === 'client' && !(ctx.role === 'hiring_manager' && r.stage === 'offer')) tasks.push({ kind: 'candidate', text: `${r.nextAction.text} — ${r.displayName} (${r.requirementTitle})`, link: `/company/recruitment/${r.requirementId}/candidates/${r.applicationId}`, tone: 'action' });
    for (const r of reqs.filter((x) => x.status === 'draft')) tasks.push({ kind: 'requirement', text: `Submit draft requirement “${r.title}”`, link: `/company/recruitment/${r.id}`, tone: 'neutral' });
    for (const r of reqs.filter((x) => x.status === 'on_hold')) tasks.push({ kind: 'requirement', text: `TALHEX is waiting for your input on “${r.title}”`, link: `/company/recruitment/${r.id}`, tone: 'warning' });
    const leaveApprovals = h.release() >= 2 ? pendingLeaveFor(ctx) : [];
    for (const l of leaveApprovals) tasks.push({ kind: 'leave', text: `Approve leave: ${l.employeeName} (${l.days} day${l.days === 1 ? '' : 's'}, ${l.typeLabel})`, link: '/company/leave', tone: 'action' });
    const reminders = [];
    if (h.release() >= 2 && ctx.role === 'company_admin') {
      const pendingCompanyTasks = db.onboardingTasks.filter((t) => t.companyId === company.id && t.owner === 'company' && t.status === 'pending');
      if (pendingCompanyTasks.length) reminders.push({ kind: 'onboarding', text: `${pendingCompanyTasks.length} onboarding task${pendingCompanyTasks.length === 1 ? '' : 's'} for new joiners`, link: '/company/onboarding', due: pendingCompanyTasks.map((t) => t.dueDate).sort()[0] });
      const unack = db.onboardingTasks.filter((t) => t.companyId === company.id && t.category === 'Policies' && t.status === 'pending').length;
      if (unack) reminders.push({ kind: 'policy', text: `${unack} policy acknowledgement${unack === 1 ? '' : 's'} outstanding`, link: '/company/employees' });
    }
    if (h.release() >= 3 && PLANS[company.plan]?.modules.includes('payroll') && ['company_admin', 'finance'].includes(ctx.role)) {
      const d = h.now(); const month = d.toLocaleString('en-GB', { month: 'long', timeZone: 'Asia/Kolkata' });
      reminders.push({ kind: 'payroll', text: `Payroll inputs for ${month} due to TALHEX`, link: '/company/payroll', due: `${localDate(nowIso()).slice(0, 8)}24`, sample: true });
    }
    const docsUpdated = db.documents.filter((d) => d.ownerType === 'company' && d.companyId === company.id && h.canAccessDocument(ctx, d)).sort((a, b) => lastVer(b).uploadedAt.localeCompare(lastVer(a).uploadedAt)).slice(0, 2);
    for (const d of docsUpdated) reminders.push({ kind: 'document', text: `${d.title} — v${lastVer(d).v} available`, link: '/company/documents', docId: d.id });
    return {
      company: { id: company.id, name: company.displayName, plan: company.plan, planName: PLANS[company.plan]?.name, serviceStatus: company.serviceStatus, deliveryPreference: company.deliveryPreference },
      role: ctx.role,
      metrics: {
        openRoles: reqs.filter((r) => ['submitted', 'confirmed', 'on_hold'].includes(r.status)).length,
        inReview: visible.filter((a) => ['shortlisted', 'interview'].includes(a.stage)).length,
        interviews: upcoming.length,
        pendingTasks: tasks.length,
        employees: ctx.role === 'company_admin' || ctx.role === 'finance' ? db.employments.filter((e) => e.companyId === company.id && e.status !== 'exited').length : null,
      },
      pipeline: ctx.role === 'finance' ? [] : h.clientPipeline(reqs, apps),
      upcomingInterviews: upcoming.slice(0, 6),
      tasks: tasks.slice(0, 12),
      reminders,
      recentCandidates: rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6),
      slaSummary: reqs.filter((r) => ['confirmed', 'on_hold', 'submitted'].includes(r.status)).map((r) => ({ id: r.id, title: r.title, sla: h.sla(r), status: r.status })),
    };
  };

  // ================================================================ employees, onboarding, leave
  function companyScope(ctx, companyId) {
    if (isCompany(ctx)) return ctx.companyId;
    requireRole(ctx, 'talhex_hr', 'super_admin');
    if (!policy.talhexCanSeeCompany(ctx, companyId)) throw notFound();
    return companyId;
  }
  function employeeRow(e, ctx) {
    const p = h.person(e.personId);
    const base = { id: e.id, employeeCode: e.employeeCode, name: p.fullName, title: e.title, department: e.department, status: e.status, startDate: e.startDate };
    if (ctx.role === 'finance') return base;
    const tasks = db.onboardingTasks.filter((t) => t.employmentId === e.id);
    return { ...base, email: p.email, managerName: e.managerUserId ? h.userName(e.managerUserId) : null, location: e.location, workModel: WORK_MODELS[e.workModel] || e.workModel, source: e.applicationId ? 'TALHEX recruitment' : 'Managed HR (existing)',
      onboarding: tasks.length ? { done: tasks.filter((t) => t.status === 'done').length, total: tasks.length } : null };
  }
  api['employees.list'] = (ctx, { companyId } = {}) => {
    assertAuth(ctx);
    const cid = companyScope(ctx, companyId);
    return db.employments.filter((e) => e.companyId === cid && policy.canViewEmployment(ctx, e)).sort((a, b) => b.startDate.localeCompare(a.startDate)).map((e) => employeeRow(e, ctx));
  };
  api['employees.get'] = (ctx, { employmentId } = {}) => {
    assertAuth(ctx);
    const e = h.byId('employments', employmentId);
    if (!e || !policy.canViewEmployment(ctx, e)) throw notFound('Employee not found.');
    const p = h.person(e.personId);
    const app = e.applicationId ? h.app(e.applicationId) : null;
    return { ...employeeRow(e, ctx), phone: ['company_admin', 'talhex_hr', 'employee'].includes(ctx.role) ? p.phone : undefined,
      tasks: ctx.role === 'finance' ? [] : db.onboardingTasks.filter((t) => t.employmentId === e.id),
      leaveBalances: ctx.role === 'finance' ? [] : db.leaveBalances.filter((b) => b.employmentId === e.id),
      leaveRequests: ctx.role === 'finance' ? [] : db.leaveRequests.filter((l) => l.employmentId === e.id).map(leaveView),
      documents: db.documents.filter((d) => d.ownerType === 'employment' && d.employmentId === e.id && canAccessDocument(ctx, d)).map(docView),
      recruitment: app && isCompany(ctx) && policy.clientCanSeeApplication(ctx, app) ? { applicationId: app.id, requirementId: app.requirementId, ref: app.ref } : null };
  };

  api['onboarding.tasks'] = (ctx, { employmentId } = {}) => {
    assertAuth(ctx);
    if (ctx.role === 'employee') return db.onboardingTasks.filter((t) => t.employmentId === ctx.employmentId);
    if (employmentId) {
      const e = h.byId('employments', employmentId);
      if (!e || !policy.canViewEmployment(ctx, e) || ctx.role === 'finance') throw notFound();
      return db.onboardingTasks.filter((t) => t.employmentId === e.id);
    }
    const cid = companyScope(ctx);
    requireRole(ctx, 'company_admin', 'talhex_hr');
    return db.employments.filter((e) => e.companyId === cid && db.onboardingTasks.some((t) => t.employmentId === e.id)).map((e) => ({ employment: employeeRow(e, ctx), tasks: db.onboardingTasks.filter((t) => t.employmentId === e.id) }));
  };
  api['onboarding.updateTask'] = (ctx, { taskId, status } = {}) => {
    assertAuth(ctx);
    const t = h.byId('onboardingTasks', taskId);
    const e = t && h.byId('employments', t.employmentId);
    if (!t || !e || !policy.canViewEmployment(ctx, e)) throw notFound('Task not found.');
    const allowed = (t.owner === 'employee' && ctx.role === 'employee') || (t.owner === 'company' && ctx.role === 'company_admin') || (t.owner === 'talhex' && ctx.role === 'talhex_hr');
    if (!allowed) throw forbidden(`This task is owned by ${t.owner === 'talhex' ? 'TALHEX HR' : t.owner === 'company' ? 'the company' : 'the employee'}.`);
    if (!['pending', 'done'].includes(status)) throw invalid('Invalid status.');
    t.status = status; t.completedAt = status === 'done' ? nowIso() : null; t.completedBy = status === 'done' ? ctx.userId : null;
    h.audit(ctx, 'onboarding.task_updated', 'employment', e.id, { task: t.title, status }, e.companyId);
    return t;
  };

  function leaveView(l) {
    const e = h.byId('employments', l.employmentId);
    return { ...l, typeLabel: LEAVE_TYPES[l.type]?.label || l.type, employeeName: h.person(e.personId)?.fullName, employeeCode: e.employeeCode, decidedByName: l.decidedBy ? h.userName(l.decidedBy) : null };
  }
  function pendingLeaveFor(ctx) {
    return db.leaveRequests.filter((l) => l.status === 'pending' && l.companyId === ctx.companyId && (ctx.role === 'company_admin' || (ctx.role === 'hiring_manager' && h.byId('employments', l.employmentId)?.managerUserId === ctx.userId))).map(leaveView);
  }
  api['leave.balances'] = (ctx, { employmentId } = {}) => {
    assertAuth(ctx);
    const eid = ctx.role === 'employee' ? ctx.employmentId : employmentId;
    const e = h.byId('employments', eid);
    if (!e || !policy.canViewEmployment(ctx, e) || ctx.role === 'finance') throw notFound();
    return db.leaveBalances.filter((b) => b.employmentId === e.id);
  };
  api['leave.list'] = (ctx, { status } = {}) => {
    assertAuth(ctx);
    let rows;
    if (ctx.role === 'employee') rows = db.leaveRequests.filter((l) => l.employmentId === ctx.employmentId);
    else if (ctx.role === 'company_admin') rows = db.leaveRequests.filter((l) => l.companyId === ctx.companyId);
    else if (ctx.role === 'hiring_manager') rows = db.leaveRequests.filter((l) => l.companyId === ctx.companyId && h.byId('employments', l.employmentId)?.managerUserId === ctx.userId);
    else throw forbidden();
    if (status) rows = rows.filter((l) => l.status === status);
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(leaveView);
  };
  api['leave.apply'] = (ctx, { type, from, to, reason } = {}) => {
    requireRole(ctx, 'employee');
    const e = h.byId('employments', ctx.employmentId);
    if (!LEAVE_TYPES[type]) throw invalid('Choose a leave type.', { fields: ['type'] });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(to || '')) throw invalid('Choose start and end dates.', { fields: ['from', 'to'] });
    if (to < from) throw invalid('End date must be on or after the start date.', { fields: ['to'] });
    let days = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) if (isBusinessDay(d, db.settings.slaCalendar)) days++;
    if (!days) throw invalid('The selected dates are weekends or holidays.');
    const bal = db.leaveBalances.find((b) => b.employmentId === e.id && b.type === type);
    if (bal && bal.total - bal.used < days) throw precondition(`Not enough ${bal.label.toLowerCase()} (${bal.total - bal.used} day(s) left).`);
    if (db.leaveRequests.some((l) => l.employmentId === e.id && ['pending', 'approved'].includes(l.status) && !(to < l.from || from > l.to))) throw conflict('You already have leave on some of these dates.');
    const l = { id: uid('lv'), employmentId: e.id, companyId: e.companyId, type, from, to, days, reason: reason || '', status: 'pending', createdAt: nowIso(), decidedBy: null, decidedAt: null, note: '' };
    db.leaveRequests.push(l);
    h.audit(ctx, 'leave.requested', 'leave', l.id, { type, days }, e.companyId);
    h.notify(e.managerUserId ? [e.managerUserId] : h.companyUserIds(e.companyId), `${ctx.name} requested ${days} day(s) of ${LEAVE_TYPES[type].label.toLowerCase()}`, '/company/leave', 'action');
    return leaveView(l);
  };
  api['leave.decide'] = (ctx, { id, decision, note } = {}) => {
    requireRole(ctx, 'company_admin', 'hiring_manager');
    const l = h.byId('leaveRequests', id);
    const e = l && h.byId('employments', l.employmentId);
    if (!l || l.companyId !== ctx.companyId || (ctx.role === 'hiring_manager' && e.managerUserId !== ctx.userId)) throw notFound('Leave request not found.');
    if (l.status !== 'pending') throw precondition('This request has already been decided.');
    if (!['approved', 'rejected'].includes(decision)) throw invalid('Approve or reject.');
    l.status = decision; l.decidedBy = ctx.userId; l.decidedAt = nowIso(); l.note = note || '';
    if (decision === 'approved') { const b = db.leaveBalances.find((x) => x.employmentId === e.id && x.type === l.type); if (b) b.used += l.days; }
    h.audit(ctx, 'leave.decided', 'leave', l.id, { decision }, l.companyId);
    h.notify(e.userId, `Your leave request (${l.from} to ${l.to}) was ${decision}`, '/employee/leave', decision === 'approved' ? 'success' : 'info');
    return leaveView(l);
  };

  // ================================================================ employee portal
  function myEmployment(ctx) {
    requireRole(ctx, 'employee');
    const e = h.byId('employments', ctx.employmentId);
    if (!e || e.userId !== ctx.userId) throw notFound();
    return e;
  }
  api['employee.home'] = (ctx) => {
    const e = myEmployment(ctx);
    const company = h.company(e.companyId);
    const tasks = db.onboardingTasks.filter((t) => t.employmentId === e.id);
    const mine = tasks.filter((t) => t.owner === 'employee');
    const payslips = db.documents.filter((d) => d.ownerType === 'employment' && d.employmentId === e.id && d.category === 'payroll').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const policies = db.documents.filter((d) => d.ownerType === 'company' && d.companyId === e.companyId && d.visibility === 'employees' && d.category === 'policy');
    return {
      employment: { ...h.employmentView(e), companyName: company.displayName },
      onboarding: { done: tasks.filter((t) => t.status === 'done').length, total: tasks.length, mineDone: mine.filter((t) => t.status === 'done').length, mineTotal: mine.length, next: mine.filter((t) => t.status === 'pending').sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 3) },
      leaveBalances: db.leaveBalances.filter((b) => b.employmentId === e.id),
      latestPayslip: h.release() >= 3 && payslips[0] ? docView(payslips[0]) : null,
      payslipsAvailable: h.release() >= 3,
      pending: [
        ...db.leaveRequests.filter((l) => l.employmentId === e.id && l.status === 'pending').map((l) => ({ kind: 'leave', text: `Leave ${l.from} → ${l.to} awaiting approval`, link: '/employee/leave' })),
        ...db.tickets.filter((t) => t.requesterUserId === ctx.userId && t.requesterRole === 'employee' && ['open', 'in_progress', 'awaiting_requester'].includes(t.status)).map((t) => ({ kind: 'ticket', text: `${t.ref}: ${t.subject} (${t.status.replace('_', ' ')})`, link: `/employee/requests` })),
      ],
      announcements: db.announcements.filter((a) => a.companyId === e.companyId).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4),
      policies: policies.map((d) => {
        // A policy needs acknowledgement when the employee's onboarding has an "Acknowledge <policy>" task for it.
        const task = tasks.find((t) => t.category === 'Policies' && t.title.toLowerCase().startsWith('acknowledge ') && d.title.toLowerCase().startsWith(t.title.slice(12).toLowerCase()));
        return { ...docView(d), requiresAck: !!task, acknowledged: task?.status === 'done' };
      }),
    };
  };
  api['employee.profile'] = (ctx) => {
    const e = myEmployment(ctx);
    const p = h.person(e.personId);
    return { employment: h.employmentView(e), person: pick(p, ['fullName', 'email', 'phone', 'city', 'emergencyContact']) };
  };
  api['employee.updateProfile'] = (ctx, args = {}) => {
    const e = myEmployment(ctx);
    const p = h.person(e.personId);
    Object.assign(p, pick(args, ['phone', 'city', 'emergencyContact']));
    h.audit(ctx, 'talent.profile_updated', 'person', p.id, { fields: Object.keys(pick(args, ['phone', 'city', 'emergencyContact'])) }, e.companyId);
    return api['employee.profile'](ctx);
  };
  api['employee.requestDocument'] = (ctx, { type, note } = {}) => {
    myEmployment(ctx);
    if (!type) throw invalid('Choose the document you need.', { fields: ['type'] });
    return api['tickets.create'](ctx, { subject: `Document request: ${type}`, category: 'document_request', message: note || `Please provide: ${type}` });
  };

  // ================================================================ support tickets (human HR)
  function ticketVisible(ctx, t) {
    if (isTalhex(ctx)) {
      if (ctx.role === 'super_admin') return !t.confidential && !!(t.companyId && policy.breakGlass(ctx, t.companyId));
      if (t.ownerUserId === ctx.userId) return true;
      if (t.confidential && ctx.role !== 'talhex_hr') return false; // grievances / data requests stay with HR
      return !t.companyId || policy.talhexCanSeeCompany(ctx, t.companyId);
    }
    if (ctx.role === 'company_admin') return t.companyId === ctx.companyId && ['company_admin', 'hiring_manager', 'finance'].includes(t.requesterRole);
    return t.requesterUserId === ctx.userId && t.requesterRole === ctx.role;
  }
  function ticketView(t, ctx) {
    return { ...t, categoryLabel: TICKET_CATEGORIES[t.category] || t.category, requesterName: h.userName(t.requesterUserId), ownerName: t.ownerUserId ? h.userName(t.ownerUserId) : 'Unassigned',
      companyName: t.companyId ? h.company(t.companyId)?.displayName : null, messages: t.messages.filter((m) => !m.internal || isTalhex(ctx)) };
  }
  const defaultOwner = (companyId) => h.talhexHrUserIds(companyId)[0] || db.memberships.find((m) => m.role === 'talhex_hr' && m.status === 'active')?.userId || null;
  api['tickets.list'] = (ctx, { status } = {}) => {
    assertAuth(ctx);
    return db.tickets.filter((t) => ticketVisible(ctx, t) && (!status || t.status === status)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((t) => ticketView(t, ctx));
  };
  api['tickets.get'] = (ctx, { id } = {}) => {
    assertAuth(ctx);
    const t = h.byId('tickets', id);
    if (!t || !ticketVisible(ctx, t)) throw notFound('Ticket not found.');
    return ticketView(t, ctx);
  };
  api['tickets.create'] = (ctx, { subject, category = 'general', message, sharedContext, viaTali = false, priority } = {}) => {
    assertAuth(ctx);
    if (isTalhex(ctx)) throw forbidden('TALHEX staff reply to tickets rather than raising them here.');
    required({ subject, message }, ['subject', 'message']);
    const sensitive = category === 'grievance' || category === 'data_request';
    const t = { id: uid('tkt'), ref: `HR-${1000 + h.next('ticket')}`, companyId: ['candidate'].includes(ctx.role) ? null : ctx.companyId, personId: ctx.personId || null, requesterUserId: ctx.userId, requesterRole: ctx.role,
      subject: subject.trim(), category: TICKET_CATEGORIES[category] ? category : 'general', status: 'open', priority: priority || (sensitive ? 'high' : 'normal'), ownerUserId: defaultOwner(ctx.companyId),
      confidential: sensitive, escalatedFromTali: !!viaTali, sharedContext: sharedContext || null,
      messages: [{ id: uid('msg'), from: 'requester', by: ctx.userId, byName: ctx.name, text: message.trim(), at: nowIso() }], createdAt: nowIso(), updatedAt: nowIso() };
    db.tickets.push(t);
    h.audit(ctx, viaTali ? 'ticket.escalated_from_tali' : 'ticket.created', 'ticket', t.id, { category: t.category, priority: t.priority }, t.companyId);
    h.notify(t.ownerUserId, `${t.priority === 'high' ? '[High] ' : ''}New ${TICKET_CATEGORIES[t.category].toLowerCase()} ticket ${t.ref} from ${ctx.name}`, `/hr/support/${t.id}`, 'action');
    return ticketView(t, ctx);
  };
  api['tickets.reply'] = (ctx, { id, message, internal = false } = {}) => {
    assertAuth(ctx);
    const t = h.byId('tickets', id);
    if (!t || !ticketVisible(ctx, t)) throw notFound('Ticket not found.');
    if (!message?.trim()) throw invalid('Write a message.');
    if (t.status === 'resolved' && !isTalhex(ctx)) t.status = 'open';
    const staff = isTalhex(ctx);
    t.messages.push({ id: uid('msg'), from: staff ? 'talhex' : 'requester', by: ctx.userId, byName: ctx.name, text: message.trim(), at: nowIso(), internal: staff && !!internal });
    if (staff && !internal && t.status === 'open') t.status = 'in_progress';
    t.updatedAt = nowIso();
    if (staff && !internal) h.notify(t.requesterUserId, `TALHEX HR replied to ${t.ref}`, t.requesterRole === 'employee' ? '/employee/requests' : t.requesterRole === 'candidate' ? '/talent-portal/messages' : '/company/helpdesk');
    if (!staff) h.notify(t.ownerUserId, `${ctx.name} replied to ${t.ref}`, `/hr/support/${t.id}`);
    return ticketView(t, ctx);
  };
  api['tickets.update'] = (ctx, { id, status, ownerUserId, priority } = {}) => {
    requireRole(ctx, 'talhex_hr', 'talhex_recruiter');
    const t = h.byId('tickets', id);
    if (!t || !ticketVisible(ctx, t)) throw notFound('Ticket not found.');
    const before = pick(t, ['status', 'ownerUserId', 'priority']);
    if (status) { if (!['open', 'in_progress', 'awaiting_requester', 'resolved'].includes(status)) throw invalid('Invalid status.'); t.status = status; }
    if (ownerUserId) t.ownerUserId = ownerUserId;
    if (priority) t.priority = priority;
    t.updatedAt = nowIso();
    h.audit(ctx, 'ticket.updated', 'ticket', t.id, { before, after: pick(t, ['status', 'ownerUserId', 'priority']) }, t.companyId);
    if (status === 'resolved') h.notify(t.requesterUserId, `${t.ref} was resolved by TALHEX HR`, t.requesterRole === 'employee' ? '/employee/requests' : t.requesterRole === 'candidate' ? '/talent-portal/messages' : '/company/helpdesk');
    return ticketView(t, ctx);
  };

  // ================================================================ Tali (AI assistant preview)
  api['tali.ask'] = (ctx, { message } = {}) => {
    if (h.release() < 4) return { reply: 'Tali is planned for Release 4. Use “Chat with a human” for help today.', kind: 'unavailable', links: [], sources: [], suggestEscalation: true };
    const call = (method, args) => h.call(method, ctx, args);
    return taliRespond({ ctx, message, call, release: h.release() });
  };
  api['tali.escalate'] = (ctx, { transcript = [], page, shareTranscript = true, summary, category, priority } = {}) => {
    assertAuth(ctx);
    const text = summary?.trim() || transcript.filter((m) => m.from === 'user').map((m) => m.text).slice(-1)[0] || 'Help requested via Tali';
    return api['tickets.create'](ctx, { subject: text.length > 70 ? `${text.slice(0, 67)}…` : text, category: category || 'general', priority, message: text, viaTali: true,
      sharedContext: { page: page || null, transcript: shareTranscript ? transcript.slice(-10) : null, sharedWithConsent: !!shareTranscript, at: nowIso() } });
  };

  // ================================================================ reports
  api['reports.summary'] = (ctx) => {
    assertAuth(ctx);
    if (isCompany(ctx)) {
      const company = h.company(ctx.companyId);
      const reqs = ctx.role === 'finance' ? [] : h.visibleRequirements(ctx);
      const apps = db.applications.filter((a) => reqs.some((r) => r.id === a.requirementId));
      const slaRows = reqs.filter((r) => r.confirmedAt).map((r) => ({ id: r.id, title: r.title, ref: r.ref, status: r.status, sla: h.sla(r) }));
      const decided = slaRows.filter((r) => ['met', 'missed'].includes(r.sla.state));
      const emps = db.employments.filter((e) => e.companyId === company.id && e.status !== 'exited');
      const byDept = {};
      for (const e of emps) byDept[e.department || 'Other'] = (byDept[e.department || 'Other'] || 0) + 1;
      return {
        audience: 'company', funnel: h.clientPipeline(reqs, apps), sla: slaRows,
        slaMetRate: decided.length ? Math.round((decided.filter((r) => r.sla.state === 'met').length / decided.length) * 100) : null,
        avgBusinessDaysToShortlist: decided.length ? +(decided.reduce((n, r) => n + (r.sla.businessDaysTaken || 0), 0) / decided.length).toFixed(1) : null,
        hires: apps.filter((a) => a.stage === 'hired').length,
        headcount: ctx.role === 'hiring_manager' ? null : { total: emps.length, byDepartment: Object.entries(byDept).map(([department, count]) => ({ department, count })).sort((a, b) => b.count - a.count) },
        leave: ctx.role === 'company_admin' ? { pending: db.leaveRequests.filter((l) => l.companyId === company.id && l.status === 'pending').length, approvedDays: db.leaveRequests.filter((l) => l.companyId === company.id && l.status === 'approved').reduce((n, l) => n + l.days, 0) } : null,
        tickets: ctx.role === 'company_admin' ? { open: db.tickets.filter((t) => t.companyId === company.id && t.status !== 'resolved' && ['company_admin', 'hiring_manager', 'finance'].includes(t.requesterRole)).length } : null,
      };
    }
    requireRole(ctx, 'talhex_hr', 'talhex_recruiter', 'super_admin');
    const companies = db.companies.filter((c) => policy.talhexCanSeeCompany(ctx, c.id));
    return {
      audience: 'talhex',
      byCompany: companies.map((c) => {
        const reqs = db.requirements.filter((r) => r.companyId === c.id && r.confirmedAt);
        const decided = reqs.map((r) => h.sla(r)).filter((s) => ['met', 'missed'].includes(s.state));
        return { companyId: c.id, name: c.displayName, activeRequirements: reqs.filter((r) => ['confirmed', 'on_hold'].includes(r.status)).length, slaMetRate: decided.length ? Math.round((decided.filter((s) => s.state === 'met').length / decided.length) * 100) : null,
          openApplications: db.applications.filter((a) => a.companyId === c.id && OPEN_STAGES.includes(a.stage)).length, hires: db.applications.filter((a) => a.companyId === c.id && a.stage === 'hired').length };
      }),
      recruiters: db.memberships.filter((m) => m.role === 'talhex_recruiter' && m.status === 'active').map((m) => ({ name: h.userName(m.userId),
        openApplications: db.applications.filter((a) => a.recruiterUserId === m.userId && OPEN_STAGES.includes(a.stage)).length,
        shortlistedThisMonth: db.applications.filter((a) => a.recruiterUserId === m.userId && a.stageHistory.some((s) => s.to === 'shortlisted' && s.at.slice(0, 7) === nowIso().slice(0, 7))).length })),
      stageTotals: Object.fromEntries(Object.keys(STAGE).map((s) => [s, db.applications.filter((a) => a.stage === s && policy.talhexCanSeeApplication(ctx, a)).length])),
    };
  };

  // ================================================================ talent portal: profile, privacy, signup
  api['talent.register'] = (ctx, args = {}) => {
    required(args, ['fullName', 'email', 'password']);
    const email = args.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw invalid('Enter a valid email address.', { fields: ['email'] });
    if (String(args.password).length < 10) throw invalid('Use at least 10 characters for your password.', { fields: ['password'] });
    if (!args.acceptPrivacy) throw invalid('Please read and accept the candidate privacy notice.', { fields: ['acceptPrivacy'] });
    if (db.users.some((u) => u.email.toLowerCase() === email)) throw conflict('An account already exists for this email. Sign in instead.');
    let person = db.persons.find((p) => p.email.toLowerCase() === email); // claim a recruiter-created profile instead of duplicating the person
    const claimed = !!person;
    if (!person) { person = { id: uid('per'), fullName: args.fullName.trim(), email, phone: args.phone || '', city: args.city || '', createdAt: nowIso() }; db.persons.push(person); }
    if (!h.profile(person.id)) db.profiles.push({ personId: person.id, headline: args.headline || '', currentEmployer: '', experienceYears: Number(args.experienceYears) || 0, skills: [], summary: '', education: '', noticePeriodDays: null, currentCtc: null, expectedCtc: null, blockedCompanies: [], experience: [], source: 'self_registered', updatedAt: nowIso() });
    const prof = h.profile(person.id);
    prof.privacyNotice = { version: 'privacy-notice-2026-12', acceptedAt: nowIso() };
    prof.talentPoolConsent = !!args.talentPoolConsent;
    const user = { id: uid('usr'), email, name: person.fullName, personId: person.id, passwordHash: h.hasher.hash(args.password), status: 'active', createdAt: nowIso() };
    db.users.push(user);
    const m = { id: uid('mem'), userId: user.id, role: 'candidate', status: 'active', createdAt: nowIso() };
    db.memberships.push(m);
    h.audit({ userId: user.id, name: user.name, role: 'candidate' }, 'talent.registered', 'person', person.id, { source: 'self', claimedExisting: claimed }, null);
    return { userId: user.id, membershipId: m.id, claimedExisting: claimed };
  };

  const myProfile = (ctx) => { requireRole(ctx, 'candidate'); const p = h.person(ctx.personId); if (!p) throw notFound(); return { person: p, profile: h.profile(p.id) }; };
  api['talent.profile'] = (ctx) => {
    const { person, profile } = myProfile(ctx);
    const cv = h.currentCv(person.id);
    const fields = ['headline', 'summary', 'experienceYears', 'skills', 'noticePeriodDays', 'expectedCtc', 'city'];
    const filled = fields.filter((f) => { const v = f === 'city' ? person.city : profile[f]; return Array.isArray(v) ? v.length : v !== null && v !== undefined && v !== ''; }).length + (cv ? 1 : 0);
    return { person: pick(person, ['id', 'fullName', 'email', 'phone', 'city']), profile, cv: cv ? { id: cv.id, filename: cv.filename, version: h.cvVersion(cv).v, uploadedAt: h.cvVersion(cv).uploadedAt, scanStatus: h.cvVersion(cv).scanStatus } : null,
      completeness: Math.round((filled / (fields.length + 1)) * 100) };
  };
  function markOpenDossiersDirty(personId) {
    for (const a of db.applications.filter((x) => x.personId === personId && OPEN_STAGES.includes(x.stage) && x.dossier.versions.length)) { a.dossierDirty = true; a.updatedAt = nowIso(); if (a.recruiterUserId) h.notify(a.recruiterUserId, `${h.person(personId).fullName} updated their profile — review ${a.ref} dossier`, `/hr/applications/${a.id}`); }
  }
  api['talent.updateProfile'] = (ctx, args = {}) => {
    const { person, profile } = myProfile(ctx);
    Object.assign(person, pick(args, ['fullName', 'phone', 'city']));
    const p = pick(args, ['headline', 'summary', 'skills', 'currentEmployer', 'education', 'talentPoolConsent']);
    for (const k of ['experienceYears', 'noticePeriodDays', 'currentCtc', 'expectedCtc']) if (args[k] !== undefined) p[k] = args[k] === '' || args[k] === null ? null : Number(args[k]);
    Object.assign(profile, p, { updatedAt: nowIso() });
    h.user(ctx.userId).name = person.fullName;
    // Only dossier-relevant edits flag open dossiers for re-review (a talent-pool consent toggle does not).
    if (Object.keys(args).some((k) => k !== 'talentPoolConsent')) markOpenDossiersDirty(person.id);
    h.audit(ctx, 'talent.profile_updated', 'person', person.id, { fields: Object.keys({ ...pick(args, ['fullName', 'phone', 'city']), ...p }) }, null);
    return api['talent.profile'](ctx);
  };
  api['talent.uploadCv'] = (ctx, { filename, mime, base64 } = {}) => {
    const { person } = myProfile(ctx);
    const existing = h.currentCv(person.id);
    const d = storeDocument(ctx, { ownerType: 'person', personId: person.id, kind: 'cv', category: 'cv', title: 'CV', visibility: 'person', replaceId: existing?.id }, { filename, mime, base64 });
    if (lastVer(d).scanStatus === 'infected') throw forbidden('This file failed the malware scan and was not added to your profile.');
    markOpenDossiersDirty(person.id);
    return api['talent.profile'](ctx);
  };
  api['talent.privacy'] = (ctx) => {
    const { person, profile } = myProfile(ctx);
    return {
      privacyNotice: profile.privacyNotice || null, talentPoolConsent: !!profile.talentPoolConsent, blockedCompanies: profile.blockedCompanies || [],
      applications: db.applications.filter((a) => a.personId === person.id).map((a) => { const v = h.candidateView(a); return { id: a.id, ref: a.ref, title: v.role.summary.title, companyName: v.role.company?.name || null, stageLabel: v.stageLabel, terminal: v.terminal, consent: a.consent?.fields || null, consentMethod: a.consent?.method || null, retentionUntil: a.retentionUntil }; }),
      dataRequests: db.dataRequests.filter((r) => r.personId === person.id),
      retentionMonths: db.settings.retentionMonths,
    };
  };
  api['talent.setBlockedCompanies'] = (ctx, { names = [] } = {}) => {
    const { person, profile } = myProfile(ctx);
    profile.blockedCompanies = [...new Set(names.map((n) => String(n).trim()).filter((n) => n.length >= 2))].slice(0, 20);
    h.audit(ctx, 'talent.profile_updated', 'person', person.id, { blockedCompanies: profile.blockedCompanies.length }, null);
    return api['talent.privacy'](ctx);
  };
  api['talent.exportData'] = (ctx) => {
    const { person, profile } = myProfile(ctx);
    const data = { generatedAt: nowIso(), person, profile, applications: db.applications.filter((a) => a.personId === person.id).map((a) => h.candidateView(a)),
      tickets: db.tickets.filter((t) => t.requesterUserId === ctx.userId).map((t) => ({ ref: t.ref, subject: t.subject, status: t.status, messages: t.messages.filter((m) => !m.internal) })) };
    h.audit(ctx, 'talent.data_export', 'person', person.id, {}, null);
    return { filename: 'my-talhex-data.json', mime: MIME.json, base64: toBase64(utf8(JSON.stringify(data, null, 2))) };
  };
  api['talent.requestDeletion'] = (ctx, { reason } = {}) => {
    const { person } = myProfile(ctx);
    if (db.dataRequests.some((r) => r.personId === person.id && r.type === 'deletion' && r.status !== 'completed')) throw conflict('You already have an open deletion request.');
    const r = { id: uid('dsr'), personId: person.id, type: 'deletion', reason: reason || '', status: 'received', createdAt: nowIso(), dueBy: addDays(localDate(nowIso()), 30) };
    db.dataRequests.push(r);
    api['tickets.create'](ctx, { subject: 'Personal data deletion request', category: 'data_request', message: `Deletion requested. ${reason || ''}`.trim() });
    h.audit(ctx, 'talent.deletion_requested', 'person', person.id, {}, null);
    return r;
  };
  api['talent.home'] = (ctx) => {
    const prof = api['talent.profile'](ctx);
    const apps = h.call('talent.applications', ctx, {});
    return { completeness: prof.completeness, hasCv: !!prof.cv, applications: apps, actionNeeded: apps.filter((a) => a.consentRequired || a.canRespond || a.interviews.some((i) => i.status === 'requested') || a.offer?.status === 'extended').length,
      openRoles: db.requirements.filter((r) => r.listedOnTalentPage && r.status === 'confirmed').length, messages: db.tickets.filter((t) => t.requesterUserId === ctx.userId && t.status !== 'resolved').length };
  };
}
