// Service layer: the only entry point to data. The HTTP server and the in-browser demo both call
// `service.call(method, ctx, args)`; every method authorises the caller itself.
import { appendAudit, verifyAudit, AUDIT_LABELS } from '../audit.js';
import { DEFAULT_SETTINGS } from '../db.js';
import { PLANS, RELEASES } from '../features.js';
import { createPolicy, isCompany, isTalhex, requireRole, assertAuth, ROLES, TALHEX_ROLES } from '../policy.js';
import { evaluateSla } from '../sla.js';
import { AppError, clock, clone, conflict, EMAIL_RE, forbidden, invalid, isWorkEmail, notFound, pick, required, sha256, uid } from '../util.js';
import { DELIVERY, SERVICE_STATUS } from '../workflow.js';
import { installOperations } from './operations.js';
import { installRecruitment } from './recruitment.js';

export const DEMO_PASSWORD = 'Demo@1234';

/** Prototype-only hasher for the browser demo. The server injects a scrypt-based hasher. */
export const demoHasher = {
  hash: (pw) => { const salt = uid('s'); return `sha256$${salt}$${sha256(`${salt}:${pw}`)}`; },
  verify: (pw, stored) => { const [, salt, h] = String(stored).split('$'); return !!h && sha256(`${salt}:${pw}`) === h; },
};

export function createService(db, opts = {}) {
  const hasher = opts.hasher || demoHasher;
  const demo = opts.demo !== false;
  const now = () => clock.now();
  const nowIso = () => clock.iso();
  const policy = createPolicy(db, now);

  // ------------------------------------------------------------------ helpers shared by modules
  const h = {
    db, policy, now, nowIso, demo,
    byId: (t, id) => db[t].find((r) => r.id === id) || null,
    next(counter) { db.counters[counter] = (db.counters[counter] || 0) + 1; return db.counters[counter]; },
    pad: (n, w = 4) => String(n).padStart(w, '0'),
    settings: () => db.settings,
    sla: (req) => evaluateSla(req, nowIso(), db.settings.slaCalendar),
    audit(ctx, action, resourceType, resourceId, details = {}, companyId) {
      return appendAudit(db, { actorUserId: ctx?.userId || null, actorName: ctx?.name || 'System', actorRole: ctx?.role || 'system', action, resourceType, resourceId, companyId: companyId ?? ctx?.companyId ?? null, details });
    },
    notify(userIds, text, link = null, kind = 'info') {
      for (const userId of new Set([].concat(userIds).filter(Boolean))) {
        db.notifications.push({ id: uid('ntf'), userId, text, link, kind, at: nowIso(), readAt: null });
      }
    },
  };
  h.user = (id) => h.byId('users', id);
  h.userName = (id) => h.user(id)?.name || '—';
  h.company = (id) => h.byId('companies', id);
  h.req = (id) => h.byId('requirements', id);
  h.app = (id) => h.byId('applications', id);
  h.person = (id) => h.byId('persons', id);
  h.profile = (personId) => db.profiles.find((p) => p.personId === personId) || null;
  h.userForPerson = (personId) => db.users.find((u) => u.personId === personId) || null;
  h.companyUserIds = (companyId, roles = ['company_admin']) => db.memberships.filter((m) => m.companyId === companyId && roles.includes(m.role) && m.status === 'active').map((m) => m.userId);
  h.talhexHrUserIds = (companyId) => db.memberships.filter((m) => m.role === 'talhex_hr' && m.status === 'active' && (m.companyIds || []).some((c) => c === '*' || c === companyId)).map((m) => m.userId);
  h.requireCompanyCtx = (ctx, ...roles) => { requireRole(ctx, ...(roles.length ? roles : ['company_admin', 'hiring_manager', 'finance'])); return h.company(ctx.companyId); };
  h.release = () => db.settings.releasePreview || 4;
  h.hasher = hasher;
  h.call = (method, ctx, args) => call(method, ctx, args);

  function buildContext(userId, membershipId) {
    const user = h.user(userId);
    if (!user || user.status !== 'active') return null;
    const ms = db.memberships.filter((m) => m.userId === userId && m.status === 'active');
    const m = ms.find((x) => x.id === membershipId) || defaultMembership(ms);
    if (!m) return null;
    return { userId, name: user.name, email: user.email, membershipId: m.id, role: m.role, companyId: m.companyId || null, personId: user.personId || null, employmentId: m.employmentId || null, companyIds: m.companyIds || null };
  }
  function defaultMembership(ms) {
    const order = ['super_admin', 'talhex_hr', 'talhex_recruiter', 'company_admin', 'hiring_manager', 'finance', 'employee', 'candidate'];
    return [...ms].sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role))[0] || null;
  }
  h.buildContext = buildContext;

  function membershipView(m) {
    const c = m.companyId ? h.company(m.companyId) : null;
    return { id: m.id, role: m.role, roleLabel: ROLES[m.role]?.label || m.role, portal: ROLES[m.role]?.portal, companyId: m.companyId || null, companyName: c?.displayName || (TALHEX_ROLES.includes(m.role) ? 'TALHEX' : null), title: m.title || null };
  }

  const api = {};

  // ------------------------------------------------------------------ auth & session
  api['auth.me'] = (ctx) => {
    if (!ctx?.userId) return { user: null, flags: flags() };
    const user = h.user(ctx.userId);
    const memberships = db.memberships.filter((m) => m.userId === ctx.userId && m.status === 'active').map(membershipView);
    const active = memberships.find((m) => m.id === ctx.membershipId) || null;
    const company = ctx.companyId ? h.company(ctx.companyId) : null;
    return {
      user: { id: user.id, name: user.name, email: user.email, title: db.memberships.find((m) => m.id === ctx.membershipId)?.title || null, personId: user.personId || null },
      active: active && { ...active, companyStatus: company?.serviceStatus || null, companyStatusLabel: company ? SERVICE_STATUS[company.serviceStatus]?.label : null, plan: company?.plan || null, planName: company ? PLANS[company.plan]?.name : null, delivery: company?.deliveryPreference || null },
      memberships,
      unread: db.notifications.filter((n) => n.userId === ctx.userId && !n.readAt).length,
      flags: flags(),
    };
  };

  api['auth.login'] = (ctx, { email, password } = {}) => {
    required({ email, password }, ['email', 'password']);
    const user = db.users.find((u) => u.email.toLowerCase() === String(email).trim().toLowerCase());
    const ok = user && user.status === 'active' && ((user.passwordHash && hasher.verify(password, user.passwordHash)) || (demo && user.demoAccount && password === DEMO_PASSWORD));
    if (!ok) {
      h.audit(null, 'auth.login_failed', 'user', user?.id || null, { email: String(email).toLowerCase() });
      throw new AppError('INVALID_CREDENTIALS', 'Email or password is incorrect.', 401);
    }
    const c = buildContext(user.id);
    if (!c) throw forbidden('This account has no active access. Contact your administrator.');
    h.audit(c, 'auth.login', 'user', user.id, {}, c.companyId);
    return { userId: user.id, membershipId: c.membershipId };
  };

  api['auth.switchContext'] = (ctx, { membershipId } = {}) => {
    assertAuth(ctx);
    const m = db.memberships.find((x) => x.id === membershipId && x.userId === ctx.userId && x.status === 'active');
    if (!m) throw notFound('Workspace not found.');
    return { userId: ctx.userId, membershipId: m.id };
  };

  api['auth.requestPasswordReset'] = (ctx, { email } = {}) => {
    required({ email }, ['email']);
    // Same response whether or not the account exists (no account enumeration).
    return { ok: true, message: 'If an account exists for this email, a reset link has been sent. The link expires in 30 minutes.' };
  };

  // ------------------------------------------------------------------ notifications
  api['notifications.list'] = (ctx) => {
    assertAuth(ctx);
    const items = db.notifications.filter((n) => n.userId === ctx.userId).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);
    return { items, unread: items.filter((n) => !n.readAt).length };
  };
  api['notifications.markRead'] = (ctx, { id } = {}) => {
    assertAuth(ctx);
    for (const n of db.notifications) if (n.userId === ctx.userId && !n.readAt && (!id || n.id === id)) n.readAt = nowIso();
    return { ok: true };
  };

  // ------------------------------------------------------------------ public website
  api['public.siteConfig'] = () => ({
    pricingApproved: db.settings.pricingApproved,
    slaTarget: `${db.settings.slaCalendar.targetMinDays}–${db.settings.slaCalendar.targetMaxDays} business days`,
    legalEntity: 'SABLINOR DIGITAL PRIVATE LIMITED',
    brand: 'TALHEX – People & HR Solutions',
    plans: Object.entries(PLANS).map(([id, p]) => ({ id, ...p })),
    delivery: DELIVERY,
    releases: RELEASES,
  });

  api['public.submitEnquiry'] = (ctx, args = {}) => {
    required(args, ['name', 'email', 'company', 'interest']);
    if (!EMAIL_RE.test(args.email)) throw invalid('Enter a valid email address.', { fields: ['email'] });
    if (!args.consentToContact) throw invalid('Please confirm we may contact you about this enquiry.', { fields: ['consentToContact'] });
    const ref = `ENQ-${h.pad(h.next('enq'))}`;
    db.enquiries.push({ id: uid('enq'), ref, ...pick(args, ['name', 'email', 'company', 'phone', 'companySize', 'interest', 'message', 'slot', 'kind']), consentToContact: true, consentAt: nowIso(), createdAt: nowIso(), status: 'new' });
    h.notify(db.memberships.filter((m) => m.role === 'talhex_hr').map((m) => m.userId), `New ${args.slot ? 'consultation booking' : 'enquiry'} from ${args.company}`, '/hr', 'lead');
    return { reference: ref, slot: args.slot || null };
  };

  api['public.bookingSlots'] = () => {
    const out = [];
    const cal = db.settings.slaCalendar;
    let d = new Date(now());
    while (out.length < 12) {
      d = new Date(d.getTime() + 86400000);
      const date = d.toISOString().slice(0, 10);
      const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
      if (!cal.workweek.includes(dow) || cal.holidays.some((x) => x.date === date)) continue;
      for (const t of ['10:30', '14:00', '16:30']) out.push({ iso: new Date(`${date}T${t}:00+05:30`).toISOString(), date, time: `${t} IST` });
    }
    return out.slice(0, 12);
  };

  // ------------------------------------------------------------------ client self-signup (sales onboarding)
  api['signup.start'] = (ctx, args = {}) => {
    required(args, ['fullName', 'workEmail', 'companyName']);
    const email = String(args.workEmail).trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw invalid('Enter a valid work email address.', { fields: ['workEmail'] });
    if (!isWorkEmail(email)) throw invalid('Please use your work email address (personal email domains are not accepted for company workspaces).', { fields: ['workEmail'] });
    if (db.users.some((u) => u.email.toLowerCase() === email)) throw conflict('An account already exists for this email. Sign in instead.');
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const s = { id: uid('sgn'), fullName: args.fullName.trim(), workEmail: email, companyName: args.companyName.trim(), phone: args.phone || '', code, attempts: 0, verifiedAt: null, step: 1, createdAt: nowIso() };
    db.signups.push(s);
    return { signupId: s.id, demoCode: demo ? code : undefined, message: `We sent a 6-digit code to ${email}.` };
  };
  const signupFor = (id) => { const s = h.byId('signups', id); if (!s || s.completedAt) throw notFound('Signup not found or already completed.'); return s; };
  api['signup.verify'] = (ctx, { signupId, code } = {}) => {
    const s = signupFor(signupId);
    if (s.attempts >= 5) throw forbidden('Too many attempts. Start again to receive a new code.');
    s.attempts++;
    if (String(code).trim() !== s.code) throw invalid('That code is not correct.', { fields: ['code'] });
    s.verifiedAt = nowIso(); s.step = 2;
    return { ok: true };
  };
  api['signup.saveService'] = (ctx, args = {}) => {
    const s = signupFor(args.signupId);
    if (!s.verifiedAt) throw forbidden('Verify your email first.');
    required(args, ['plan', 'deliveryPreference', 'companySize', 'location']);
    if (!PLANS[args.plan]) throw invalid('Choose a service package.');
    if (!DELIVERY[args.deliveryPreference]) throw invalid('Choose a delivery format.');
    s.service = pick(args, ['plan', 'hrNeeds', 'deliveryPreference', 'companySize', 'location', 'serviceScope']);
    s.step = 3;
    return { ok: true };
  };
  api['signup.complete'] = (ctx, args = {}) => {
    const s = signupFor(args.signupId);
    if (!s.verifiedAt || !s.service) throw forbidden('Complete the previous steps first.');
    required(args, ['password']);
    if (String(args.password).length < 10) throw invalid('Use at least 10 characters for your password.', { fields: ['password'] });
    if (!args.acceptTerms) throw invalid('Please accept the terms and privacy notice.', { fields: ['acceptTerms'] });
    const p = args.profile || {};
    const company = {
      id: uid('cmp'), legalName: p.legalName || s.companyName, displayName: s.companyName, industry: p.industry || '', size: s.service.companySize,
      city: s.service.location, website: p.website || '', about: p.about || '', plan: s.service.plan, deliveryPreference: s.service.deliveryPreference,
      hrNeeds: s.service.hrNeeds || [], serviceScope: s.service.serviceScope || '', serviceStatus: 'quote_pending',
      billing: { mode: args.billingMode || 'quote', quoteRequestedAt: nowIso(), quoteRef: `Q-${h.pad(h.next('quote'))}` },
      policies: args.policies || {}, createdAt: nowIso(),
    };
    db.companies.push(company);
    const user = { id: uid('usr'), email: s.workEmail, name: s.fullName, phone: s.phone, passwordHash: hasher.hash(args.password), status: 'active', createdAt: nowIso() };
    db.users.push(user);
    const m = { id: uid('mem'), userId: user.id, role: 'company_admin', companyId: company.id, title: p.contactTitle || 'Administrator', status: 'active', createdAt: nowIso() };
    db.memberships.push(m);
    const ctxNew = buildContext(user.id, m.id);
    h.audit(ctxNew, 'company.created', 'company', company.id, { plan: company.plan, delivery: company.deliveryPreference }, company.id);
    for (const t of (args.team || []).filter((x) => x?.email)) inviteMember(ctxNew, company, t);
    if (args.firstRequirement?.title) api['requirements.create'](ctxNew, { ...args.firstRequirement, submit: true });
    h.notify(user.id, 'Your workspace is ready. TALHEX will send your quote within 1 business day — service starts once it is accepted.', '/company/settings', 'info');
    h.notify(h.talhexHrUserIds(company.id), `New client signup: ${company.displayName} (${PLANS[company.plan].name}) — quote pending`, `/hr/companies/${company.id}`, 'lead');
    s.completedAt = nowIso();
    return { userId: user.id, membershipId: m.id, companyId: company.id };
  };

  // ------------------------------------------------------------------ company profile, users, billing
  api['company.profile'] = (ctx) => {
    const c = h.requireCompanyCtx(ctx);
    return { ...c, planName: PLANS[c.plan]?.name, serviceStatusLabel: SERVICE_STATUS[c.serviceStatus]?.label };
  };
  api['company.updateProfile'] = (ctx, args = {}) => {
    const c = h.requireCompanyCtx(ctx, 'company_admin');
    Object.assign(c, pick(args, ['displayName', 'legalName', 'industry', 'size', 'city', 'website', 'about']));
    h.audit(ctx, 'company.updated', 'company', c.id, { fields: Object.keys(args) });
    return c;
  };
  api['company.setDelivery'] = (ctx, { deliveryPreference } = {}) => {
    const c = h.requireCompanyCtx(ctx, 'company_admin');
    if (!DELIVERY[deliveryPreference]) throw invalid('Unknown delivery format.');
    const from = c.deliveryPreference;
    c.deliveryPreference = deliveryPreference;
    h.audit(ctx, 'company.updated', 'company', c.id, { deliveryPreference: { from, to: deliveryPreference } });
    return { deliveryPreference };
  };
  api['company.members'] = (ctx) => {
    const c = h.requireCompanyCtx(ctx, 'company_admin');
    return db.memberships.filter((m) => m.companyId === c.id && ['company_admin', 'hiring_manager', 'finance'].includes(m.role)).map((m) => {
      const u = h.user(m.userId);
      return { membershipId: m.id, userId: u.id, name: u.name, email: u.email, role: m.role, roleLabel: ROLES[m.role].label, title: m.title, status: m.status === 'active' && u.status === 'invited' ? 'invited' : m.status,
        requirements: db.requirements.filter((r) => (r.hiringManagerUserIds || []).includes(u.id)).map((r) => ({ id: r.id, title: r.title })) };
    });
  };
  function inviteMember(ctx, company, { name, email, role, title, requirementIds = [] }) {
    if (!['company_admin', 'hiring_manager', 'finance'].includes(role)) throw invalid('Choose a valid role.');
    if (!EMAIL_RE.test(email || '')) throw invalid(`Enter a valid email for ${name || 'the user'}.`);
    let user = db.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (user && db.memberships.some((m) => m.userId === user.id && m.companyId === company.id && m.status === 'active' && COMPANY_ROLE_SET.has(m.role))) throw conflict(`${email} already has access to this workspace.`);
    if (!user) { user = { id: uid('usr'), email: email.toLowerCase(), name: name || email, status: 'invited', createdAt: nowIso() }; db.users.push(user); }
    const m = { id: uid('mem'), userId: user.id, role, companyId: company.id, title: title || ROLES[role].label, status: 'active', createdAt: nowIso(), invitedBy: ctx.userId };
    db.memberships.push(m);
    for (const rid of requirementIds) { const r = h.req(rid); if (r && r.companyId === company.id) r.hiringManagerUserIds = [...new Set([...(r.hiringManagerUserIds || []), user.id])]; }
    h.audit(ctx, 'member.invited', 'membership', m.id, { email: user.email, role }, company.id);
    return m;
  }
  const COMPANY_ROLE_SET = new Set(['company_admin', 'hiring_manager', 'finance']);
  api['company.inviteMember'] = (ctx, args = {}) => {
    const c = h.requireCompanyCtx(ctx, 'company_admin');
    required(args, ['name', 'email', 'role']);
    const m = inviteMember(ctx, c, args);
    return { membershipId: m.id, message: `Invitation sent to ${args.email}.` };
  };
  api['company.updateMember'] = (ctx, { membershipId, role, requirementIds, status } = {}) => {
    const c = h.requireCompanyCtx(ctx, 'company_admin');
    const m = db.memberships.find((x) => x.id === membershipId && x.companyId === c.id && COMPANY_ROLE_SET.has(x.role));
    if (!m) throw notFound('User not found.');
    if (m.userId === ctx.userId && (status === 'disabled' || (role && role !== 'company_admin'))) throw forbidden('You cannot remove your own admin access.');
    const before = { role: m.role, status: m.status };
    if (role) { if (!COMPANY_ROLE_SET.has(role)) throw invalid('Invalid role.'); m.role = role; }
    if (status) m.status = status === 'disabled' ? 'disabled' : 'active';
    if (requirementIds) {
      for (const r of db.requirements.filter((x) => x.companyId === c.id)) {
        const set = new Set(r.hiringManagerUserIds || []);
        if (requirementIds.includes(r.id)) set.add(m.userId); else set.delete(m.userId);
        r.hiringManagerUserIds = [...set];
      }
    }
    h.audit(ctx, 'member.updated', 'membership', m.id, { before, after: { role: m.role, status: m.status }, requirementIds });
    return { ok: true };
  };
  api['company.billing'] = (ctx) => {
    const c = h.requireCompanyCtx(ctx, 'company_admin', 'finance');
    return { plan: c.plan, planName: PLANS[c.plan]?.name, planDetail: PLANS[c.plan], serviceStatus: c.serviceStatus, serviceStatusLabel: SERVICE_STATUS[c.serviceStatus]?.label, billing: c.billing || {}, invoices: db.invoices.filter((i) => i.companyId === c.id).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)) };
  };

  // ------------------------------------------------------------------ audit & super admin
  api['audit.list'] = (ctx, { resourceType, resourceId, companyId, action, limit = 200 } = {}) => {
    requireRole(ctx, 'talhex_hr', 'super_admin', 'company_admin');
    let rows = db.audit;
    if (ctx.role === 'company_admin') rows = rows.filter((a) => a.companyId === ctx.companyId && !a.action.startsWith('break_glass') && !a.action.startsWith('auth.'));
    else if (ctx.role === 'talhex_hr') rows = rows.filter((a) => !a.companyId || policy.talhexCanSeeCompany(ctx, a.companyId));
    if (resourceType) rows = rows.filter((a) => a.resourceType === resourceType);
    if (resourceId) rows = rows.filter((a) => a.resourceId === resourceId);
    if (companyId) rows = rows.filter((a) => a.companyId === companyId);
    if (action) rows = rows.filter((a) => a.action.startsWith(action));
    // Company admins must not learn candidate identities from the log (blind shortlist / declined candidates).
    const maskCandidate = (a) => (ctx.role === 'company_admin' && a.actorRole === 'candidate' ? { actorName: 'Candidate', actorUserId: null } : {});
    return rows.slice(-limit).reverse().map((a) => ({ ...a, ...maskCandidate(a), label: AUDIT_LABELS[a.action] || a.action, companyName: a.companyId ? h.company(a.companyId)?.displayName : null }));
  };
  api['audit.verify'] = (ctx) => { requireRole(ctx, 'talhex_hr', 'super_admin'); return verifyAudit(db); };

  api['admin.settings'] = (ctx) => { requireRole(ctx, 'super_admin', 'talhex_hr'); return clone(db.settings); };
  api['admin.updateSettings'] = (ctx, args = {}) => {
    requireRole(ctx, 'super_admin');
    const allowed = ['blindShortlist', 'requireAssessmentOrWaiver', 'retentionMonths', 'pricingApproved'];
    const diff = {};
    for (const k of allowed) if (args[k] !== undefined && args[k] !== db.settings[k]) { diff[k] = { from: db.settings[k], to: args[k] }; db.settings[k] = args[k]; }
    if (args.slaCalendar) {
      const cal = db.settings.slaCalendar;
      for (const k of ['targetMinDays', 'targetMaxDays', 'atRiskWhenRemainingDays', 'revisionRule', 'holidays', 'workweek']) {
        if (args.slaCalendar[k] !== undefined) { diff[`slaCalendar.${k}`] = { from: cal[k], to: args.slaCalendar[k] }; cal[k] = args.slaCalendar[k]; }
      }
      if (cal.targetMinDays > cal.targetMaxDays) throw invalid('Minimum target cannot exceed maximum target.');
    }
    h.audit(ctx, 'settings.updated', 'settings', 'global', diff, null);
    return clone(db.settings);
  };
  api['admin.users'] = (ctx) => {
    requireRole(ctx, 'super_admin');
    return db.users.map((u) => ({ id: u.id, name: u.name, email: u.email, status: u.status, memberships: db.memberships.filter((m) => m.userId === u.id).map(membershipView) }));
  };
  api['admin.grants'] = (ctx, { kind, companyId, active } = {}) => {
    requireRole(ctx, 'super_admin', 'talhex_hr');
    let rows = db.grants;
    if (ctx.role === 'talhex_hr') rows = rows.filter((g) => policy.talhexCanSeeCompany(ctx, g.companyId));
    if (kind) rows = rows.filter((g) => g.kind === kind);
    if (companyId) rows = rows.filter((g) => g.companyId === companyId);
    if (active) rows = rows.filter((g) => !g.revokedAt && (!g.expiresAt || g.expiresAt > nowIso()));
    return rows.slice().reverse().map((g) => ({ ...g, companyName: h.company(g.companyId)?.displayName, grantedByName: h.userName(g.grantedBy), revokedByName: g.revokedBy ? h.userName(g.revokedBy) : null,
      subject: g.kind === 'break_glass' ? h.userName(g.userId) : g.kind === 'candidate_role' ? 'Candidate' : g.kind === 'client_dossier' ? 'Client' : '', applicationRef: g.applicationId ? h.app(g.applicationId)?.ref : null,
      active: !g.revokedAt && (!g.expiresAt || g.expiresAt > nowIso()) }));
  };
  api['admin.breakGlass'] = (ctx, { companyId, reason, minutes = 30 } = {}) => {
    requireRole(ctx, 'super_admin');
    if (!h.company(companyId)) throw notFound('Company not found.');
    if (!reason || reason.trim().length < 15) throw invalid('Give a specific reason (at least 15 characters). This is recorded in the audit log and shared with the TALHEX HR manager.');
    const mins = Math.min(Math.max(Number(minutes) || 30, 5), 60);
    const g = { id: uid('gr'), kind: 'break_glass', userId: ctx.userId, companyId, purpose: reason.trim(), grantedBy: ctx.userId, grantedAt: nowIso(), expiresAt: new Date(now().getTime() + mins * 60000).toISOString(), revokedAt: null };
    db.grants.push(g);
    h.audit(ctx, 'break_glass.opened', 'company', companyId, { reason: g.purpose, minutes: mins, grantId: g.id }, companyId);
    h.notify(h.talhexHrUserIds(companyId), `Break-glass access opened by ${ctx.name} for ${h.company(companyId).displayName}: “${g.purpose}”`, '/hr/audit', 'security');
    return g;
  };
  api['admin.endBreakGlass'] = (ctx, { grantId } = {}) => {
    requireRole(ctx, 'super_admin');
    const g = db.grants.find((x) => x.id === grantId && x.kind === 'break_glass' && x.userId === ctx.userId);
    if (!g) throw notFound();
    if (!g.revokedAt) { g.revokedAt = nowIso(); g.revokedBy = ctx.userId; g.revokeReason = 'Closed by user'; h.audit(ctx, 'break_glass.closed', 'company', g.companyId, { grantId }, g.companyId); }
    return g;
  };

  // ------------------------------------------------------------------ prototype controls
  function flags() {
    return { demo, releasePreview: db.settings.releasePreview, annotations: db.settings.annotations, simulateDriveOutage: db.settings.simulateDriveOutage, clockOffsetDays: Math.round(clock.offsetMs / 86400000), now: nowIso() };
  }
  api['demo.flags'] = () => flags();
  api['demo.personas'] = () => {
    if (!demo) throw forbidden();
    return db.users.filter((u) => u.demoAccount && u.status === 'active').map((u) => {
      const ms = db.memberships.filter((m) => m.userId === u.id && m.status === 'active').map(membershipView);
      return { userId: u.id, name: u.name, email: u.email, persona: u.persona || '', group: u.demoGroup || 'Other', memberships: ms };
    });
  };
  api['demo.setFlags'] = (ctx, args = {}) => {
    if (!demo) throw forbidden();
    if (args.releasePreview !== undefined) db.settings.releasePreview = Math.min(4, Math.max(1, Number(args.releasePreview)));
    if (args.annotations !== undefined) db.settings.annotations = !!args.annotations;
    if (args.simulateDriveOutage !== undefined) db.settings.simulateDriveOutage = !!args.simulateDriveOutage;
    return flags();
  };
  api['demo.advanceClock'] = (ctx, { days = 1 } = {}) => {
    if (!demo) throw forbidden();
    clock.offsetMs += Math.round(Number(days)) * 86400000;
    return flags();
  };

  installRecruitment(api, h);
  installOperations(api, h);

  /** Single entry point: unknown methods are rejected; results are deep-copied (no shared references). */
  function call(method, ctx, args) {
    const fn = Object.prototype.hasOwnProperty.call(api, method) ? api[method] : null;
    if (!fn) throw new AppError('UNKNOWN_METHOD', `Unknown API method: ${method}`, 404);
    if (method.startsWith('demo.') && !demo) throw forbidden();
    return clone(fn(ctx || null, args || {}));
  }

  return { api, call, buildContext, policy, db, h, methods: Object.keys(api) };
}

export { DEFAULT_SETTINGS, isCompany, isTalhex };
