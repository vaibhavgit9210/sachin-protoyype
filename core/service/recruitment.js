import { addDays, localDate } from '../sla.js';
import { assertAuth, isCompany, isTalhex, requireRole } from '../policy.js';
import { conflict, forbidden, invalid, notFound, pick, precondition, required, uid } from '../util.js';
import {
  ACTIVE_REQUIREMENT_STATUSES, CANDIDATE_DECISION, CLIENT_FEEDBACK, CLIENT_PIPELINE, CONSENT_FIELDS, OFFER_STATUS, OPEN_STAGES,
  PRE_SHORTLIST, REQUIREMENT_STATUS, STAGE, STAGES, WORK_MODELS,
} from '../workflow.js';

export const SCREENING_OUTCOMES = { pass: 'Passed screening', hold: 'On hold', fail: 'Did not meet requirements' };
export const REDACTION_TEXT = {
  not_consented: 'The candidate has not consented to share this.',
  awaiting_confirmation: 'Released once the candidate confirms interest in your company.',
};
const MATERIAL_FIELDS = ['title', 'description', 'experienceMin', 'experienceMax', 'salaryMin', 'salaryMax', 'location', 'workModel', 'skills', 'openings'];
const REQ_FIELDS = ['title', 'department', 'description', 'responsibilities', 'skills', 'experienceMin', 'experienceMax', 'salaryMin', 'salaryMax', 'location', 'workModel', 'employmentType', 'openings', 'assessmentCriteria', 'hiringCriteria', 'selectionProcess'];

export const ONBOARDING_TEMPLATE = [
  { title: 'Complete your employee profile', owner: 'employee', category: 'Profile', dueOffset: -3 },
  { title: 'Upload identity documents (restricted)', owner: 'employee', category: 'Documents', dueOffset: -3, restricted: true },
  { title: 'Submit bank details for payroll (restricted)', owner: 'employee', category: 'Payroll', dueOffset: -2, restricted: true },
  { title: 'Acknowledge Code of Conduct', owner: 'employee', category: 'Policies', dueOffset: 0 },
  { title: 'Acknowledge Leave Policy', owner: 'employee', category: 'Policies', dueOffset: 0 },
  { title: 'Issue appointment letter', owner: 'talhex', category: 'Letters', dueOffset: -5 },
  { title: 'Verify submitted documents', owner: 'talhex', category: 'Verification', dueOffset: -1 },
  { title: 'Prepare laptop and workstation', owner: 'company', category: 'Assets', dueOffset: -1 },
  { title: 'Create email and system access', owner: 'company', category: 'Access', dueOffset: -1 },
  { title: 'Assign onboarding buddy', owner: 'company', category: 'Joining', dueOffset: 0 },
  { title: 'Day-1 induction', owner: 'company', category: 'Joining', dueOffset: 0 },
];
export const LEAVE_TYPES = { casual: { label: 'Casual leave', total: 12 }, sick: { label: 'Sick leave', total: 12 }, earned: { label: 'Earned leave', total: 18 } };

export function installRecruitment(api, h) {
  const { db, policy, nowIso } = h;

  // ---------------------------------------------------------------- shared helpers
  const hist = (r, ctx, text) => { (r.history ||= []).push({ at: nowIso(), byName: ctx?.name || 'System', byRole: ctx?.role || 'system', text }); };
  const stageCounts = (apps) => { const c = Object.fromEntries(STAGES.map((s) => [s.id, 0])); for (const a of apps) c[a.stage]++; return c; };
  const appsOf = (reqId) => db.applications.filter((a) => a.requirementId === reqId);
  const latestVersion = (app) => { const v = app.dossier?.versions || []; return v[v.length - 1] || null; };
  const everSharedWithClient = (app) => db.grants.some((g) => g.kind === 'client_dossier' && g.applicationId === app.id);
  const currentCv = (personId) => db.documents.filter((d) => d.ownerType === 'person' && d.personId === personId && d.kind === 'cv' && d.status !== 'archived').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null;
  const cvVersion = (doc) => doc?.versions[doc.versions.length - 1] || null;
  h.currentCv = currentCv;
  h.cvVersion = cvVersion;
  h.stageCounts = stageCounts;

  function clientPipeline(reqs, apps) {
    return CLIENT_PIPELINE.map((col) => ({ key: col.key, label: col.label, highlight: !!col.highlight, aggregateOnly: !!col.aggregateOnly,
      count: col.key === 'requirements' ? reqs.filter((r) => ACTIVE_REQUIREMENT_STATUSES.includes(r.status)).length : apps.filter((a) => col.stages.includes(a.stage)).length }));
  }
  h.clientPipeline = clientPipeline;

  function visibleRequirements(ctx) {
    return db.requirements.filter((r) => policy.canViewRequirement(ctx, r));
  }
  h.visibleRequirements = visibleRequirements;

  function requirementSummary(r, ctx) {
    const apps = appsOf(r.id);
    const c = stageCounts(apps);
    const st = REQUIREMENT_STATUS[r.status];
    const company = h.company(r.companyId);
    const clientVisible = isCompany(ctx) ? apps.filter((a) => policy.clientCanSeeApplication(ctx, a)) : apps;
    return {
      id: r.id, ref: r.ref, title: r.title, department: r.department, location: r.location, workModel: r.workModel, workModelLabel: WORK_MODELS[r.workModel],
      status: r.status, statusLabel: st.short, statusTone: st.tone, statusDescription: st.description, revisionPending: !!r.revisionPending,
      openings: r.openings, filled: c.hired, createdAt: r.createdAt, submittedAt: r.submittedAt || null, confirmedAt: r.confirmedAt, updatedAt: r.updatedAt,
      companyId: r.companyId, companyName: company?.displayName, companyServiceStatus: company?.serviceStatus,
      recruiter: r.recruiterUserId ? { id: r.recruiterUserId, name: h.userName(r.recruiterUserId) } : null,
      hiringManagers: (r.hiringManagerUserIds || []).map((id) => ({ id, name: h.userName(id) })),
      sla: h.sla(r),
      counts: { screening: c.sourcing + c.screening, assessed: c.assessment, shortlisted: c.shortlisted, interview: c.interview, offer: c.offer, hired: c.hired, closed: c.rejected + c.withdrawn + c.closed, total: apps.length },
      pipeline: clientPipeline([], apps).slice(1),
      awaitingClient: clientVisible.filter((a) => clientNextAction(a).actor === 'client').length,
      listedOnTalentPage: !!r.listedOnTalentPage,
    };
  }

  function requirementDetail(r, ctx) {
    const s = requirementSummary(r, ctx);
    const detail = { ...s, ...pick(r, REQ_FIELDS), publicSummary: r.publicSummary || null, history: (r.history || []).slice().reverse(), slaPauses: r.slaPauses || [], firstShortlistAt: r.firstShortlistAt || null };
    const apps = appsOf(r.id);
    if (isCompany(ctx)) {
      detail.candidates = apps.filter((a) => policy.clientCanSeeApplication(ctx, a)).map((a) => clientRow(a));
      detail.closedCandidates = apps.filter((a) => !policy.clientCanSeeApplication(ctx, a) && everSharedWithClient(a))
        .map((a) => ({ ref: a.ref, outcome: STAGE[a.stage].label, closedAt: a.closedAt, note: 'Access revoked when the application closed.' }));
    } else {
      detail.candidates = apps.map((a) => talhexRow(a));
    }
    return detail;
  }

  // ---------------------------------------------------------------- next actions
  function clientNextAction(app) {
    const latestIv = app.interviews[app.interviews.length - 1];
    switch (app.stage) {
      case 'shortlisted':
        if (app.candidateDecision?.status !== 'proceed') return { text: 'Awaiting candidate confirmation', actor: 'candidate', tone: 'neutral' };
        if (!app.clientFeedback.length) return { text: 'Review dossier and give feedback', actor: 'client', tone: 'action' };
        return { text: 'Request an interview or close', actor: 'client', tone: 'action' };
      case 'interview':
        if (latestIv?.status === 'requested') return { text: 'Candidate choosing an interview slot', actor: 'candidate', tone: 'neutral' };
        if (latestIv?.status === 'scheduled') return latestIv.scheduledAt > nowIso()
          ? { text: `Interview scheduled`, actor: 'none', tone: 'info', at: latestIv.scheduledAt }
          : { text: 'Add interview feedback', actor: 'client', tone: 'action' };
        return { text: 'Decide: approve offer or close', actor: 'client', tone: 'action' };
      case 'offer':
        return app.offer?.status === 'accepted' ? { text: 'Offer accepted — confirm hire', actor: 'client', tone: 'action' } : { text: 'Awaiting candidate response to offer', actor: 'candidate', tone: 'neutral' };
      case 'hired': return { text: 'Hired — onboarding', actor: 'none', tone: 'success' };
      default: return { text: STAGE[app.stage].label, actor: 'none', tone: 'muted' };
    }
  }
  h.clientNextAction = clientNextAction;

  function talhexNextAction(app) {
    if (!app.consent) return { text: 'Record candidate consent', actor: 'talhex' };
    switch (app.stage) {
      case 'sourcing': return { text: 'Move to screening', actor: 'talhex' };
      case 'screening': return app.screening ? { text: app.screening.outcome === 'pass' ? 'Move to assessment' : 'Review screening outcome' , actor: 'talhex' } : { text: 'Record screening outcome', actor: 'talhex' };
      case 'assessment': {
        if (!app.assessments.length && !app.assessmentWaiver) return { text: 'Record assessment results', actor: 'talhex' };
        if (!app.recommendation) return { text: 'Write recommendation', actor: 'talhex' };
        if (!latestVersion(app) || app.dossierDirty) return { text: 'Approve dossier version', actor: 'talhex' };
        return { text: 'Approve shortlist', actor: 'talhex' };
      }
      default: { const c = clientNextAction(app); return { ...c, actor: c.actor === 'none' ? 'none' : c.actor }; }
    }
  }

  // ---------------------------------------------------------------- dossier projections
  function liveSnapshot(app) {
    const person = h.person(app.personId);
    const prof = h.profile(app.personId) || {};
    const cv = currentCv(app.personId);
    return {
      profile: { headline: prof.headline || '', experienceYears: prof.experienceYears ?? null, city: person.city, skills: prof.skills || [], summary: prof.summary || '', education: prof.education || '' },
      contact: { fullName: person.fullName, email: person.email, phone: person.phone },
      currentEmployer: prof.currentEmployer || null,
      salary: { currentCtc: prof.currentCtc ?? null, expectedCtc: prof.expectedCtc ?? null },
      noticePeriodDays: prof.noticePeriodDays ?? null,
      screening: app.screening ? { outcome: app.screening.outcome, outcomeLabel: SCREENING_OUTCOMES[app.screening.outcome], summary: app.screening.summary, checks: app.screening.checks || [], at: app.screening.at, byName: h.userName(app.screening.by) } : null,
      assessments: app.assessments.map((a) => ({ ...a, byName: h.userName(a.by) })),
      assessmentWaiver: app.assessmentWaiver || null,
      recommendation: app.recommendation ? { text: app.recommendation.text, at: app.recommendation.at, byName: h.userName(app.recommendation.by) } : null,
      cv: cv ? { id: cv.id, version: cvVersion(cv).v, scanStatus: cvVersion(cv).scanStatus, filename: cv.filename } : null,
    };
  }

  function interviewView(iv) {
    return { id: iv.id, round: iv.round, status: iv.status, mode: iv.mode, panel: iv.panel || [], slots: iv.slots || [], scheduledAt: iv.scheduledAt || null, notes: iv.notes || '', requestedAt: iv.requestedAt,
      requestedByName: h.userName(iv.requestedBy), feedback: (iv.feedback || []).map((f) => ({ ...f, byName: h.userName(f.by) })) };
  }

  function dossierDocuments(app, audience, vis, snap) {
    const docs = [];
    const add = (kind, title, filename, available, reason) => docs.push({ id: `dossier:${app.id}:${kind}`, kind, title, filename, available, reason: available ? null : reason });
    add('candidate_summary', 'Candidate summary', 'Candidate Summary.pdf', true);
    add('screening_report', 'Screening report', 'Screening Report.docx', !!snap?.screening, 'Screening not recorded.');
    const assessOk = (snap?.assessments?.length || snap?.assessmentWaiver) && (audience !== 'client' || vis.assessments.visible);
    add('assessment_report', 'Assessment results', 'Assessment.pdf', !!assessOk, audience === 'client' && !vis.assessments.visible ? REDACTION_TEXT[vis.assessments.reason] : 'No assessment recorded.');
    add('interview_notes', 'Interview notes', 'Interview Notes.docx', app.interviews.length > 0, 'No interviews yet.');
    const cvOk = !!snap?.cv && snap.cv.scanStatus === 'clean' && (audience !== 'client' || vis.cv.visible);
    add('cv', 'CV', 'CV.pdf', cvOk, audience === 'client' && !vis.cv.visible ? REDACTION_TEXT[vis.cv.reason] : !snap?.cv ? 'No CV on file.' : 'CV awaiting malware scan.');
    return docs;
  }

  /** The client's view of a shortlisted candidate: approved dossier version × consent × candidate confirmation. */
  function buildClientDossier(app) {
    const ver = latestVersion(app);
    const snap = ver?.snapshot || {};
    const vis = policy.clientFieldVisibility(app);
    const req = h.req(app.requirementId);
    const company = h.company(app.companyId);
    const identity = vis.contact.visible;
    const grant = policy.activeGrant('client_dossier', { applicationId: app.id });
    return {
      audience: 'client', applicationId: app.id, ref: app.ref, requirementId: req.id, requirementTitle: req.title, companyId: company.id, companyName: company.displayName,
      stage: app.stage, stageLabel: STAGE[app.stage].label, stageTone: STAGE[app.stage].tone,
      identityReleased: identity, displayName: identity ? snap.contact?.fullName : `Candidate ${app.ref}`,
      candidateDecision: app.candidateDecision ? { ...app.candidateDecision, label: CANDIDATE_DECISION[app.candidateDecision.status]?.label } : null,
      approved: ver ? { version: ver.version, approvedAt: ver.approvedAt, approvedByName: h.userName(ver.approvedBy) } : null,
      profile: vis.profile.visible ? snap.profile : null,
      contact: identity ? snap.contact : null,
      currentEmployer: vis.currentEmployer.visible ? snap.currentEmployer : null,
      salary: vis.salary.visible ? snap.salary : null,
      noticePeriodDays: vis.noticePeriod.visible ? snap.noticePeriodDays : null,
      screening: snap.screening || null,
      assessments: vis.assessments.visible ? (snap.assessments || []) : null,
      assessmentWaiver: snap.assessmentWaiver || null,
      recommendation: snap.recommendation || null,
      interviews: app.interviews.map(interviewView),
      clientFeedback: app.clientFeedback.map((f) => ({ ...f, label: CLIENT_FEEDBACK[f.decision]?.label, byName: h.userName(f.by) })),
      offer: app.offer ? { ...app.offer, label: OFFER_STATUS[app.offer.status]?.label, approvedByName: h.userName(app.offer.approvedBy) } : null,
      documents: dossierDocuments(app, 'client', vis, snap),
      redactions: Object.entries(vis).filter(([, v]) => !v.visible).map(([field, v]) => ({ field, label: v.label, reason: v.reason, reasonText: REDACTION_TEXT[v.reason] })),
      grant: grant ? { grantedAt: grant.grantedAt, purpose: grant.purpose } : null,
      nextAction: clientNextAction(app),
      timeline: app.stageHistory.filter((s) => !PRE_SHORTLIST.includes(s.to)).map((s) => ({ at: s.at, text: `${STAGE[s.to].label}${s.note && s.public ? ` — ${s.note}` : ''}` })),
    };
  }
  h.buildClientDossier = buildClientDossier;

  function buildTalhexDossier(app) {
    const snap = liveSnapshot(app);
    const ver = latestVersion(app);
    const req = h.req(app.requirementId);
    const company = h.company(app.companyId);
    const person = h.person(app.personId);
    const prof = h.profile(app.personId) || {};
    return {
      audience: 'talhex', applicationId: app.id, ref: app.ref, personId: app.personId, requirementId: req.id, requirementTitle: req.title, companyId: company.id, companyName: company.displayName,
      stage: app.stage, stageLabel: STAGE[app.stage].label, stageTone: STAGE[app.stage].tone, source: app.source,
      displayName: person.fullName, identityReleased: true, ...snap,
      blockedCompanies: prof.blockedCompanies || [],
      consent: app.consent ? { ...app.consent, recordedByName: h.userName(app.consent.recordedBy) } : null,
      candidateDecision: app.candidateDecision ? { ...app.candidateDecision, label: CANDIDATE_DECISION[app.candidateDecision.status]?.label } : null,
      interviews: app.interviews.map(interviewView),
      clientFeedback: app.clientFeedback.map((f) => ({ ...f, label: CLIENT_FEEDBACK[f.decision]?.label, byName: h.userName(f.by) })),
      offer: app.offer ? { ...app.offer, label: OFFER_STATUS[app.offer.status]?.label, approvedByName: h.userName(app.offer.approvedBy) } : null,
      approved: ver ? { version: ver.version, approvedAt: ver.approvedAt, approvedByName: h.userName(ver.approvedBy) } : null,
      dossierDirty: !!app.dossierDirty, versions: (app.dossier?.versions || []).map((v) => ({ version: v.version, approvedAt: v.approvedAt, approvedByName: h.userName(v.approvedBy) })),
      clientPreview: ver ? buildClientDossier(app) : null,
      documents: dossierDocuments(app, 'talhex', null, snap),
      grants: db.grants.filter((g) => g.applicationId === app.id).map((g) => ({ ...g, grantedByName: h.userName(g.grantedBy), revokedByName: g.revokedBy ? h.userName(g.revokedBy) : null })),
      stageHistory: app.stageHistory.map((s) => ({ ...s, byName: h.userName(s.by), label: STAGE[s.to].label })),
      checks: shortlistChecks(app, null),
      nextAction: talhexNextAction(app),
      closedReason: app.closedReason || null, closedAt: app.closedAt || null, retentionUntil: app.retentionUntil || null,
    };
  }
  h.buildTalhexDossier = buildTalhexDossier;

  function clientRow(app) {
    const d = buildClientDossier(app);
    const avg = d.assessments?.length ? Math.round(d.assessments.reduce((n, a) => n + (a.score / a.maxScore) * 100, 0) / d.assessments.length) : null;
    return { applicationId: app.id, ref: app.ref, displayName: d.displayName, identityReleased: d.identityReleased, headline: d.profile?.headline, experienceYears: d.profile?.experienceYears,
      city: d.profile?.city, stage: app.stage, stageLabel: d.stageLabel, stageTone: d.stageTone, candidateDecision: d.candidateDecision, nextAction: d.nextAction,
      assessmentAvg: avg, noticePeriodDays: d.noticePeriodDays, expectedCtc: d.salary?.expectedCtc ?? null, latestFeedback: d.clientFeedback[d.clientFeedback.length - 1] || null,
      shortlistedAt: app.stageHistory.find((s) => s.to === 'shortlisted')?.at || null, updatedAt: app.updatedAt, requirementId: app.requirementId, requirementTitle: d.requirementTitle };
  }
  h.clientRow = clientRow;

  function talhexRow(app) {
    const person = h.person(app.personId);
    const prof = h.profile(app.personId) || {};
    const ver = latestVersion(app);
    return { applicationId: app.id, ref: app.ref, personId: app.personId, name: person.fullName, headline: prof.headline, experienceYears: prof.experienceYears, stage: app.stage, stageLabel: STAGE[app.stage].label, stageTone: STAGE[app.stage].tone,
      consent: !!app.consent, screening: app.screening?.outcome || null, assessments: app.assessments.length, waived: !!app.assessmentWaiver, recommendation: !!app.recommendation,
      dossierVersion: ver?.version || null, dossierDirty: !!app.dossierDirty, candidateDecision: app.candidateDecision?.status || null, nextAction: talhexNextAction(app), source: app.source, updatedAt: app.updatedAt,
      requirementId: app.requirementId, requirementTitle: h.req(app.requirementId)?.title, companyName: h.company(app.companyId)?.displayName };
  }
  h.talhexRow = talhexRow;

  // ---------------------------------------------------------------- application mutations
  function getApp(ctx, id) {
    assertAuth(ctx);
    const app = h.app(id);
    if (!app || !policy.canViewApplication(ctx, app)) throw notFound('Application not found.');
    return app;
  }
  h.getApp = getApp;
  function talhexApp(ctx, id) {
    requireRole(ctx, 'talhex_recruiter', 'talhex_hr', 'super_admin');
    const app = getApp(ctx, id);
    if (!policy.talhexCanSeeApplication(ctx, app)) throw notFound('Application not found.');
    return app;
  }
  function clientApp(ctx, id, roles = ['company_admin', 'hiring_manager']) {
    requireRole(ctx, roles);
    const app = getApp(ctx, id);
    if (!policy.clientCanSeeApplication(ctx, app)) throw notFound('Application not found.');
    return app;
  }
  function touch(app) { app.updatedAt = nowIso(); }
  function markDirty(app) { if (latestVersion(app)) app.dossierDirty = true; touch(app); }
  function setStage(ctx, app, to, note, isPublic = false) {
    const from = app.stage;
    app.stage = to;
    app.stageHistory.push({ from, to, at: nowIso(), by: ctx?.userId || null, note: note || '', public: isPublic });
    touch(app);
    h.audit(ctx, 'application.stage_changed', 'application', app.id, { from, to, note: note || undefined }, app.companyId);
  }
  function grant(ctx, kind, app, purpose) {
    const g = { id: uid('gr'), kind, applicationId: app.id, companyId: app.companyId, requirementId: app.requirementId, personId: app.personId, purpose, grantedBy: ctx.userId, grantedAt: nowIso(), expiresAt: null, revokedAt: null };
    db.grants.push(g);
    h.audit(ctx, 'grant.created', 'grant', g.id, { kind, applicationId: app.id, purpose }, app.companyId);
    return g;
  }
  function revokeGrants(ctx, app, reason) {
    for (const g of db.grants.filter((x) => x.applicationId === app.id && !x.revokedAt)) {
      g.revokedAt = nowIso(); g.revokedBy = ctx?.userId || null; g.revokeReason = reason;
      h.audit(ctx, 'grant.revoked', 'grant', g.id, { kind: g.kind, applicationId: app.id, reason }, app.companyId);
    }
  }
  function closeApplication(ctx, app, stage, reason, { notifyCandidate = true } = {}) {
    if (!OPEN_STAGES.includes(app.stage)) throw precondition('This application is already closed.');
    const wasShared = policy.activeGrant('client_dossier', { applicationId: app.id });
    setStage(ctx, app, stage, reason, true);
    app.closedReason = reason; app.closedAt = nowIso();
    const until = new Date(h.now()); until.setMonth(until.getMonth() + (db.settings.retentionMonths || 12));
    app.retentionUntil = until.toISOString();
    for (const iv of app.interviews) if (['requested', 'scheduled'].includes(iv.status)) iv.status = 'cancelled';
    revokeGrants(ctx, app, `Application ${STAGE[stage].label.toLowerCase()}: ${reason}`);
    h.audit(ctx, 'application.closed', 'application', app.id, { stage, reason }, app.companyId);
    const req = h.req(app.requirementId);
    const candidateUser = h.userForPerson(app.personId);
    if (notifyCandidate && candidateUser) h.notify(candidateUser.id, `Update on your application ${app.ref}: ${STAGE[stage].candidateLabel}. Your talent profile remains active.`, `/talent-portal/applications/${app.id}`);
    if (wasShared) h.notify([...h.companyUserIds(app.companyId), ...(req.hiringManagerUserIds || [])], `${app.ref} for ${req.title} is closed (${STAGE[stage].label}). Dossier access has been revoked.`, `/company/recruitment/${req.id}`);
    if (app.recruiterUserId && app.recruiterUserId !== ctx?.userId) h.notify(app.recruiterUserId, `${app.ref} closed: ${STAGE[stage].label} — ${reason}`, `/hr/applications/${app.id}`);
  }
  h.closeApplication = closeApplication;

  function shortlistChecks(app, ctx) {
    const req = h.req(app.requirementId);
    const company = h.company(app.companyId);
    const prof = h.profile(app.personId) || {};
    const cv = currentCv(app.personId);
    const ver = latestVersion(app);
    const blocked = (prof.blockedCompanies || []).some((b) => b && [company.displayName, company.legalName].some((n) => n.toLowerCase().includes(b.toLowerCase())));
    const checks = [
      { key: 'requirement', label: 'Brief confirmed by TALHEX', ok: req.status === 'confirmed', detail: REQUIREMENT_STATUS[req.status].short },
      { key: 'service', label: 'Client service active', ok: company.serviceStatus === 'active', detail: company.serviceStatus === 'active' ? 'Active' : 'Quote/payment pending' },
      { key: 'consent', label: 'Candidate consent recorded', ok: !!app.consent?.fields?.profile, detail: app.consent ? `${app.consent.method} · ${CONSENT_FIELDS.filter((f) => app.consent.fields[f.key]).length}/${CONSENT_FIELDS.length} fields` : 'Missing' },
      { key: 'blocklist', label: 'Company not on candidate’s blocked list', ok: !blocked, detail: blocked ? 'Candidate asked not to be shared with this company' : 'Clear' },
      { key: 'screening', label: 'Screening passed', ok: app.screening?.outcome === 'pass', detail: app.screening ? SCREENING_OUTCOMES[app.screening.outcome] : 'Not recorded' },
      { key: 'cv', label: 'CV on file and malware scan clean', ok: !!cv && cvVersion(cv).scanStatus === 'clean', detail: cv ? cvVersion(cv).scanStatus : 'No CV' },
      { key: 'assessment', label: 'Assessment recorded or waived with reason', ok: !db.settings.requireAssessmentOrWaiver || app.assessments.length > 0 || !!app.assessmentWaiver, detail: app.assessments.length ? `${app.assessments.length} recorded` : app.assessmentWaiver ? 'Waived' : 'Missing' },
      { key: 'recommendation', label: 'Recruiter recommendation written', ok: !!app.recommendation?.text, detail: app.recommendation ? 'Written' : 'Missing' },
      { key: 'dossier', label: 'Dossier version approved and current', ok: !!ver && !app.dossierDirty, detail: ver ? (app.dossierDirty ? `v${ver.version} — changes since approval` : `v${ver.version} approved`) : 'Not approved' },
      { key: 'stage', label: 'Application at assessment stage', ok: app.stage === 'assessment', detail: STAGE[app.stage].label },
    ];
    if (ctx) checks.push({ key: 'actor', label: 'Approver is the assigned recruiter or TALHEX HR manager', ok: ctx.role === 'talhex_hr' || req.recruiterUserId === ctx.userId || app.recruiterUserId === ctx.userId, detail: ctx.name });
    return checks;
  }

  // ---------------------------------------------------------------- requirements (client + TALHEX)
  api['requirements.list'] = (ctx, { status, companyId } = {}) => {
    assertAuth(ctx);
    if (!isCompany(ctx) && !isTalhex(ctx)) throw forbidden();
    if (ctx.role === 'finance') throw forbidden('Finance users do not have access to recruitment.');
    let reqs = visibleRequirements(ctx);
    if (status === 'active') reqs = reqs.filter((r) => ACTIVE_REQUIREMENT_STATUSES.includes(r.status));
    else if (status) reqs = reqs.filter((r) => r.status === status);
    if (companyId) reqs = reqs.filter((r) => r.companyId === companyId);
    return reqs.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).map((r) => requirementSummary(r, ctx));
  };
  api['requirements.get'] = (ctx, { id } = {}) => requirementDetail(policy.assertRequirement(ctx, h.req(id)), ctx);

  function validateReq(a) {
    if (a.title !== undefined && !String(a.title).trim()) throw invalid('Job title is required.', { fields: ['title'] });
    for (const k of ['experienceMin', 'experienceMax', 'salaryMin', 'salaryMax', 'openings']) if (a[k] !== undefined && a[k] !== '' && (Number.isNaN(Number(a[k])) || Number(a[k]) < 0)) throw invalid(`${k} must be a positive number.`, { fields: [k] });
    if (a.experienceMin != null && a.experienceMax != null && Number(a.experienceMin) > Number(a.experienceMax)) throw invalid('Minimum experience cannot exceed maximum.', { fields: ['experienceMin'] });
    if (a.salaryMin && a.salaryMax && Number(a.salaryMin) > Number(a.salaryMax)) throw invalid('Minimum salary cannot exceed maximum.', { fields: ['salaryMin'] });
    if (a.workModel && !WORK_MODELS[a.workModel]) throw invalid('Choose a work model.', { fields: ['workModel'] });
  }
  const numFields = (a) => { const o = { ...a }; for (const k of ['experienceMin', 'experienceMax', 'salaryMin', 'salaryMax', 'openings']) if (o[k] !== undefined && o[k] !== '') o[k] = Number(o[k]); return o; };

  api['requirements.create'] = (ctx, args = {}) => {
    const company = h.requireCompanyCtx(ctx, 'company_admin', 'hiring_manager');
    required(args, ['title', 'location', 'workModel']);
    validateReq(args);
    const a = numFields(pick(args, REQ_FIELDS));
    const r = {
      id: uid('req'), ref: `REQ-${h.now().getFullYear()}-${h.pad(h.next('req'), 3)}`, companyId: company.id,
      title: a.title.trim(), department: a.department || '', description: a.description || '', responsibilities: a.responsibilities || [], skills: a.skills || [],
      experienceMin: a.experienceMin ?? 0, experienceMax: a.experienceMax ?? 0, salaryMin: a.salaryMin || null, salaryMax: a.salaryMax || null, currency: 'INR',
      location: a.location, workModel: a.workModel, employmentType: a.employmentType || 'Full-time', openings: a.openings || 1,
      assessmentCriteria: a.assessmentCriteria || '', hiringCriteria: a.hiringCriteria || '', selectionProcess: a.selectionProcess || ['TALHEX screening', 'Client interview', 'Offer'],
      hiringManagerUserIds: ctx.role === 'hiring_manager' ? [ctx.userId] : (args.hiringManagerUserIds || []).filter((id) => h.companyUserIds(company.id, ['hiring_manager', 'company_admin']).includes(id)),
      status: 'draft', recruiterUserId: null, confirmedAt: null, slaStartAt: null, slaPauses: [], firstShortlistAt: null, publicSummary: null, listedOnTalentPage: false,
      history: [], createdBy: ctx.userId, createdAt: nowIso(), updatedAt: nowIso(), version: 1,
    };
    hist(r, ctx, 'Draft created');
    db.requirements.push(r);
    h.audit(ctx, 'requirement.created', 'requirement', r.id, { title: r.title });
    if (args.submit) api['requirements.submit'](ctx, { id: r.id });
    return requirementDetail(r, ctx);
  };

  api['requirements.update'] = (ctx, { id, ...args } = {}) => {
    requireRole(ctx, 'company_admin', 'hiring_manager');
    const r = policy.assertRequirement(ctx, h.req(id));
    if (REQUIREMENT_STATUS[r.status].terminal) throw precondition('Closed requirements cannot be edited.');
    validateReq(args);
    const a = numFields(pick(args, REQ_FIELDS));
    const changed = Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(r[k]));
    if (!changed.length) return requirementDetail(r, ctx);
    Object.assign(r, a);
    r.version++; r.updatedAt = nowIso();
    const material = changed.some((k) => MATERIAL_FIELDS.includes(k));
    if (['confirmed', 'on_hold'].includes(r.status) && material) {
      const open = (r.slaPauses || []).find((p) => !p.to); if (open) open.to = nowIso();
      r.status = 'submitted'; r.revisionPending = true; r.submittedAt = nowIso();
      (r.slaPauses ||= []).push({ from: nowIso(), to: null, reason: 'Revised brief awaiting re-confirmation' });
      hist(r, ctx, `Brief revised (${changed.join(', ')}) — awaiting TALHEX re-confirmation`);
      h.audit(ctx, 'requirement.revised', 'requirement', r.id, { changed });
      h.notify([r.recruiterUserId, ...h.talhexHrUserIds(r.companyId)], `${h.company(r.companyId).displayName} revised “${r.title}” — re-confirmation needed`, `/hr/requirements/${r.id}`, 'action');
    } else {
      hist(r, ctx, `Updated: ${changed.join(', ')}`);
      h.audit(ctx, 'requirement.updated', 'requirement', r.id, { changed });
    }
    return requirementDetail(r, ctx);
  };

  api['requirements.submit'] = (ctx, { id } = {}) => {
    requireRole(ctx, 'company_admin', 'hiring_manager');
    const r = policy.assertRequirement(ctx, h.req(id));
    if (r.status !== 'draft') throw precondition('Only drafts can be submitted.');
    required(r, ['title', 'location', 'workModel']);
    r.status = 'submitted'; r.submittedAt = nowIso(); r.updatedAt = nowIso();
    hist(r, ctx, 'Submitted to TALHEX for confirmation');
    h.audit(ctx, 'requirement.submitted', 'requirement', r.id, {});
    h.notify(h.talhexHrUserIds(r.companyId), `New requirement from ${h.company(r.companyId).displayName}: ${r.title}`, `/hr/requirements/${r.id}`, 'action');
    return requirementDetail(r, ctx);
  };

  api['requirements.close'] = (ctx, { id, reason, outcome = 'closed' } = {}) => {
    requireRole(ctx, 'company_admin', 'talhex_hr');
    const r = policy.assertRequirement(ctx, h.req(id));
    if (REQUIREMENT_STATUS[r.status].terminal) throw precondition('Requirement is already closed.');
    if (!reason) throw invalid('Give a reason for closing.', { fields: ['reason'] });
    r.status = outcome === 'cancelled' ? 'cancelled' : 'closed'; r.updatedAt = nowIso(); r.closedAt = nowIso();
    const open = (r.slaPauses || []).find((p) => !p.to); if (open) open.to = nowIso();
    for (const app of appsOf(r.id).filter((a) => OPEN_STAGES.includes(a.stage))) closeApplication(ctx, app, 'closed', `Requirement ${r.status}: ${reason}`);
    hist(r, ctx, `${REQUIREMENT_STATUS[r.status].label}: ${reason}`);
    h.audit(ctx, 'requirement.closed', 'requirement', r.id, { reason, outcome: r.status });
    return requirementDetail(r, ctx);
  };

  api['requirements.assignHiringManagers'] = (ctx, { id, userIds = [] } = {}) => {
    requireRole(ctx, 'company_admin');
    const r = policy.assertRequirement(ctx, h.req(id));
    const allowed = h.companyUserIds(r.companyId, ['hiring_manager', 'company_admin']);
    r.hiringManagerUserIds = userIds.filter((u) => allowed.includes(u));
    hist(r, ctx, `Hiring managers: ${r.hiringManagerUserIds.map(h.userName).join(', ') || 'none'}`);
    h.audit(ctx, 'requirement.hiring_managers', 'requirement', r.id, { userIds: r.hiringManagerUserIds });
    return requirementDetail(r, ctx);
  };

  // ---------------------------------------------------------------- applications & dossiers (shared reads)
  api['applications.list'] = (ctx, { requirementId } = {}) => {
    const r = policy.assertRequirement(ctx, h.req(requirementId));
    const apps = appsOf(r.id);
    return isCompany(ctx) ? apps.filter((a) => policy.clientCanSeeApplication(ctx, a)).map(clientRow) : apps.map(talhexRow);
  };

  api['dossier.get'] = (ctx, { applicationId } = {}) => {
    const app = getApp(ctx, applicationId);
    if (ctx.role === 'candidate') throw forbidden('Use your application page to see your own information.');
    const out = isCompany(ctx) ? buildClientDossier(app) : buildTalhexDossier(app);
    if (isCompany(ctx)) {
      out.allowedActions = clientAllowedActions(ctx, app);
      // Link a hired candidate to their employee record, when this viewer may open it.
      const emp = app.stage === 'hired' ? db.employments.find((e) => e.applicationId === app.id) : null;
      out.employmentId = emp && policy.canViewEmployment(ctx, emp) ? emp.id : null;
    }
    if (ctx.role === 'super_admin' || isCompany(ctx)) h.audit(ctx, 'dossier.viewed', 'application', app.id, { audience: out.audience, breakGlass: ctx.role === 'super_admin' || undefined }, app.companyId);
    return out;
  };
  api['dossier.compare'] = (ctx, { applicationIds = [] } = {}) => {
    requireRole(ctx, 'company_admin', 'hiring_manager', 'talhex_recruiter', 'talhex_hr');
    if (applicationIds.length < 2 || applicationIds.length > 4) throw invalid('Select 2 to 4 candidates to compare.');
    return applicationIds.map((id) => { const app = getApp(ctx, id); return isCompany(ctx) ? buildClientDossier(app) : buildTalhexDossier(app); });
  };

  function clientAllowedActions(ctx, app) {
    const admin = ctx.role === 'company_admin';
    const proceed = app.candidateDecision?.status === 'proceed';
    const latestIv = app.interviews[app.interviews.length - 1];
    return {
      feedback: ['shortlisted', 'interview'].includes(app.stage),
      requestInterview: ['shortlisted', 'interview'].includes(app.stage) && proceed && !(latestIv && ['requested', 'scheduled'].includes(latestIv.status)),
      requestInterviewBlockedReason: !proceed && app.stage === 'shortlisted' ? 'Available once the candidate confirms interest.' : null,
      interviewFeedback: app.interviews.some((iv) => iv.status === 'scheduled'),
      reject: ['shortlisted', 'interview'].includes(app.stage) || (app.stage === 'offer' && app.offer?.status !== 'accepted'),
      approveOffer: admin && app.stage === 'interview' && app.interviews.some((iv) => iv.status === 'completed'),
      approveOfferBlockedReason: !admin ? 'Only a company admin can authorise offers.' : app.stage === 'interview' && !app.interviews.some((iv) => iv.status === 'completed') ? 'Record interview feedback first.' : null,
      confirmHire: admin && app.stage === 'offer' && app.offer?.status === 'accepted',
    };
  }

  // ---------------------------------------------------------------- client decisions
  api['client.feedback'] = (ctx, { applicationId, decision, comment } = {}) => {
    const app = clientApp(ctx, applicationId);
    if (!CLIENT_FEEDBACK[decision]) throw invalid('Choose interested, on hold or not suitable.');
    if (!['shortlisted', 'interview'].includes(app.stage)) throw precondition('Feedback is not available at this stage.');
    app.clientFeedback.push({ id: uid('fb'), decision, comment: comment || '', by: ctx.userId, at: nowIso() });
    touch(app);
    h.audit(ctx, 'application.client_feedback', 'application', app.id, { decision });
    h.notify(app.recruiterUserId, `${h.company(app.companyId).displayName} feedback on ${app.ref}: ${CLIENT_FEEDBACK[decision].label}`, `/hr/applications/${app.id}`);
    return buildClientDossier(app);
  };

  api['client.requestInterview'] = (ctx, { applicationId, slots = [], mode = 'Video call', panel = [], notes = '', round } = {}) => {
    const app = clientApp(ctx, applicationId);
    if (!['shortlisted', 'interview'].includes(app.stage)) throw precondition('Interviews can be requested for shortlisted candidates.');
    if (app.candidateDecision?.status !== 'proceed') throw precondition('Waiting for the candidate to confirm interest in this role.');
    const valid = slots.filter((s) => s && !Number.isNaN(Date.parse(s)) && s > nowIso());
    if (!valid.length) throw invalid('Propose at least one future interview slot.', { fields: ['slots'] });
    const iv = { id: uid('iv'), round: round || `Interview round ${app.interviews.length + 1}`, status: 'requested', slots: valid.sort(), mode, panel, notes, requestedBy: ctx.userId, requestedAt: nowIso(), scheduledAt: null, feedback: [] };
    app.interviews.push(iv);
    if (app.stage === 'shortlisted') setStage(ctx, app, 'interview', 'Client requested interview', true); else touch(app);
    h.audit(ctx, 'application.interview_requested', 'application', app.id, { interviewId: iv.id, slots: valid.length });
    const cu = h.userForPerson(app.personId);
    if (cu) h.notify(cu.id, `Interview requested for ${h.req(app.requirementId).title} — choose a slot`, `/talent-portal/applications/${app.id}`, 'action');
    h.notify(app.recruiterUserId, `Interview requested for ${app.ref}`, `/hr/applications/${app.id}`);
    return buildClientDossier(app);
  };

  function interviewFeedback(ctx, app, { interviewId, outcome, notes }) {
    const iv = app.interviews.find((x) => x.id === interviewId);
    if (!iv) throw notFound('Interview not found.');
    if (!['scheduled', 'completed'].includes(iv.status)) throw precondition('Feedback can be added once the interview is scheduled.');
    if (!['positive', 'neutral', 'negative'].includes(outcome)) throw invalid('Choose an outcome.');
    if (!notes || notes.trim().length < 10) throw invalid('Add at least a short note (10+ characters).', { fields: ['notes'] });
    iv.feedback.push({ id: uid('ivf'), by: ctx.userId, outcome, notes: notes.trim(), at: nowIso() });
    iv.status = 'completed';
    touch(app);
    h.audit(ctx, 'application.interview_feedback', 'application', app.id, { interviewId, outcome });
  }
  api['client.interviewFeedback'] = (ctx, args = {}) => { const app = clientApp(ctx, args.applicationId); interviewFeedback(ctx, app, args); return buildClientDossier(app); };
  api['hr.interviewFeedback'] = (ctx, args = {}) => { const app = talhexApp(ctx, args.applicationId); interviewFeedback(ctx, app, args); return buildTalhexDossier(app); };

  api['client.reject'] = (ctx, { applicationId, reason } = {}) => {
    const app = clientApp(ctx, applicationId);
    if (!reason || reason.trim().length < 5) throw invalid('Give a short reason — it helps TALHEX refine the search.', { fields: ['reason'] });
    if (app.stage === 'offer' && app.offer?.status === 'accepted') throw precondition('The candidate has accepted the offer. Contact TALHEX HR to reverse an accepted offer.');
    closeApplication(ctx, app, 'rejected', reason.trim());
    return { ok: true, ref: app.ref };
  };

  api['client.approveOffer'] = (ctx, { applicationId, designation, ctc, joiningDate, notes } = {}) => {
    const app = clientApp(ctx, applicationId, ['company_admin']);
    if (app.stage !== 'interview') throw precondition('Offers follow the interview stage.');
    if (!app.interviews.some((iv) => iv.status === 'completed')) throw precondition('Record interview feedback before authorising an offer.');
    required({ designation, ctc, joiningDate }, ['designation', 'ctc', 'joiningDate']);
    if (Number(ctc) <= 0) throw invalid('Enter the annual CTC in rupees.', { fields: ['ctc'] });
    if (joiningDate < localDate(nowIso())) throw invalid('Joining date cannot be in the past.', { fields: ['joiningDate'] });
    app.offer = { status: 'extended', designation, ctc: Number(ctc), joiningDate, notes: notes || '', approvedBy: ctx.userId, approvedAt: nowIso(), respondedAt: null };
    setStage(ctx, app, 'offer', 'Offer authorised by client', true);
    h.audit(ctx, 'application.offer_approved', 'application', app.id, { designation, joiningDate });
    const cu = h.userForPerson(app.personId);
    if (cu) h.notify(cu.id, `You have an offer from ${h.company(app.companyId).displayName} — review and respond`, `/talent-portal/applications/${app.id}`, 'action');
    h.notify([app.recruiterUserId, ...h.talhexHrUserIds(app.companyId)], `Offer authorised for ${app.ref} (${h.req(app.requirementId).title})`, `/hr/applications/${app.id}`);
    return buildClientDossier(app);
  };

  /**
   * Hire confirmation. Idempotent: the employment record is unique per application, so a retry
   * (double-click, network retry, second approver) returns the existing record instead of a duplicate.
   */
  api['hire.confirm'] = (ctx, { applicationId, startDate, idempotencyKey } = {}) => {
    requireRole(ctx, 'company_admin', 'talhex_hr');
    const app = getApp(ctx, applicationId);
    if (isCompany(ctx) && !policy.clientCanSeeApplication(ctx, app)) throw notFound('Application not found.');
    const existing = db.employments.find((e) => e.applicationId === app.id);
    if (existing) {
      h.audit(ctx, 'employment.hire_retry_ignored', 'employment', existing.id, { applicationId: app.id, idempotencyKey: idempotencyKey || null }, app.companyId);
      return { employment: employmentView(existing), duplicate: true };
    }
    if (app.stage !== 'offer' || app.offer?.status !== 'accepted') throw precondition('Hire can be confirmed after the candidate accepts the offer.');
    const start = startDate || app.offer.joiningDate;
    if (!start) throw invalid('Enter the start date.', { fields: ['startDate'] });
    const person = h.person(app.personId);
    const req = h.req(app.requirementId);
    const company = h.company(app.companyId);
    let user = h.userForPerson(person.id);
    if (!user) { user = { id: uid('usr'), email: person.email, name: person.fullName, personId: person.id, status: 'invited', createdAt: nowIso() }; db.users.push(user); }
    const prefix = company.displayName.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
    const emp = {
      id: uid('emp'), employeeCode: `${prefix}-${h.pad(100 + h.next(`emp_${company.id}`), 4)}`, personId: person.id, userId: user.id, companyId: company.id, applicationId: app.id,
      title: app.offer.designation, department: req.department, managerUserId: (req.hiringManagerUserIds || [])[0] || null, workModel: req.workModel, location: req.location,
      startDate: start, status: start > localDate(nowIso()) ? 'pending_start' : 'active', source: 'talhex_recruitment', createdBy: ctx.userId, createdAt: nowIso(), version: 1, idempotencyKey: idempotencyKey || null,
    };
    db.employments.push(emp);
    db.memberships.push({ id: uid('mem'), userId: user.id, role: 'employee', companyId: company.id, employmentId: emp.id, title: emp.title, status: 'active', createdAt: nowIso() });
    for (const t of ONBOARDING_TEMPLATE) db.onboardingTasks.push({ id: uid('task'), employmentId: emp.id, companyId: company.id, ...t, dueDate: addDays(start, t.dueOffset), status: 'pending', completedAt: null, completedBy: null });
    for (const [type, lt] of Object.entries(LEAVE_TYPES)) db.leaveBalances.push({ id: uid('lb'), employmentId: emp.id, companyId: company.id, type, label: lt.label, total: lt.total, used: 0 });
    app.offer.hiredAt = nowIso();
    setStage(ctx, app, 'hired', 'Hire confirmed', true);
    h.audit(ctx, 'employment.created', 'employment', emp.id, { applicationId: app.id, personId: person.id, startDate: start }, company.id);
    h.notify(user.id, `Welcome to ${company.displayName}! Your employee workspace is ready — start your onboarding checklist.`, '/employee', 'success');
    h.notify(h.companyUserIds(company.id), `Hire confirmed: ${person.fullName} joins as ${emp.title} on ${start}`, `/company/employees/${emp.id}`, 'success');
    h.notify([app.recruiterUserId, ...h.talhexHrUserIds(company.id)], `Hire confirmed: ${person.fullName} joins ${company.displayName} as ${emp.title} on ${start}`, `/hr/applications/${app.id}`, 'success');
    const hires = appsOf(req.id).filter((a) => a.stage === 'hired').length;
    if (hires >= (req.openings || 1)) {
      req.status = 'filled'; req.updatedAt = nowIso();
      hist(req, ctx, 'All openings filled');
      for (const other of appsOf(req.id).filter((a) => OPEN_STAGES.includes(a.stage))) closeApplication(ctx, other, 'closed', 'Position filled');
    }
    return { employment: employmentView(emp), duplicate: false };
  };
  function employmentView(e) { return { ...e, personName: h.person(e.personId)?.fullName, companyName: h.company(e.companyId)?.displayName, managerName: e.managerUserId ? h.userName(e.managerUserId) : null }; }
  h.employmentView = employmentView;

  // ---------------------------------------------------------------- TALHEX: requirement handling
  const talhexReq = (ctx, id, roles = ['talhex_hr', 'talhex_recruiter']) => { requireRole(ctx, roles); return policy.assertRequirement(ctx, h.req(id)); };

  api['hr.recruiters'] = (ctx) => {
    requireRole(ctx, 'talhex_hr', 'talhex_recruiter', 'super_admin');
    return db.memberships.filter((m) => m.role === 'talhex_recruiter' && m.status === 'active').map((m) => ({ userId: m.userId, name: h.userName(m.userId),
      openRequirements: db.requirements.filter((r) => r.recruiterUserId === m.userId && ACTIVE_REQUIREMENT_STATUSES.includes(r.status)).length,
      openApplications: db.applications.filter((a) => a.recruiterUserId === m.userId && OPEN_STAGES.includes(a.stage)).length }));
  };

  api['hr.confirmRequirement'] = (ctx, { id, recruiterUserId, publicSummary, note } = {}) => {
    const r = talhexReq(ctx, id, ['talhex_hr']);
    if (r.status !== 'submitted') throw precondition('Only submitted requirements can be confirmed.');
    const company = h.company(r.companyId);
    if (company.serviceStatus !== 'active') throw precondition(`${company.displayName}'s service is not active yet (${company.serviceStatus.replace('_', ' ')}). Confirm the quote/payment before starting the SLA.`);
    const rec = recruiterUserId || r.recruiterUserId;
    if (!rec || !db.memberships.some((m) => m.userId === rec && m.role === 'talhex_recruiter' && m.status === 'active')) throw invalid('Assign a TALHEX recruiter.', { fields: ['recruiterUserId'] });
    const wasRevision = !!r.revisionPending;
    const open = (r.slaPauses || []).find((p) => !p.to); if (open) open.to = nowIso();
    r.recruiterUserId = rec; r.status = 'confirmed'; r.confirmedAt = nowIso(); r.updatedAt = nowIso(); r.revisionPending = false;
    if (!wasRevision || (db.settings.slaCalendar.revisionRule === 'restart' && !r.firstShortlistAt)) { r.slaStartAt = nowIso(); r.slaPauses = []; }
    r.publicSummary = publicSummary || r.publicSummary || defaultPublicSummary(r, company);
    const sla = h.sla(r);
    hist(r, ctx, `${wasRevision ? 'Revised brief re-confirmed' : 'Brief confirmed'}; recruiter ${h.userName(rec)}; target shortlist ${sla.earliest}–${sla.due}${note ? ` — ${note}` : ''}`);
    h.audit(ctx, 'requirement.confirmed', 'requirement', r.id, { recruiterUserId: rec, due: sla.due, revision: wasRevision }, r.companyId);
    h.notify([...h.companyUserIds(r.companyId), ...(r.hiringManagerUserIds || [])], `TALHEX confirmed “${r.title}”. Target first shortlist: ${sla.earliest} to ${sla.due}. Recruiter: ${h.userName(rec)}.`, `/company/recruitment/${r.id}`, 'success');
    h.notify(rec, `You are assigned to ${company.displayName}: ${r.title} (shortlist due ${sla.due})`, `/hr/requirements/${r.id}`, 'action');
    return requirementDetail(r, ctx);
  };
  function defaultPublicSummary(r, company) {
    return { title: r.title, function: r.department, seniority: r.experienceMin >= 8 ? 'Senior' : r.experienceMin >= 4 ? 'Mid-level' : 'Early career', city: r.location, workModel: r.workModel,
      experienceBand: `${r.experienceMin}–${r.experienceMax} years`, industry: company.industry ? `${company.industry} company` : 'Confidential' };
  }

  api['hr.assignRecruiter'] = (ctx, { id, recruiterUserId } = {}) => {
    const r = talhexReq(ctx, id, ['talhex_hr']);
    if (!db.memberships.some((m) => m.userId === recruiterUserId && m.role === 'talhex_recruiter' && m.status === 'active')) throw invalid('Choose a recruiter.');
    r.recruiterUserId = recruiterUserId; r.updatedAt = nowIso();
    for (const a of appsOf(r.id).filter((x) => OPEN_STAGES.includes(x.stage))) a.recruiterUserId = recruiterUserId;
    hist(r, ctx, `Recruiter assigned: ${h.userName(recruiterUserId)}`);
    h.audit(ctx, 'requirement.recruiter_assigned', 'requirement', r.id, { recruiterUserId }, r.companyId);
    h.notify(recruiterUserId, `You are assigned to ${h.company(r.companyId).displayName}: ${r.title}`, `/hr/requirements/${r.id}`, 'action');
    return requirementDetail(r, ctx);
  };
  api['hr.holdRequirement'] = (ctx, { id, reason } = {}) => {
    const r = talhexReq(ctx, id);
    if (r.status !== 'confirmed') throw precondition('Only active requirements can be put on hold.');
    if (!reason) throw invalid('Say what client input is needed.', { fields: ['reason'] });
    r.status = 'on_hold'; r.updatedAt = nowIso();
    (r.slaPauses ||= []).push({ from: nowIso(), to: null, reason });
    hist(r, ctx, `On hold — SLA paused: ${reason}`);
    h.audit(ctx, 'requirement.on_hold', 'requirement', r.id, { reason }, r.companyId);
    h.notify([...h.companyUserIds(r.companyId), ...(r.hiringManagerUserIds || [])], `“${r.title}” is on hold — TALHEX needs: ${reason}`, `/company/recruitment/${r.id}`, 'action');
    return requirementDetail(r, ctx);
  };
  api['hr.resumeRequirement'] = (ctx, { id, note } = {}) => {
    const r = talhexReq(ctx, id);
    if (r.status !== 'on_hold') throw precondition('Requirement is not on hold.');
    const open = (r.slaPauses || []).find((p) => !p.to); if (open) open.to = nowIso();
    r.status = 'confirmed'; r.updatedAt = nowIso();
    hist(r, ctx, `Resumed — SLA running${note ? `: ${note}` : ''}. New due date ${h.sla(r).due}`);
    h.audit(ctx, 'requirement.resumed', 'requirement', r.id, {}, r.companyId);
    return requirementDetail(r, ctx);
  };
  api['hr.setListing'] = (ctx, { id, listed, publicSummary } = {}) => {
    const r = talhexReq(ctx, id, ['talhex_hr']);
    if (publicSummary) r.publicSummary = pick(publicSummary, ['title', 'function', 'seniority', 'city', 'workModel', 'experienceBand', 'industry']);
    if (listed !== undefined) {
      if (listed && r.status !== 'confirmed') throw precondition('Only confirmed requirements can be listed.');
      r.listedOnTalentPage = !!listed;
    }
    r.updatedAt = nowIso();
    hist(r, ctx, `Anonymised talent-page listing ${r.listedOnTalentPage ? 'on' : 'off'}`);
    h.audit(ctx, 'requirement.listing_changed', 'requirement', r.id, { listed: r.listedOnTalentPage }, r.companyId);
    return requirementDetail(r, ctx);
  };

  // ---------------------------------------------------------------- TALHEX: talent pool
  const talhexOnly = (ctx) => requireRole(ctx, 'talhex_recruiter', 'talhex_hr');
  api['hr.talentSearch'] = (ctx, { q = '' } = {}) => {
    talhexOnly(ctx);
    const term = q.trim().toLowerCase();
    return db.persons.filter((p) => {
      if (!term) return true;
      const prof = h.profile(p.id) || {};
      return [p.fullName, p.email, p.city, prof.headline, ...(prof.skills || [])].some((v) => String(v || '').toLowerCase().includes(term));
    }).filter((p) => h.profile(p.id)).slice(0, 100).map((p) => {
      const prof = h.profile(p.id);
      const apps = db.applications.filter((a) => a.personId === p.id);
      return { personId: p.id, fullName: p.fullName, email: p.email, city: p.city, headline: prof.headline, experienceYears: prof.experienceYears, skills: prof.skills || [],
        openApplications: apps.filter((a) => OPEN_STAGES.includes(a.stage)).length, totalApplications: apps.length, employed: db.employments.some((e) => e.personId === p.id && e.status !== 'exited'),
        hasAccount: !!h.userForPerson(p.id), updatedAt: prof.updatedAt };
    });
  };
  api['hr.talent'] = (ctx, { personId } = {}) => {
    talhexOnly(ctx);
    const p = h.person(personId); if (!p) throw notFound('Talent profile not found.');
    const prof = h.profile(personId) || {};
    const cv = currentCv(personId);
    return { person: p, profile: prof, hasAccount: !!h.userForPerson(personId), cv: cv ? { id: cv.id, filename: cv.filename, version: cvVersion(cv).v, scanStatus: cvVersion(cv).scanStatus, uploadedAt: cvVersion(cv).uploadedAt } : null,
      // Applications for clients the caller cannot access are redacted to stage only (no client or role details).
      applications: db.applications.filter((a) => a.personId === personId).map((a) => (policy.talhexCanSeeApplication(ctx, a)
        ? { ...talhexRow(a), visibleToYou: true }
        : { applicationId: null, ref: a.ref, stage: a.stage, stageLabel: STAGE[a.stage].label, stageTone: STAGE[a.stage].tone, updatedAt: a.updatedAt, visibleToYou: false })),
      employments: db.employments.filter((e) => e.personId === personId).map((e) => ({ id: e.id, companyName: h.company(e.companyId)?.displayName, title: e.title, status: e.status, startDate: e.startDate })) };
  };
  api['hr.createTalent'] = (ctx, args = {}) => {
    talhexOnly(ctx);
    required(args, ['fullName', 'email']);
    const email = args.email.trim().toLowerCase();
    const phoneDigits = String(args.phone || '').replace(/\D/g, '').slice(-10);
    const dup = db.persons.find((p) => p.email.toLowerCase() === email || (phoneDigits.length === 10 && String(p.phone || '').replace(/\D/g, '').slice(-10) === phoneDigits));
    if (dup && !args.linkExisting) return { status: 'duplicate_found', duplicate: { personId: dup.id, fullName: dup.fullName, email: dup.email, matchedOn: dup.email.toLowerCase() === email ? 'email' : 'phone' } };
    if (dup) return { status: 'linked_existing', personId: dup.id };
    const p = { id: uid('per'), fullName: args.fullName.trim(), email, phone: args.phone || '', city: args.city || '', createdAt: nowIso(), createdBy: ctx.userId };
    db.persons.push(p);
    db.profiles.push({ personId: p.id, headline: args.headline || '', currentEmployer: args.currentEmployer || '', experienceYears: Number(args.experienceYears) || 0, skills: args.skills || [], summary: args.summary || '',
      education: args.education || '', noticePeriodDays: args.noticePeriodDays != null ? Number(args.noticePeriodDays) : null, currentCtc: args.currentCtc ? Number(args.currentCtc) : null, expectedCtc: args.expectedCtc ? Number(args.expectedCtc) : null,
      blockedCompanies: [], experience: [], source: 'recruiter_sourced', updatedAt: nowIso() });
    h.audit(ctx, 'talent.registered', 'person', p.id, { source: 'recruiter' }, null);
    return { status: 'created', personId: p.id };
  };

  api['hr.addToRequirement'] = (ctx, { personId, requirementId, source = 'sourced' } = {}) => {
    talhexOnly(ctx);
    const r = policy.assertRequirement(ctx, h.req(requirementId));
    if (!['confirmed', 'on_hold'].includes(r.status)) throw precondition('Add candidates once the brief is confirmed.');
    const p = h.person(personId); if (!p) throw notFound('Talent profile not found.');
    if (db.applications.some((a) => a.personId === personId && a.requirementId === r.id && OPEN_STAGES.includes(a.stage))) throw conflict('This candidate already has an open application for this requirement.');
    const company = h.company(r.companyId);
    const prof = h.profile(personId) || {};
    if ((prof.blockedCompanies || []).some((b) => b && [company.displayName, company.legalName].some((n) => n.toLowerCase().includes(b.toLowerCase())))) throw precondition('The candidate has asked not to be considered for this company.');
    const app = createApplication(ctx, p, r, source);
    return talhexRow(app);
  };
  function createApplication(ctx, person, r, source) {
    const app = {
      id: uid('app'), ref: `TX-${h.pad(1000 + h.next('app'))}`, personId: person.id, requirementId: r.id, companyId: r.companyId, recruiterUserId: r.recruiterUserId || (isTalhex(ctx) ? ctx.userId : null), source,
      stage: 'sourcing', stageHistory: [{ from: null, to: 'sourcing', at: nowIso(), by: ctx.userId, note: source === 'talent_portal' ? 'Candidate expressed interest' : 'Sourced by recruiter', public: false }],
      consent: null, screening: null, assessments: [], assessmentWaiver: null, recommendation: null, dossier: { versions: [] }, dossierDirty: false,
      candidateDecision: null, clientFeedback: [], interviews: [], offer: null, closedReason: null, closedAt: null, retentionUntil: null, createdAt: nowIso(), updatedAt: nowIso(),
    };
    db.applications.push(app);
    h.audit(ctx, 'application.created', 'application', app.id, { personId: person.id, requirementId: r.id, source }, r.companyId);
    const cu = h.userForPerson(person.id);
    if (cu && source !== 'talent_portal') h.notify(cu.id, `TALHEX is considering you for a ${r.publicSummary?.title || 'new'} role. Review what you consent to share.`, `/talent-portal/applications/${app.id}`, 'action');
    if (source === 'talent_portal' && app.recruiterUserId) h.notify(app.recruiterUserId, `${person.fullName} expressed interest in ${r.title}`, `/hr/applications/${app.id}`, 'action');
    return app;
  }
  h.createApplication = createApplication;

  api['hr.application'] = (ctx, { applicationId } = {}) => buildTalhexDossier(talhexApp(ctx, applicationId));

  api['hr.recordConsent'] = (ctx, { applicationId, method, fields = {}, note } = {}) => {
    const app = talhexApp(ctx, applicationId);
    if (!OPEN_STAGES.includes(app.stage)) throw precondition('Application is closed.');
    if (!['phone', 'email', 'in_person', 'portal'].includes(method)) throw invalid('Record how consent was obtained.', { fields: ['method'] });
    if (!fields.profile) throw invalid('Consent to share the experience & skills summary is required for any shortlist.');
    if (!note || note.trim().length < 5) throw invalid('Add evidence of consent (e.g. date and channel).', { fields: ['note'] });
    const clean = Object.fromEntries(CONSENT_FIELDS.map((f) => [f.key, !!fields[f.key]]));
    app.consent = { fields: clean, method, note: note.trim(), recordedAt: nowIso(), recordedBy: ctx.userId, noticeVersion: 'privacy-notice-2026-12', history: [...(app.consent?.history || []), { at: nowIso(), by: ctx.userId, fields: clean, method }] };
    touch(app);
    h.audit(ctx, 'application.consent_recorded', 'application', app.id, { method, fields: clean }, app.companyId);
    return buildTalhexDossier(app);
  };

  api['hr.moveStage'] = (ctx, { applicationId, to, note } = {}) => {
    const app = talhexApp(ctx, applicationId);
    const allowed = { sourcing: 'screening', screening: 'assessment' };
    if (allowed[app.stage] !== to) throw precondition(`Use the dedicated action to move from ${STAGE[app.stage].label} to ${STAGE[to]?.label || to}.`);
    if (to === 'screening' && !app.consent) throw precondition('Record candidate consent before screening.');
    if (to === 'assessment' && app.screening?.outcome !== 'pass') throw precondition('Screening must be passed before assessment.');
    setStage(ctx, app, to, note);
    return buildTalhexDossier(app);
  };

  api['hr.recordScreening'] = (ctx, { applicationId, outcome, summary, checks = [] } = {}) => {
    const app = talhexApp(ctx, applicationId);
    if (!['screening', 'assessment'].includes(app.stage)) throw precondition('Move the candidate to screening first.');
    if (!SCREENING_OUTCOMES[outcome]) throw invalid('Choose a screening outcome.');
    if (!summary || summary.trim().length < 20) throw invalid('Write a screening summary (20+ characters).', { fields: ['summary'] });
    app.screening = { outcome, summary: summary.trim(), checks: checks.filter((c) => c?.name).map((c) => ({ name: c.name, result: c.result || 'Verified' })), at: nowIso(), by: ctx.userId };
    markDirty(app);
    h.audit(ctx, 'application.screening_recorded', 'application', app.id, { outcome }, app.companyId);
    return buildTalhexDossier(app);
  };

  api['hr.addAssessment'] = (ctx, { applicationId, name, type, score, maxScore, result, source, notes } = {}) => {
    const app = talhexApp(ctx, applicationId);
    if (!['screening', 'assessment'].includes(app.stage)) throw precondition('Assessments are recorded during screening or assessment.');
    required({ name, type, score, maxScore, result, source }, ['name', 'type', 'score', 'maxScore', 'result', 'source']);
    if (Number(score) < 0 || Number(score) > Number(maxScore)) throw invalid('Score must be between 0 and the maximum.', { fields: ['score'] });
    app.assessments.push({ id: uid('as'), name, type, score: Number(score), maxScore: Number(maxScore), result, source, notes: notes || '', at: nowIso(), by: ctx.userId });
    markDirty(app);
    h.audit(ctx, 'application.assessment_recorded', 'application', app.id, { name, result }, app.companyId);
    return buildTalhexDossier(app);
  };
  api['hr.waiveAssessment'] = (ctx, { applicationId, reason } = {}) => {
    const app = talhexApp(ctx, applicationId);
    if (!reason || reason.trim().length < 10) throw invalid('Explain why no assessment is needed (10+ characters).', { fields: ['reason'] });
    app.assessmentWaiver = { reason: reason.trim(), at: nowIso(), by: ctx.userId };
    markDirty(app);
    h.audit(ctx, 'application.assessment_waived', 'application', app.id, { reason }, app.companyId);
    return buildTalhexDossier(app);
  };
  api['hr.setRecommendation'] = (ctx, { applicationId, text } = {}) => {
    const app = talhexApp(ctx, applicationId);
    if (!text || text.trim().length < 20) throw invalid('Write a recommendation (20+ characters).', { fields: ['text'] });
    app.recommendation = { text: text.trim(), at: nowIso(), by: ctx.userId };
    markDirty(app);
    h.audit(ctx, 'application.recommendation', 'application', app.id, {}, app.companyId);
    return buildTalhexDossier(app);
  };
  api['hr.reject'] = (ctx, { applicationId, reason } = {}) => {
    const app = talhexApp(ctx, applicationId);
    if (!reason || reason.trim().length < 5) throw invalid('Record a reason.', { fields: ['reason'] });
    closeApplication(ctx, app, 'rejected', reason.trim());
    return buildTalhexDossier(app);
  };

  api['hr.shortlistChecks'] = (ctx, { applicationId } = {}) => { const app = talhexApp(ctx, applicationId); const checks = shortlistChecks(app, ctx); return { checks, ok: checks.every((c) => c.ok) }; };

  api['hr.approveDossier'] = (ctx, { applicationId } = {}) => {
    const app = talhexApp(ctx, applicationId);
    if (!OPEN_STAGES.includes(app.stage)) throw precondition('Application is closed.');
    if (!app.consent) throw precondition('Record consent first.');
    if (!app.screening) throw precondition('Record screening first.');
    if (!app.recommendation) throw precondition('Write the recruiter recommendation first.');
    const snap = liveSnapshot(app);
    const version = (latestVersion(app)?.version || 0) + 1;
    app.dossier.versions.push({ version, approvedAt: nowIso(), approvedBy: ctx.userId, snapshot: snap });
    app.dossierDirty = false; touch(app);
    h.audit(ctx, 'application.dossier_approved', 'application', app.id, { version }, app.companyId);
    if (policy.activeGrant('client_dossier', { applicationId: app.id })) h.notify([...h.companyUserIds(app.companyId), ...(h.req(app.requirementId).hiringManagerUserIds || [])], `Updated dossier (v${version}) available for ${app.ref}`, `/company/recruitment/${app.requirementId}/candidates/${app.id}`);
    return buildTalhexDossier(app);
  };

  /** The shortlist gate: grants candidate read access to company + role, and releases the consented dossier to the client. Both grants are logged. */
  api['hr.approveShortlist'] = (ctx, { applicationId } = {}) => {
    const app = talhexApp(ctx, applicationId);
    const checks = shortlistChecks(app, ctx);
    const failing = checks.filter((c) => !c.ok);
    if (failing.length) throw precondition(`Shortlist blocked: ${failing.map((c) => c.label).join('; ')}.`, { checks });
    const req = h.req(app.requirementId);
    setStage(ctx, app, 'shortlisted', 'Shortlist approved by TALHEX', true);
    app.candidateDecision = { status: 'pending', at: null };
    grant(ctx, 'candidate_role', app, 'Shortlisted — candidate may view the company profile and full role details');
    grant(ctx, 'client_dossier', app, 'Shortlisted — consented dossier fields released to the client');
    h.audit(ctx, 'application.shortlisted', 'application', app.id, { dossierVersion: latestVersion(app).version }, app.companyId);
    if (!req.firstShortlistAt) { req.firstShortlistAt = nowIso(); hist(req, ctx, `First structured shortlist delivered — SLA ${h.sla(req).label.toLowerCase()}`); }
    const cu = h.userForPerson(app.personId);
    if (cu) h.notify(cu.id, `Good news — you've been shortlisted. You can now see the company and full role details. Please confirm whether you'd like to proceed.`, `/talent-portal/applications/${app.id}`, 'action');
    h.notify([...h.companyUserIds(app.companyId), ...(req.hiringManagerUserIds || [])], `New shortlisted candidate for ${req.title} (${app.ref})`, `/company/recruitment/${req.id}/candidates/${app.id}`, 'action');
    return buildTalhexDossier(app);
  };

  // ---------------------------------------------------------------- candidate (talent portal) decisions
  function candidateApp(ctx, id) {
    requireRole(ctx, 'candidate');
    const app = h.app(id);
    if (!app || !policy.candidateOwns(ctx, app)) throw notFound('Application not found.');
    return app;
  }
  h.candidateApp = candidateApp;

  function candidateView(app) {
    const req = h.req(app.requirementId);
    const company = h.company(app.companyId);
    const unlocked = policy.candidateRoleUnlocked(app);
    const st = STAGE[app.stage];
    const steps = ['sourcing', 'screening', 'assessment', 'shortlisted', 'interview', 'offer', 'hired'];
    const idx = steps.indexOf(app.stage);
    return {
      id: app.id, ref: app.ref, stage: app.stage, stageLabel: st.candidateLabel, stageTone: st.tone, terminal: !!st.terminal, unlocked,
      progress: steps.map((s, i) => ({ id: s, label: STAGE[s].candidateLabel, state: idx === -1 ? 'closed' : i < idx ? 'done' : i === idx ? 'current' : 'upcoming' })),
      role: policy.projectRequirementForCandidate(req, company, unlocked),
      // Id of the anonymised public listing (already public via public.openRoles) so the talent portal can mark roles already applied for.
      listedRoleId: req.listedOnTalentPage && req.status === 'confirmed' ? req.id : null,
      consent: app.consent ? { fields: app.consent.fields, method: app.consent.method, recordedAt: app.consent.recordedAt } : null,
      consentRequired: !app.consent && OPEN_STAGES.includes(app.stage),
      candidateDecision: app.candidateDecision, canRespond: app.stage === 'shortlisted' && app.candidateDecision?.status === 'pending',
      interviews: unlocked ? app.interviews.filter((iv) => iv.status !== 'cancelled').map((iv) => ({ id: iv.id, round: iv.round, status: iv.status, slots: iv.slots, scheduledAt: iv.scheduledAt, mode: iv.mode })) : [],
      offer: unlocked && app.offer ? { status: app.offer.status, label: OFFER_STATUS[app.offer.status]?.label, designation: app.offer.designation, ctc: app.offer.ctc, joiningDate: app.offer.joiningDate } : null,
      recruiter: app.recruiterUserId ? { name: h.userName(app.recruiterUserId) } : null,
      timeline: app.stageHistory.map((s) => ({ at: s.at, text: STAGE[s.to].candidateLabel })),
      closed: st.terminal && app.stage !== 'hired' ? { outcome: st.candidateLabel, closedAt: app.closedAt, message: 'This opportunity is closed and role-specific access has been revoked. Your talent profile and history remain available to you.' } : null,
      hired: app.stage === 'hired',
      nextStep: candidateNextStep(app, unlocked),
      createdAt: app.createdAt, updatedAt: app.updatedAt,
    };
  }
  h.candidateView = candidateView;
  function candidateNextStep(app, unlocked) {
    if (!app.consent && OPEN_STAGES.includes(app.stage)) return 'Review and confirm what you consent to share.';
    if (app.stage === 'shortlisted' && app.candidateDecision?.status === 'pending') return 'Review the company and role, then choose Proceed or Decline.';
    const iv = app.interviews.find((x) => x.status === 'requested');
    if (iv && unlocked) return 'Choose an interview slot.';
    if (app.stage === 'offer' && app.offer?.status === 'extended') return 'Review your offer and respond.';
    if (PRE_SHORTLIST.includes(app.stage)) return 'Your TALHEX recruiter is reviewing your profile. Company details unlock if you are shortlisted.';
    if (app.stage === 'hired') return 'Switch to your employee workspace to start onboarding.';
    return null;
  }

  api['talent.applications'] = (ctx) => {
    requireRole(ctx, 'candidate');
    return db.applications.filter((a) => a.personId === ctx.personId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(candidateView);
  };
  api['talent.application'] = (ctx, { id } = {}) => candidateView(candidateApp(ctx, id));

  api['talent.giveConsent'] = (ctx, { applicationId, fields = {} } = {}) => {
    const app = candidateApp(ctx, applicationId);
    if (!OPEN_STAGES.includes(app.stage)) throw precondition('Application is closed.');
    if (!fields.profile) throw invalid('Sharing your experience & skills summary is required to be considered.');
    const clean = Object.fromEntries(CONSENT_FIELDS.map((f) => [f.key, !!fields[f.key]]));
    const first = !app.consent;
    app.consent = { fields: clean, method: 'portal', note: 'Given by candidate in talent portal', recordedAt: nowIso(), recordedBy: ctx.userId, noticeVersion: 'privacy-notice-2026-12', history: [...(app.consent?.history || []), { at: nowIso(), by: ctx.userId, fields: clean, method: 'portal' }] };
    touch(app);
    h.audit(ctx, first ? 'application.consent_recorded' : 'application.consent_updated', 'application', app.id, { fields: clean }, app.companyId);
    if (app.recruiterUserId) h.notify(app.recruiterUserId, `${ctx.name} ${first ? 'gave' : 'updated'} consent for ${app.ref}`, `/hr/applications/${app.id}`);
    return candidateView(app);
  };

  api['talent.respond'] = (ctx, { applicationId, decision, note } = {}) => {
    const app = candidateApp(ctx, applicationId);
    if (app.stage !== 'shortlisted' || app.candidateDecision?.status !== 'pending') throw precondition('There is no pending decision for this application.');
    if (decision === 'proceed') {
      app.candidateDecision = { status: 'proceed', at: nowIso(), note: note || '' };
      touch(app);
      h.audit(ctx, 'application.candidate_decision', 'application', app.id, { decision, identityReleased: policy.identityReleased(app) }, app.companyId);
      const req = h.req(app.requirementId);
      h.notify([...h.companyUserIds(app.companyId), ...(req.hiringManagerUserIds || [])], `${app.ref} confirmed interest in ${req.title} — full consented dossier now available`, `/company/recruitment/${req.id}/candidates/${app.id}`, 'action');
      h.notify(app.recruiterUserId, `${ctx.name} will proceed with ${h.company(app.companyId).displayName}`, `/hr/applications/${app.id}`);
    } else if (decision === 'decline') {
      app.candidateDecision = { status: 'declined', at: nowIso(), note: note || '' };
      h.audit(ctx, 'application.candidate_decision', 'application', app.id, { decision }, app.companyId);
      closeApplication(ctx, app, 'withdrawn', 'Candidate declined the opportunity', { notifyCandidate: false });
    } else throw invalid('Choose proceed or decline.');
    return candidateView(app);
  };

  api['talent.scheduleInterview'] = (ctx, { applicationId, interviewId, slot } = {}) => {
    const app = candidateApp(ctx, applicationId);
    if (!policy.candidateRoleUnlocked(app)) throw notFound('Application not found.');
    const iv = app.interviews.find((x) => x.id === interviewId && x.status === 'requested');
    if (!iv) throw notFound('No interview awaiting scheduling.');
    if (!iv.slots.includes(slot)) throw invalid('Choose one of the proposed slots.');
    iv.status = 'scheduled'; iv.scheduledAt = slot; touch(app);
    h.audit(ctx, 'application.interview_scheduled', 'application', app.id, { interviewId, slot }, app.companyId);
    const req = h.req(app.requirementId);
    h.notify(iv.requestedBy, `Interview scheduled for ${app.ref} (${req.title})`, `/company/recruitment/${req.id}/candidates/${app.id}`);
    h.notify(app.recruiterUserId, `Interview scheduled for ${app.ref} (${req.title})`, `/hr/applications/${app.id}`);
    return candidateView(app);
  };

  api['talent.respondOffer'] = (ctx, { applicationId, decision } = {}) => {
    const app = candidateApp(ctx, applicationId);
    if (app.stage !== 'offer' || app.offer?.status !== 'extended') throw precondition('There is no open offer.');
    if (decision === 'accept') {
      app.offer.status = 'accepted'; app.offer.respondedAt = nowIso(); touch(app);
      h.audit(ctx, 'application.offer_response', 'application', app.id, { decision }, app.companyId);
      h.notify(h.companyUserIds(app.companyId), `${ctx.name} accepted the offer for ${h.req(app.requirementId).title} — confirm the hire`, `/company/recruitment/${app.requirementId}/candidates/${app.id}`, 'action');
      h.notify(app.recruiterUserId, `${ctx.name} accepted the offer for ${h.req(app.requirementId).title} — waiting for the client to confirm the hire`, `/hr/applications/${app.id}`);
    } else if (decision === 'decline') {
      app.offer.status = 'declined'; app.offer.respondedAt = nowIso();
      h.audit(ctx, 'application.offer_response', 'application', app.id, { decision }, app.companyId);
      closeApplication(ctx, app, 'withdrawn', 'Offer declined by candidate', { notifyCandidate: false });
    } else throw invalid('Choose accept or decline.');
    return candidateView(app);
  };

  api['talent.withdraw'] = (ctx, { applicationId, reason } = {}) => {
    const app = candidateApp(ctx, applicationId);
    closeApplication(ctx, app, 'withdrawn', reason?.trim() || 'Withdrawn by candidate', { notifyCandidate: false });
    return candidateView(app);
  };

  api['talent.expressInterest'] = (ctx, { requirementId } = {}) => {
    requireRole(ctx, 'candidate');
    const r = h.req(requirementId);
    if (!r || !r.listedOnTalentPage || r.status !== 'confirmed') throw notFound('This role is no longer open.');
    if (db.applications.some((a) => a.personId === ctx.personId && a.requirementId === r.id && OPEN_STAGES.includes(a.stage))) throw conflict('You have already expressed interest in this role.');
    const company = h.company(r.companyId);
    const prof = h.profile(ctx.personId) || {};
    if ((prof.blockedCompanies || []).length && (prof.blockedCompanies || []).some((b) => [company.displayName, company.legalName].some((n) => n.toLowerCase().includes(b.toLowerCase())))) {
      // Do not reveal the company: respond as if unavailable.
      throw notFound('This role is not available to your profile.');
    }
    return candidateView(createApplication(ctx, h.person(ctx.personId), r, 'talent_portal'));
  };

  api['public.openRoles'] = () => db.requirements.filter((r) => r.listedOnTalentPage && r.status === 'confirmed').map((r) => ({ id: r.id, ...policy.projectRequirementForCandidate(r, null, false).summary, postedAt: r.confirmedAt }));

  // ---------------------------------------------------------------- TALHEX: work queue & clients
  api['hr.queue'] = (ctx) => {
    requireRole(ctx, 'talhex_recruiter', 'talhex_hr');
    const reqs = visibleRequirements(ctx);
    const apps = db.applications.filter((a) => policy.talhexCanSeeApplication(ctx, a) && OPEN_STAGES.includes(a.stage));
    const row = (a) => talhexRow(a);
    const slaRows = reqs.filter((r) => ['confirmed', 'on_hold'].includes(r.status) && !r.firstShortlistAt).map((r) => requirementSummary(r, ctx)).sort((a, b) => (a.sla.due || '').localeCompare(b.sla.due || ''));
    const ivTasks = [];
    for (const a of apps) for (const iv of a.interviews) {
      if (iv.status === 'requested') ivTasks.push({ ...row(a), task: 'Candidate to choose slot', interviewId: iv.id, since: iv.requestedAt });
      if (iv.status === 'scheduled' && iv.scheduledAt < nowIso() && !iv.feedback.length) ivTasks.push({ ...row(a), task: 'Collect interview feedback', interviewId: iv.id, since: iv.scheduledAt });
      if (iv.status === 'scheduled' && iv.scheduledAt >= nowIso()) ivTasks.push({ ...row(a), task: 'Upcoming interview', interviewId: iv.id, since: iv.scheduledAt });
    }
    const companies = ctx.role === 'talhex_hr' ? db.companies.filter((c) => policy.talhexCanSeeCompany(ctx, c.id)) : [];
    const tickets = db.tickets.filter((t) => ['open', 'in_progress'].includes(t.status) && (t.ownerUserId === ctx.userId || (ctx.role === 'talhex_hr' && (!t.companyId || policy.talhexCanSeeCompany(ctx, t.companyId)))));
    return {
      newRequirements: reqs.filter((r) => r.status === 'submitted').map((r) => requirementSummary(r, ctx)),
      slaWatch: slaRows,
      consent: apps.filter((a) => !a.consent).map(row),
      screening: apps.filter((a) => a.consent && (a.stage === 'sourcing' || (a.stage === 'screening' && a.screening?.outcome !== 'pass'))).map(row),
      assessment: apps.filter((a) => a.stage === 'screening' && a.screening?.outcome === 'pass' || (a.stage === 'assessment' && !(a.assessments.length || a.assessmentWaiver))).map(row),
      readyToShortlist: apps.filter((a) => a.stage === 'assessment' && (a.assessments.length || a.assessmentWaiver)).map((a) => ({ ...row(a), checks: shortlistChecks(a, ctx) })),
      interviews: ivTasks.sort((a, b) => a.since.localeCompare(b.since)),
      clientDecisions: apps.filter((a) => ['shortlisted', 'interview', 'offer'].includes(a.stage)).map((a) => ({ ...row(a), clientAction: clientNextAction(a) })).filter((a) => a.clientAction.actor !== 'none'),
      pendingCompanies: companies.filter((c) => c.serviceStatus !== 'active').map((c) => ({ id: c.id, name: c.displayName, status: c.serviceStatus, plan: c.plan, createdAt: c.createdAt })),
      // Approved dossiers edited afterwards: the client still sees the approved version until a new one is approved.
      dossierChanges: apps.filter((a) => a.dossierDirty && latestVersion(a)).map(row),
      failedExports: ctx.role === 'talhex_hr' ? db.exportJobs.filter((j) => j.status === 'failed' && policy.talhexCanSeeCompany(ctx, j.companyId))
        .map((j) => ({ id: j.id, ref: j.ref, companyId: j.companyId, companyName: h.company(j.companyId)?.displayName, scopeLabel: j.scopeLabel, error: j.error, attempts: j.attempts, requestedAt: j.requestedAt })) : [],
      tickets: tickets.map((t) => ({ id: t.id, ref: t.ref, subject: t.subject, status: t.status, priority: t.priority, createdAt: t.createdAt, companyName: t.companyId ? h.company(t.companyId)?.displayName : 'Talent' })),
    };
  };

  api['hr.companies'] = (ctx) => {
    requireRole(ctx, 'talhex_hr', 'super_admin');
    return db.companies.map((c) => {
      const visible = policy.talhexCanSeeCompany(ctx, c.id);
      const reqs = db.requirements.filter((r) => r.companyId === c.id);
      return { id: c.id, name: c.displayName, legalName: c.legalName, plan: c.plan, deliveryPreference: c.deliveryPreference, serviceStatus: c.serviceStatus, city: c.city, industry: c.industry, createdAt: c.createdAt,
        accessible: visible,
        ...(visible ? { activeRequirements: reqs.filter((r) => ACTIVE_REQUIREMENT_STATUSES.includes(r.status)).length, openApplications: db.applications.filter((a) => a.companyId === c.id && OPEN_STAGES.includes(a.stage)).length,
          employees: db.employments.filter((e) => e.companyId === c.id && e.status !== 'exited').length, slaAtRisk: reqs.filter((r) => ['at_risk', 'missed'].includes(h.sla(r).state) && !r.firstShortlistAt && ACTIVE_REQUIREMENT_STATUSES.includes(r.status)).length } : {}) };
    });
  };
  api['hr.company'] = (ctx, { id } = {}) => {
    requireRole(ctx, 'talhex_hr', 'super_admin');
    const c = h.company(id);
    if (!c || !policy.talhexCanSeeCompany(ctx, id)) throw notFound('Client not found or access requires break-glass.');
    return { ...c, members: db.memberships.filter((m) => m.companyId === c.id && ['company_admin', 'hiring_manager', 'finance'].includes(m.role)).map((m) => ({ name: h.userName(m.userId), email: h.user(m.userId)?.email, role: m.role })),
      requirements: db.requirements.filter((r) => r.companyId === c.id).map((r) => requirementSummary(r, ctx)) };
  };
  api['hr.activateCompany'] = (ctx, { id, note } = {}) => {
    requireRole(ctx, 'talhex_hr');
    const c = h.company(id);
    if (!c || !policy.talhexCanSeeCompany(ctx, id)) throw notFound();
    if (c.serviceStatus === 'active') return c;
    c.serviceStatus = 'active'; c.billing = { ...(c.billing || {}), quoteAcceptedAt: nowIso(), note: note || 'Quote accepted' };
    h.audit(ctx, 'company.activated', 'company', c.id, { note }, c.id);
    h.notify(h.companyUserIds(c.id), 'Your TALHEX service is now active. Submitted requirements will be confirmed and the shortlist SLA will start.', '/company', 'success');
    return c;
  };
  api['hr.updateCompany'] = (ctx, { id, plan, deliveryPreference } = {}) => {
    requireRole(ctx, 'talhex_hr');
    const c = h.company(id);
    if (!c || !policy.talhexCanSeeCompany(ctx, id)) throw notFound();
    const before = { plan: c.plan, deliveryPreference: c.deliveryPreference };
    if (plan) c.plan = plan;
    if (deliveryPreference) c.deliveryPreference = deliveryPreference;
    h.audit(ctx, 'company.updated', 'company', c.id, { before, after: { plan: c.plan, deliveryPreference: c.deliveryPreference } }, c.id);
    return c;
  };
}
