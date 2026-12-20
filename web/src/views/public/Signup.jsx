// Client onboarding (handover §Client onboarding flow): Account → Service → Workspace → Start.
// Kept completely separate from candidate sign-up. The new workspace shows "Quote pending" — the
// service is never presented as active before the quote is accepted.
import { useEffect, useState } from 'preact/hooks';
import { ArrowLeft, ArrowRight, BadgeCheck, Building2, CheckCircle2, FileText, MailCheck, Plus, Receipt, Trash2, UserPlus } from 'lucide-preact';
import { DELIVERY, WORK_MODELS } from '../../../../core/workflow.js';
import { Link } from '../../lib/router.jsx';
import { signOut } from '../../lib/session.js';
import { api, invalidate, refreshMe, useApi, useStore } from '../../lib/store.js';
import { Banner, Button, Checkbox, cx, Field, IconButton, Input, Loading, MultiCheck, Note, RadioCards, Select, Stepper, Textarea } from '../../ui/index.jsx';
import { useSiteConfig } from './shared.jsx';

const STEPS = ['Account', 'Service', 'Workspace', 'Start'];
const KEY = 'talhex-client-signup-v1';
const SIZES = ['1–10', '11–50', '51–200', '201–500', '501–1,000', '1,000+'];
const HR_NEEDS = ['Recruitment', 'Onboarding & documentation', 'Leave & attendance', 'Payroll coordination', 'Policies & compliance', 'Performance & growth', 'HR helpdesk', 'Offboarding'];
const POLICIES = ['Leave policy', 'Code of conduct', 'Employee handbook', 'POSH policy', 'Expense policy'];
const TEAM_ROLES = [['hiring_manager', 'Hiring manager'], ['company_admin', 'Company admin'], ['finance', 'Finance']];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const initial = () => ({
  step: 0, signupId: null, demoCode: null, verified: false, codeMessage: null,
  account: { fullName: '', workEmail: '', companyName: '', phone: '' },
  service: { plan: 'managed', hrNeeds: ['Recruitment'], deliveryPreference: 'hybrid', companySize: '', location: '', serviceScope: '' },
  workspace: { legalName: '', industry: '', website: '', about: '', contactTitle: '', team: [], policies: [] },
  start: { submit: true, title: '', department: '', location: '', workModel: 'hybrid', openings: '1', experienceMin: '', experienceMax: '', salaryMinL: '', salaryMaxL: '', description: '' },
});

function load() {
  try { const s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return s && s.account ? { ...initial(), ...s } : initial(); } catch { return initial(); }
}
function fieldErrors(err) { const f = err?.details?.fields || []; return Object.fromEntries(f.map((k) => [k, err.message])); }

export function Signup() {
  const me = useStore((s) => s.me);
  const [data, setData] = useState(load);
  const [done, setDone] = useState(null);
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ } }, [data]);
  const set = (patch) => setData((d) => ({ ...d, ...patch }));
  const patch = (section, k, v) => setData((d) => ({ ...d, [section]: { ...d[section], ...(typeof k === 'object' ? k : { [k]: v }) } }));

  if (done) return <Done result={done} />;
  if (me?.user) {
    return <div class="pub-auth-card pub-signup">
      <h1 class="pub-auth-title">You’re already signed in</h1>
      <p class="pub-muted">You’re signed in as {me.user.name}. To set up a new company workspace, sign out first and start again with your work email.</p>
      <div class="pub-actions"><Button variant="secondary" onClick={signOut}>Sign out</Button><Button variant="ghost" to="/">Back to website</Button></div>
    </div>;
  }

  return <div class="pub-signup">
    <div class="pub-signup-head">
      <div class="pub-eyebrow">Set up your company workspace</div>
      <h1 class="pub-auth-title">{['Create your account', 'Choose your service', 'Set up your workspace', 'Start working with TALHEX'][data.step]}</h1>
      <p class="pub-muted">Takes about 5 minutes. Looking for a job instead? <Link to="/talent/signup">Create a talent profile</Link>.</p>
    </div>
    <Stepper steps={STEPS} current={data.step} />
    <div class="pub-card pub-signup-card">
      {data.step === 0 && <StepAccount data={data} set={set} patch={patch} />}
      {data.step === 1 && <StepService data={data} set={set} patch={patch} />}
      {data.step >= 2 && <StepsWorkspaceStart data={data} set={set} patch={patch} onDone={(r) => { try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } setDone(r); }} onRestart={() => setData(initial())} />}
    </div>
    <p class="pub-small pub-center">Already have an account? <Link to="/login">Sign in</Link></p>
  </div>;
}

// ------------------------------------------------------------------ step 1: account + verification
function StepAccount({ data, set, patch }) {
  const a = data.account;
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const start = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!a.fullName.trim()) errs.fullName = 'Enter your full name.';
    if (!EMAIL_RE.test(a.workEmail.trim())) errs.workEmail = 'Enter a valid work email address.';
    if (!a.companyName.trim()) errs.companyName = 'Enter your company name.';
    setErrors(errs); setError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const r = await api.call('signup.start', { fullName: a.fullName.trim(), workEmail: a.workEmail.trim(), companyName: a.companyName.trim(), phone: a.phone.trim() });
      set({ signupId: r.signupId, demoCode: r.demoCode || null, codeMessage: r.message, verified: false });
      if (!data.workspace.legalName) patch('workspace', 'legalName', a.companyName.trim());
    } catch (err) { const f = fieldErrors(err); if (Object.keys(f).length) setErrors(f); else setError(err.message); } finally { setBusy(false); }
  };
  const verify = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) { setError('Enter the 6-digit code from the email.'); return; }
    setBusy(true); setError(null);
    try { await api.call('signup.verify', { signupId: data.signupId, code: code.trim() }); set({ verified: true, step: 1 }); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  if (data.signupId && data.verified) {
    return <div class="pub-form">
      <Banner tone="success" title="Email verified" icon={BadgeCheck}>{a.workEmail} · {a.companyName}</Banner>
      <div class="pub-step-actions"><span /><Button onClick={() => set({ step: 1 })} iconRight={ArrowRight}>Continue</Button></div>
    </div>;
  }
  if (data.signupId) {
    return <form class="pub-form" onSubmit={verify} noValidate>
      <div class="pub-verify-head"><span class="pub-auth-icon"><MailCheck size={22} aria-hidden="true" /></span><div><h2 class="pub-h4">Check your inbox</h2><p class="pub-muted">{data.codeMessage || `We sent a 6-digit code to ${a.workEmail}.`}</p></div></div>
      {data.demoCode && <Note>Prototype: no email is sent. Your verification code is <strong class="mono">{data.demoCode}</strong>. <button type="button" class="btn-link btn" onClick={() => setCode(data.demoCode)}>Fill it in</button></Note>}
      <Field label="Verification code" error={error}><Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} class="pub-code" value={code} onInput={(e) => setCode(e.currentTarget.value.replace(/\D/g, ''))} /></Field>
      <div class="pub-step-actions">
        <Button variant="ghost" icon={ArrowLeft} onClick={() => { set({ signupId: null, demoCode: null, verified: false }); setCode(''); setError(null); }}>Use a different email</Button>
        <Button type="submit" loading={busy} iconRight={ArrowRight}>Verify email</Button>
      </div>
    </form>;
  }
  return <form class="pub-form" onSubmit={start} noValidate>
    <div class="form-grid">
      <Field label="Full name" required error={errors.fullName}><Input autoComplete="name" value={a.fullName} onInput={(e) => patch('account', 'fullName', e.currentTarget.value)} /></Field>
      <Field label="Work email" required error={errors.workEmail} hint={errors.workEmail ? undefined : 'Personal email domains (e.g. Gmail) aren’t accepted for company workspaces.'}><Input type="email" autoComplete="email" value={a.workEmail} onInput={(e) => patch('account', 'workEmail', e.currentTarget.value)} /></Field>
      <Field label="Company name" required error={errors.companyName}><Input autoComplete="organization" value={a.companyName} onInput={(e) => patch('account', 'companyName', e.currentTarget.value)} /></Field>
      <Field label="Phone" optional><Input type="tel" autoComplete="tel" value={a.phone} onInput={(e) => patch('account', 'phone', e.currentTarget.value)} /></Field>
    </div>
    {error && <Banner tone="danger" title="We couldn’t continue">{error}{/exists/i.test(error) && <> <Link to="/login">Sign in instead</Link>.</>}</Banner>}
    <Note>Google and Microsoft sign-in are optional and subject to integration — not available in this prototype.</Note>
    <div class="pub-step-actions"><span class="pub-small">We’ll send a 6-digit code to verify your email.</span><Button type="submit" loading={busy} iconRight={ArrowRight}>Send verification code</Button></div>
  </form>;
}

// ------------------------------------------------------------------ step 2: service
function StepService({ data, set, patch }) {
  const cfg = useSiteConfig();
  const s = data.service;
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const plans = cfg.data?.plans || [];
  const next = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!s.companySize) errs.companySize = 'Select your company size.';
    if (!s.location.trim()) errs.location = 'Enter your main office city.';
    setErrors(errs); setError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await api.call('signup.saveService', { signupId: data.signupId, ...s, location: s.location.trim() });
      if (!data.start.location) patch('start', 'location', s.location.trim());
      set({ step: 2 });
    } catch (err) {
      if (/not found|already completed/i.test(err.message)) { setError('Your sign-up session has expired. Please start again.'); set({ signupId: null, verified: false, step: 0 }); return; }
      const f = fieldErrors(err); if (Object.keys(f).length) setErrors(f); else setError(err.message);
    } finally { setBusy(false); }
  };
  if (cfg.loading) return <Loading />;
  return <form class="pub-form" onSubmit={next} noValidate>
    <fieldset class="pub-fieldset">
      <legend class="pub-legend">Service package</legend>
      <RadioCards name="plan" columns={3} value={s.plan} onChange={(v) => patch('service', 'plan', v)} options={plans.map((p) => ({ value: p.id, label: p.name, description: p.tagline, children: <ul class="pub-mini-list">{p.inclusions.slice(0, 3).map((i) => <li key={i}>{i}</li>)}</ul> }))} />
      <p class="field-hint">You can change package later. Fees are confirmed in your quote.</p>
    </fieldset>
    <fieldset class="pub-fieldset">
      <legend class="pub-legend">What do you need help with?</legend>
      <MultiCheck options={HR_NEEDS} value={s.hrNeeds} onChange={(v) => patch('service', 'hrNeeds', v)} />
    </fieldset>
    <fieldset class="pub-fieldset">
      <legend class="pub-legend">How should we deliver candidates and documents?</legend>
      <RadioCards name="delivery" columns={3} value={s.deliveryPreference} onChange={(v) => patch('service', 'deliveryPreference', v)} options={Object.entries(DELIVERY).map(([value, d]) => ({ value, label: d.label, description: d.text }))} />
    </fieldset>
    <div class="form-grid">
      <Field label="Company size" required error={errors.companySize}><Select placeholder="Select size" options={SIZES.map((x) => [x, `${x} employees`])} value={s.companySize} onChange={(e) => patch('service', 'companySize', e.currentTarget.value)} /></Field>
      <Field label="Main office city" required error={errors.location}><Input autoComplete="address-level2" value={s.location} onInput={(e) => patch('service', 'location', e.currentTarget.value)} placeholder="e.g. Bengaluru" /></Field>
      <Field label="Anything else about the scope?" optional class="span-2"><Textarea rows={3} value={s.serviceScope} onInput={(e) => patch('service', 'serviceScope', e.currentTarget.value)} placeholder="e.g. 6 engineering roles this quarter; leave and onboarding for 40 employees" /></Field>
    </div>
    {error && <Banner tone="danger">{error}</Banner>}
    <div class="pub-step-actions">
      <Button variant="ghost" icon={ArrowLeft} onClick={() => set({ step: 0 })}>Back</Button>
      <Button type="submit" loading={busy} iconRight={ArrowRight}>Continue</Button>
    </div>
  </form>;
}

// ------------------------------------------------------------------ steps 3 & 4: workspace + start (password kept in memory only)
function StepsWorkspaceStart({ data, set, patch, onDone, onRestart }) {
  const [secret, setSecret] = useState({ password: '', confirm: '', acceptTerms: false });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const w = data.workspace;
  const st = data.start;

  const teamRow = (i, k, v) => patch('workspace', 'team', w.team.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  const validateWorkspace = () => {
    const errs = {};
    if (!w.legalName.trim()) errs.legalName = 'Enter the registered company name.';
    w.team.forEach((t, i) => { if ((t.name || t.email) && !EMAIL_RE.test(t.email || '')) errs[`team${i}`] = 'Enter a valid email for this teammate.'; });
    if (secret.password.length < 10) errs.password = 'Use at least 10 characters.';
    else if (secret.password !== secret.confirm) errs.confirm = 'Passwords don’t match.';
    if (!secret.acceptTerms) errs.acceptTerms = 'Please accept the terms and privacy notice.';
    return errs;
  };
  const toStart = (e) => { e.preventDefault(); const errs = validateWorkspace(); setErrors(errs); setError(null); if (!Object.keys(errs).length) set({ step: 3 }); };

  const finish = async (e) => {
    e.preventDefault();
    const wsErrs = validateWorkspace();
    if (Object.keys(wsErrs).length) { setErrors(wsErrs); set({ step: 2 }); return; }
    const errs = {};
    if (st.submit) {
      if (!st.title.trim()) errs.title = 'Enter a job title.';
      if (!st.location.trim()) errs.location = 'Enter the role location.';
      if (st.experienceMin !== '' && st.experienceMax !== '' && Number(st.experienceMin) > Number(st.experienceMax)) errs.experienceMin = 'Minimum can’t exceed maximum.';
      if (st.salaryMinL !== '' && st.salaryMaxL !== '' && Number(st.salaryMinL) > Number(st.salaryMaxL)) errs.salaryMinL = 'Minimum can’t exceed maximum.';
    }
    setErrors(errs); setError(null);
    if (Object.keys(errs).length) return;
    const team = w.team.filter((t) => t.email).map((t) => ({ name: t.name.trim() || t.email, email: t.email.trim(), role: t.role, title: '' }));
    const firstRequirement = st.submit ? {
      title: st.title.trim(), department: st.department.trim(), location: st.location.trim(), workModel: st.workModel, openings: Number(st.openings) || 1,
      experienceMin: st.experienceMin === '' ? undefined : Number(st.experienceMin), experienceMax: st.experienceMax === '' ? undefined : Number(st.experienceMax),
      salaryMin: st.salaryMinL === '' ? undefined : Math.round(Number(st.salaryMinL) * 100000), salaryMax: st.salaryMaxL === '' ? undefined : Math.round(Number(st.salaryMaxL) * 100000),
      description: st.description.trim(),
    } : undefined;
    setBusy(true);
    try {
      const r = await api.call('signup.complete', {
        signupId: data.signupId, password: secret.password, acceptTerms: true, billingMode: 'quote',
        profile: { legalName: w.legalName.trim(), industry: w.industry.trim(), website: w.website.trim(), about: w.about.trim(), contactTitle: w.contactTitle.trim() },
        team, policies: { existing: w.policies, shareAfterSignup: true }, firstRequirement,
      });
      await refreshMe(); invalidate();
      onDone({ ...r, companyName: data.account.companyName, email: data.account.workEmail, team: team.length, requirement: firstRequirement?.title || null, plan: data.service.plan, delivery: data.service.deliveryPreference });
    } catch (err) {
      if (/not found|already completed/i.test(err.message)) { setError('Your sign-up session has expired. Please start again.'); return; }
      const f = fieldErrors(err);
      if (f.password || f.acceptTerms) { setErrors(f); set({ step: 2 }); } else setError(err.message);
    } finally { setBusy(false); }
  };

  if (data.step === 2) return <form class="pub-form" onSubmit={toStart} noValidate>
    <section class="pub-form-section">
      <h2 class="pub-h4"><Building2 size={17} aria-hidden="true" /> Company profile</h2>
      <div class="form-grid">
        <Field label="Registered company name" required error={errors.legalName}><Input value={w.legalName} onInput={(e) => patch('workspace', 'legalName', e.currentTarget.value)} placeholder="e.g. Example Technologies Pvt. Ltd." /></Field>
        <Field label="Industry" optional><Input value={w.industry} onInput={(e) => patch('workspace', 'industry', e.currentTarget.value)} placeholder="e.g. B2B software" /></Field>
        <Field label="Website" optional><Input type="url" value={w.website} onInput={(e) => patch('workspace', 'website', e.currentTarget.value)} placeholder="https://" /></Field>
        <Field label="Your job title" optional><Input value={w.contactTitle} onInput={(e) => patch('workspace', 'contactTitle', e.currentTarget.value)} placeholder="e.g. HR Manager" /></Field>
        <Field label="About the company" optional hint="Shown to candidates only after they are shortlisted." class="span-2"><Textarea rows={2} value={w.about} onInput={(e) => patch('workspace', 'about', e.currentTarget.value)} /></Field>
      </div>
    </section>
    <section class="pub-form-section">
      <h2 class="pub-h4"><UserPlus size={17} aria-hidden="true" /> Invite your team <span class="optional">(optional)</span></h2>
      <p class="pub-small">Hiring managers see only the roles they are assigned to. Finance users see billing — not candidates.</p>
      {w.team.map((t, i) => <div key={i} class="pub-team-row">
        <Field label="Name"><Input value={t.name} onInput={(e) => teamRow(i, 'name', e.currentTarget.value)} /></Field>
        <Field label="Work email" error={errors[`team${i}`]}><Input type="email" value={t.email} onInput={(e) => teamRow(i, 'email', e.currentTarget.value)} /></Field>
        <Field label="Role"><Select options={TEAM_ROLES} value={t.role} onChange={(e) => teamRow(i, 'role', e.currentTarget.value)} /></Field>
        <IconButton label={`Remove teammate ${i + 1}`} icon={Trash2} class="pub-team-remove" onClick={() => patch('workspace', 'team', w.team.filter((_, j) => j !== i))} />
      </div>)}
      {w.team.length < 8 && <Button variant="secondary" size="sm" icon={Plus} onClick={() => patch('workspace', 'team', [...w.team, { name: '', email: '', role: 'hiring_manager' }])}>Add a teammate</Button>}
    </section>
    <section class="pub-form-section">
      <h2 class="pub-h4"><FileText size={17} aria-hidden="true" /> Policies</h2>
      <p class="pub-small">Which policies do you already have? You can upload them from Documents after sign-up — or ask TALHEX to help draft them.</p>
      <MultiCheck options={POLICIES} value={w.policies} onChange={(v) => patch('workspace', 'policies', v)} />
    </section>
    <section class="pub-form-section">
      <h2 class="pub-h4"><Receipt size={17} aria-hidden="true" /> Payment</h2>
      <div class="pub-pay">
        <label class="radio-card is-selected"><input type="radio" name="billing" checked readOnly /><span class="radio-card-head"><strong>Request a quote</strong></span><span class="radio-card-text">TALHEX sends you a written quote. No payment is taken now, and your service starts once the quote is accepted.</span></label>
        <div class="pub-pay-alt"><span>Pay online</span><small>Payment provider to be confirmed — not available yet</small></div>
      </div>
    </section>
    <section class="pub-form-section">
      <h2 class="pub-h4">Secure your account</h2>
      <div class="form-grid">
        <Field label="Password" required error={errors.password} hint={errors.password ? undefined : 'At least 10 characters.'}><Input type="password" autoComplete="new-password" value={secret.password} onInput={(e) => setSecret({ ...secret, password: e.currentTarget.value })} /></Field>
        <Field label="Confirm password" required error={errors.confirm}><Input type="password" autoComplete="new-password" value={secret.confirm} onInput={(e) => setSecret({ ...secret, confirm: e.currentTarget.value })} /></Field>
      </div>
      <div class={cx('pub-consent', errors.acceptTerms && 'has-error')}>
        <Checkbox checked={secret.acceptTerms} onChange={(e) => setSecret({ ...secret, acceptTerms: e.currentTarget.checked })} label={<>I accept the <Link to="/terms" target="_blank">terms of use</Link> and <Link to="/privacy" target="_blank">privacy notice</Link> on behalf of my company.</>} />
        {errors.acceptTerms && <p class="field-error" role="alert">{errors.acceptTerms}</p>}
      </div>
    </section>
    <div class="pub-step-actions">
      <Button variant="ghost" icon={ArrowLeft} onClick={() => set({ step: 1 })}>Back</Button>
      <Button type="submit" iconRight={ArrowRight}>Continue</Button>
    </div>
  </form>;

  return <form class="pub-form" onSubmit={finish} noValidate>
    <div class="pub-choice">
      <label class={cx('pub-choice-opt', st.submit && 'is-selected')}><input type="radio" name="first" checked={st.submit} onChange={() => patch('start', 'submit', true)} /><strong>Submit my first requirement</strong><span>Share a role brief now so TALHEX can prepare.</span></label>
      <label class={cx('pub-choice-opt', !st.submit && 'is-selected')}><input type="radio" name="first" checked={!st.submit} onChange={() => patch('start', 'submit', false)} /><strong>Skip for now</strong><span>Add requirements later from Recruitment.</span></label>
    </div>
    {st.submit && <div class="form-grid">
      <Field label="Job title" required error={errors.title}><Input value={st.title} onInput={(e) => patch('start', 'title', e.currentTarget.value)} placeholder="e.g. Sales Manager" /></Field>
      <Field label="Department" optional><Input value={st.department} onInput={(e) => patch('start', 'department', e.currentTarget.value)} /></Field>
      <Field label="Location" required error={errors.location}><Input value={st.location} onInput={(e) => patch('start', 'location', e.currentTarget.value)} /></Field>
      <Field label="Work model" required><Select options={WORK_MODELS} value={st.workModel} onChange={(e) => patch('start', 'workModel', e.currentTarget.value)} /></Field>
      <Field label="Experience (years)" optional error={errors.experienceMin}><div class="pub-range"><Input type="number" min="0" inputMode="numeric" aria-label="Minimum years" placeholder="Min" value={st.experienceMin} onInput={(e) => patch('start', 'experienceMin', e.currentTarget.value)} /><span>to</span><Input type="number" min="0" inputMode="numeric" aria-label="Maximum years" placeholder="Max" value={st.experienceMax} onInput={(e) => patch('start', 'experienceMax', e.currentTarget.value)} /></div></Field>
      <Field label="Salary range (₹ LPA)" optional error={errors.salaryMinL} hint="Annual CTC in lakhs per annum."><div class="pub-range"><Input type="number" min="0" step="0.5" inputMode="decimal" aria-label="Minimum salary in lakhs" placeholder="Min" value={st.salaryMinL} onInput={(e) => patch('start', 'salaryMinL', e.currentTarget.value)} /><span>to</span><Input type="number" min="0" step="0.5" inputMode="decimal" aria-label="Maximum salary in lakhs" placeholder="Max" value={st.salaryMaxL} onInput={(e) => patch('start', 'salaryMaxL', e.currentTarget.value)} /></div></Field>
      <Field label="Openings" optional><Input type="number" min="1" inputMode="numeric" value={st.openings} onInput={(e) => patch('start', 'openings', e.currentTarget.value)} /></Field>
      <Field label="Role brief" optional class="span-2"><Textarea rows={4} value={st.description} onInput={(e) => patch('start', 'description', e.currentTarget.value)} placeholder="Responsibilities, must-have skills, assessment and hiring criteria…" /></Field>
    </div>}
    <Banner tone="info" title="What happens after you create your workspace">Your workspace opens with the status <strong>Quote pending — service not yet active</strong>. {st.submit ? 'Your requirement is submitted to TALHEX, but ' : ''}TALHEX confirms requirements and starts the 3–5 business day shortlist target only after your quote is accepted.</Banner>
    {error && <Banner tone="danger" title="We couldn’t create your workspace" actions={/expired/.test(error) ? <Button size="sm" variant="secondary" onClick={onRestart}>Start again</Button> : null}>{error}</Banner>}
    <div class="pub-step-actions">
      <Button variant="ghost" icon={ArrowLeft} onClick={() => set({ step: 2 })}>Back</Button>
      <Button type="submit" size="lg" loading={busy} icon={CheckCircle2}>Create workspace</Button>
    </div>
  </form>;
}

// ------------------------------------------------------------------ success
function Done({ result }) {
  const billing = useApi('company.billing');
  const quoteRef = billing.data?.billing?.quoteRef;
  return <div class="pub-signup">
    <div class="pub-card pub-signup-card pub-done">
      <CheckCircle2 size={44} aria-hidden="true" class="pub-success-icon" />
      <h1 class="pub-auth-title">Your workspace is ready</h1>
      <p class="pub-muted">{result.companyName} · signed in as {result.email}</p>
      <Banner tone="warning" title="Quote pending — service not yet active">TALHEX will send your written quote{quoteRef ? <> (reference <strong class="mono">{quoteRef}</strong>)</> : ''}. Your service starts once it is accepted.</Banner>
      <ol class="pub-numbered pub-next">
        <li><strong>Review and accept your quote</strong><span>Track its status in Settings → Billing.</span></li>
        <li><strong>TALHEX confirms your brief</strong><span>{result.requirement ? `“${result.requirement}” has been submitted. ` : ''}A recruiter is assigned and the shortlist target date is confirmed.</span></li>
        <li><strong>Receive your shortlist</strong><span>{result.delivery === 'classic' ? 'As organised Drive folders' : result.delivery === 'digital' ? 'In your workspace' : 'In your workspace, plus selected file exports'} — the target is 3–5 business days after confirmation.</span></li>
      </ol>
      {result.team > 0 && <p class="pub-small">{result.team} teammate{result.team === 1 ? '' : 's'} invited. They’ll receive an email to set their password.</p>}
      <Button size="lg" to="/company" iconRight={ArrowRight}>Go to my workspace</Button>
    </div>
  </div>;
}

