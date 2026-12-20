// Access policy. Every service call (and therefore every API request, file download, export and
// Tali/AI retrieval) goes through these checks. Nothing in the UI is trusted for authorisation.
import { forbidden, notFound, unauthenticated } from './util.js';
import { CONSENT_FIELDS, PRE_SHORTLIST, STAGE } from './workflow.js';

export const ROLES = {
  company_admin: { scope: 'company', label: 'Company admin', portal: 'company' },
  hiring_manager: { scope: 'company', label: 'Hiring manager', portal: 'company' },
  finance: { scope: 'company', label: 'Finance', portal: 'company' },
  candidate: { scope: 'talent', label: 'Talent', portal: 'talent' },
  employee: { scope: 'employee', label: 'Employee', portal: 'employee' },
  talhex_recruiter: { scope: 'talhex', label: 'TALHEX recruiter', portal: 'hr' },
  talhex_hr: { scope: 'talhex', label: 'TALHEX HR manager', portal: 'hr' },
  super_admin: { scope: 'talhex', label: 'Super admin', portal: 'hr' },
};
export const COMPANY_ROLES = ['company_admin', 'hiring_manager', 'finance'];
export const TALHEX_ROLES = ['talhex_recruiter', 'talhex_hr', 'super_admin'];

export const isTalhex = (ctx) => TALHEX_ROLES.includes(ctx?.role);
export const isCompany = (ctx) => COMPANY_ROLES.includes(ctx?.role);

export function assertAuth(ctx) {
  if (!ctx?.userId || !ctx.role) throw unauthenticated();
}
export function requireRole(ctx, ...roles) {
  assertAuth(ctx);
  if (!roles.flat().includes(ctx.role)) throw forbidden();
}

export function createPolicy(db, now) {
  const settings = () => db.settings;
  const nowIso = () => now().toISOString();

  function activeGrant(kind, { applicationId, userId, companyId } = {}) {
    const t = nowIso();
    return db.grants.find((g) => g.kind === kind && !g.revokedAt && (!g.expiresAt || g.expiresAt > t)
      && (applicationId === undefined || g.applicationId === applicationId)
      && (userId === undefined || g.userId === userId)
      && (companyId === undefined || g.companyId === companyId)) || null;
  }

  /** Super admins have no standing access to client data: they open a time-boxed, audited break-glass grant. */
  function breakGlass(ctx, companyId) {
    return ctx.role === 'super_admin' ? activeGrant('break_glass', { userId: ctx.userId, companyId }) : null;
  }

  function talhexCanSeeCompany(ctx, companyId) {
    if (!isTalhex(ctx)) return false;
    if (ctx.role === 'super_admin') return !!breakGlass(ctx, companyId);
    if (ctx.role === 'talhex_hr') return ctx.companyIds?.includes('*') || ctx.companyIds?.includes(companyId);
    // Recruiters: companies of requirements assigned to them.
    return db.requirements.some((r) => r.companyId === companyId && r.recruiterUserId === ctx.userId);
  }

  function talhexCanSeeRequirement(ctx, req) {
    // A draft is the client's private working copy until they submit it.
    if (!isTalhex(ctx) || req.status === 'draft') return false;
    if (ctx.role === 'talhex_recruiter') return req.recruiterUserId === ctx.userId;
    return talhexCanSeeCompany(ctx, req.companyId);
  }

  function companyCanSeeRequirement(ctx, req) {
    if (!isCompany(ctx) || req.companyId !== ctx.companyId) return false;
    if (ctx.role === 'company_admin') return true;
    if (ctx.role === 'hiring_manager') return (req.hiringManagerUserIds || []).includes(ctx.userId);
    return false; // finance has no recruitment access
  }

  function canViewRequirement(ctx, req) {
    return !!req && (companyCanSeeRequirement(ctx, req) || talhexCanSeeRequirement(ctx, req));
  }
  function assertRequirement(ctx, req) {
    assertAuth(ctx);
    if (!canViewRequirement(ctx, req)) throw notFound('Requirement not found.');
    return req;
  }

  function identityReleased(app) {
    return !settings().blindShortlist || app.candidateDecision?.status === 'proceed';
  }

  function clientCanSeeApplication(ctx, app) {
    if (!isCompany(ctx) || app.companyId !== ctx.companyId) return false;
    const req = db.requirements.find((r) => r.id === app.requirementId);
    if (!companyCanSeeRequirement(ctx, req)) return false;
    return !!activeGrant('client_dossier', { applicationId: app.id });
  }
  function candidateOwns(ctx, app) {
    return ctx.role === 'candidate' && app.personId === ctx.personId;
  }
  function talhexCanSeeApplication(ctx, app) {
    if (!isTalhex(ctx)) return false;
    if (ctx.role === 'talhex_recruiter') {
      const req = db.requirements.find((r) => r.id === app.requirementId);
      return app.recruiterUserId === ctx.userId || req?.recruiterUserId === ctx.userId;
    }
    return talhexCanSeeCompany(ctx, app.companyId);
  }
  function canViewApplication(ctx, app) {
    return !!app && (clientCanSeeApplication(ctx, app) || candidateOwns(ctx, app) || talhexCanSeeApplication(ctx, app));
  }

  /**
   * Which dossier fields a client may see right now and why others are withheld.
   * Field release requires: active shortlist grant + candidate consent for the field + (for identity
   * fields, when the blind-shortlist rule is on) the candidate's confirmation of interest in THIS company.
   */
  function clientFieldVisibility(app) {
    const consent = app.consent?.fields || {};
    const released = identityReleased(app);
    const out = {};
    for (const f of CONSENT_FIELDS) {
      if (!consent[f.key]) out[f.key] = { visible: false, reason: 'not_consented', label: f.label };
      else if (f.identity && !released) out[f.key] = { visible: false, reason: 'awaiting_confirmation', label: f.label };
      else out[f.key] = { visible: true, label: f.label };
    }
    return out;
  }

  function candidateRoleUnlocked(app) {
    return !!activeGrant('candidate_role', { applicationId: app.id });
  }

  /** What a candidate sees about a role: a safe public summary until the shortlist gate unlocks it. */
  function projectRequirementForCandidate(req, company, unlocked) {
    const p = req.publicSummary || {};
    const summary = {
      title: p.title || req.title,
      function: p.function || req.department,
      seniority: p.seniority || '',
      city: p.city || req.location,
      workModel: p.workModel || req.workModel,
      experienceBand: p.experienceBand || `${req.experienceMin}–${req.experienceMax} years`,
      industry: p.industry || 'Confidential',
    };
    if (!unlocked) return { locked: true, summary };
    return {
      locked: false,
      summary,
      detail: {
        title: req.title, description: req.description, responsibilities: req.responsibilities || [], skills: req.skills || [],
        salaryMin: req.salaryMin, salaryMax: req.salaryMax, location: req.location, workModel: req.workModel,
        employmentType: req.employmentType, experienceMin: req.experienceMin, experienceMax: req.experienceMax,
        selectionProcess: req.selectionProcess || [],
      },
      company: company ? { name: company.displayName, legalName: company.legalName, industry: company.industry, size: company.size, city: company.city, website: company.website, about: company.about } : null,
    };
  }

  function canViewEmployment(ctx, emp) {
    if (!emp) return false;
    if (ctx.role === 'employee') return emp.userId === ctx.userId && emp.id === ctx.employmentId;
    if (ctx.role === 'company_admin') return emp.companyId === ctx.companyId;
    if (ctx.role === 'hiring_manager') return emp.companyId === ctx.companyId && emp.managerUserId === ctx.userId;
    if (ctx.role === 'finance') return emp.companyId === ctx.companyId;
    if (ctx.role === 'talhex_hr' || ctx.role === 'super_admin') return talhexCanSeeCompany(ctx, emp.companyId);
    return false;
  }

  function canAccessCompany(ctx, companyId) {
    if (isCompany(ctx) || ctx.role === 'employee') return ctx.companyId === companyId;
    return talhexCanSeeCompany(ctx, companyId);
  }

  function assertCompanyScope(ctx, companyId) {
    assertAuth(ctx);
    if (!canAccessCompany(ctx, companyId)) throw notFound();
  }

  return {
    activeGrant, breakGlass, talhexCanSeeCompany, canViewRequirement, assertRequirement, companyCanSeeRequirement,
    talhexCanSeeRequirement, identityReleased, clientCanSeeApplication, candidateOwns, talhexCanSeeApplication,
    canViewApplication, clientFieldVisibility, candidateRoleUnlocked, projectRequirementForCandidate,
    canViewEmployment, canAccessCompany, assertCompanyScope,
  };
}

export const isPreShortlist = (stage) => PRE_SHORTLIST.includes(stage);
export const stageMeta = (id) => STAGE[id];
