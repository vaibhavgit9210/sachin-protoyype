// Candidate sign-up — deliberately separate from client (sales) onboarding.
import { useState } from 'preact/hooks';
import { ArrowRight, Eye, Lock, ShieldCheck, SlidersHorizontal, UserRound } from 'lucide-preact';
import { Link, navigate } from '../../lib/router.jsx';
import { signOut } from '../../lib/session.js';
import { api, invalidate, refreshMe, toast, useStore } from '../../lib/store.js';
import { Banner, Button, Checkbox, cx, Field, Input, Note, useForm } from '../../ui/index.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Custom aside for the auth layout (candidate-focused). */
export const TalentAside = <div class="auth-aside-inner">
  <p class="serif auth-quote">Your next role, handled with care.</p>
  <p>One profile for every opportunity — with you in control of what is shared.</p>
  <ul class="auth-points">
    <li><Lock size={18} aria-hidden="true" />Company details are shared once you are shortlisted</li>
    <li><SlidersHorizontal size={18} aria-hidden="true" />Choose exactly which details each company may see</li>
    <li><Eye size={18} aria-hidden="true" />See your status and next steps at any time</li>
  </ul>
</div>;

export function TalentSignup() {
  const me = useStore((s) => s.me);
  const f = useForm({ fullName: '', email: '', phone: '', city: '', headline: '', experienceYears: '', password: '', acceptPrivacy: false, talentPoolConsent: true });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (me?.user) {
    const isCandidate = me.memberships?.some((m) => m.role === 'candidate');
    return <div class="pub-auth-card">
      <h1 class="pub-auth-title">You’re already signed in</h1>
      <p class="pub-muted">Signed in as {me.user.name}.{isCandidate ? ' You already have a talent profile.' : ' To create a separate talent profile, sign out first.'}</p>
      <div class="pub-stack-actions">
        {isCandidate ? <Button block to="/talent-portal" iconRight={ArrowRight}>Go to my applications</Button> : null}
        <Button variant="secondary" block onClick={signOut}>Sign out</Button>
      </div>
    </div>;
  }

  const submit = async (e) => {
    e.preventDefault();
    const v = f.values;
    const errs = {};
    if (!v.fullName.trim()) errs.fullName = 'Enter your full name.';
    if (!EMAIL_RE.test(v.email.trim())) errs.email = 'Enter a valid email address.';
    if (v.password.length < 10) errs.password = 'Use at least 10 characters.';
    if (v.experienceYears !== '' && (Number.isNaN(Number(v.experienceYears)) || Number(v.experienceYears) < 0)) errs.experienceYears = 'Enter a number of years.';
    if (!v.acceptPrivacy) errs.acceptPrivacy = 'Please read and accept the candidate privacy notice.';
    setErrors(errs); setError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const r = await api.call('talent.register', { ...v, fullName: v.fullName.trim(), email: v.email.trim(), phone: v.phone.trim(), city: v.city.trim(), headline: v.headline.trim(), experienceYears: v.experienceYears === '' ? undefined : Number(v.experienceYears) });
      await refreshMe(); invalidate();
      toast(r.claimedExisting ? 'Welcome! We linked your account to the profile a TALHEX recruiter created for you.' : 'Welcome to TALHEX! Your talent profile is ready.', 'success', 6000);
      navigate('/talent-portal', { replace: true });
    } catch (err) {
      const fields = err.details?.fields || [];
      if (fields.length) setErrors(Object.fromEntries(fields.map((k) => [k, err.message])));
      else setError(err.message);
    } finally { setBusy(false); }
  };

  return <div class="pub-auth-card">
    <div class="pub-eyebrow">For talent</div>
    <h1 class="pub-auth-title">Create your talent profile</h1>
    <p class="pub-muted">One profile for every opportunity. Hiring for a company? <Link to="/signup">Set up a company workspace</Link> instead.</p>
    <form class="pub-form" onSubmit={submit} noValidate>
      <div class="form-grid">
        <Field label="Full name" required error={errors.fullName} class="span-2"><Input autoComplete="name" {...f.bind('fullName')} /></Field>
        <Field label="Email" required error={errors.email}><Input type="email" autoComplete="email" {...f.bind('email')} /></Field>
        <Field label="Phone" optional><Input type="tel" autoComplete="tel" {...f.bind('phone')} /></Field>
        <Field label="Current city" optional><Input autoComplete="address-level2" {...f.bind('city')} /></Field>
        <Field label="Years of experience" optional error={errors.experienceYears}><Input type="number" min="0" inputMode="numeric" {...f.bind('experienceYears')} /></Field>
        <Field label="Headline" optional hint="e.g. Product Manager · B2B SaaS" class="span-2"><Input {...f.bind('headline')} /></Field>
        <Field label="Password" required error={errors.password} hint={errors.password ? undefined : 'At least 10 characters.'} class="span-2"><Input type="password" autoComplete="new-password" {...f.bind('password')} /></Field>
      </div>
      <div class={cx('pub-consent', errors.acceptPrivacy && 'has-error')}>
        <Checkbox {...f.bindCheck('acceptPrivacy')} label={<>I have read the <Link to="/privacy" target="_blank">candidate privacy notice</Link>.</>} hint="Clients see your details only after you are shortlisted, and only the fields you agree to share." />
        {errors.acceptPrivacy && <p class="field-error" role="alert">{errors.acceptPrivacy}</p>}
        <Checkbox {...f.bindCheck('talentPoolConsent')} label="Let TALHEX recruiters consider me for future roles" hint="Optional. You can change this at any time in Privacy & consent." />
      </div>
      {error && <Banner tone="danger" title="We couldn’t create your profile">{error}{/exists/i.test(error) && <> <Link to="/login?next=/talent-portal">Sign in instead</Link>.</>}</Banner>}
      <Button type="submit" size="lg" block loading={busy} icon={UserRound}>Create my profile</Button>
      <p class="pub-auth-staff"><ShieldCheck size={14} aria-hidden="true" />If a TALHEX recruiter has already created a profile for you with this email, your account is linked to it — no duplicate profile is created.</p>
    </form>
    <p class="pub-center pub-small">Already have a profile? <Link to="/login?next=/talent-portal">Sign in</Link></p>
    <Note>Emails are not sent in this prototype. Use any email that isn’t already registered.</Note>
  </div>;
}
