import { useState } from 'preact/hooks';
import { ArrowRight, Eye, EyeOff, KeyRound, LogIn, MailCheck, ShieldCheck } from 'lucide-preact';
import { Link, navigate } from '../../lib/router.jsx';
import { portalHome, signIn, signOut } from '../../lib/session.js';
import { api, useApi, useStore } from '../../lib/store.js';
import { Avatar, Banner, Button, Field, Input, Note } from '../../ui/index.jsx';

const PORTAL_PREFIX = { company: '/company', talent: '/talent-portal', employee: '/employee', hr: '/hr' };
const DEMO_PASSWORD = 'Demo@1234'; // prototype sample accounts only (shown only when demo mode is on)
const QUICK = ['usr_priya', 'usr_vikram', 'usr_neha', 'usr_divya', 'usr_rahul', 'usr_ananya', 'usr_kavya'];

/** Only follow `next` for same-site paths inside the signed-in user's own portal (no open redirects). */
function destination(next, me) {
  const portal = me?.active?.portal;
  const prefix = PORTAL_PREFIX[portal];
  if (typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && prefix && (next === prefix || next.startsWith(`${prefix}/`))) return next;
  return portalHome(me);
}

export function Login({ query }) {
  const me = useStore((s) => s.me);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const demo = !!me?.flags?.demo;
  const personas = useApi(demo ? 'demo.personas' : null);

  if (me?.user) {
    return <div class="pub-auth-card">
      <h1 class="pub-auth-title">You’re signed in</h1>
      <div class="pub-signed-in">
        <Avatar name={me.user.name} size={44} />
        <div><strong>{me.user.name}</strong><span>{me.active?.roleLabel}{me.active?.companyName && me.active.portal !== 'talent' ? ` · ${me.active.companyName}` : ''}</span></div>
      </div>
      <div class="pub-stack-actions">
        <Button size="lg" block to={destination(query.next, me)} iconRight={ArrowRight}>Continue to my workspace</Button>
        <Button variant="ghost" block onClick={signOut}>Sign in as someone else</Button>
      </div>
    </div>;
  }

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) { setError('Enter your email and password.'); return; }
    setBusy(true);
    try {
      const m = await signIn(email.trim(), password);
      navigate(destination(query.next, m), { replace: true });
    } catch (err) {
      setError(err.message || 'Sign-in failed. Please try again.');
    } finally { setBusy(false); }
  };

  const quick = (personas.data || []).filter((p) => QUICK.includes(p.userId)).sort((a, b) => QUICK.indexOf(a.userId) - QUICK.indexOf(b.userId));

  return <div class="pub-auth-card">
    <h1 class="pub-auth-title">Sign in to TALHEX</h1>
    <p class="pub-muted">For client companies, candidates and employees. You’ll land in the right workspace for your role.</p>
    {query.next && <Banner tone="info">Please sign in to continue.</Banner>}
    <form class="pub-form" onSubmit={submit} noValidate>
      <Field label="Email"><Input type="email" autoComplete="username" value={email} onInput={(e) => setEmail(e.currentTarget.value)} /></Field>
      <Field label="Password">
        <div class="pub-password">
          <Input type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onInput={(e) => setPassword(e.currentTarget.value)} />
          <button type="button" class="pub-password-toggle" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(!show)}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
        </div>
      </Field>
      <div class="pub-row-between"><span /><Link to="/forgot-password" class="pub-small-link">Forgot password?</Link></div>
      {error && <Banner tone="danger" title="We couldn’t sign you in">{error}</Banner>}
      <Button type="submit" size="lg" block icon={LogIn} loading={busy}>Sign in</Button>
    </form>
    <div class="pub-auth-links">
      <div><span>New client?</span><Link to="/signup">Set up a company workspace</Link></div>
      <div><span>Looking for a role?</span><Link to="/talent/signup">Create a talent profile</Link></div>
    </div>
    <p class="pub-auth-staff"><ShieldCheck size={14} aria-hidden="true" />TALHEX staff sign in here too. Internal access is role-based, restricted to assigned clients and audited.</p>
    {demo && <Note title="Prototype accounts">
      <p>All sample accounts use the password <code>{DEMO_PASSWORD}</code>. Pick one to fill the form, or use the <strong>Prototype</strong> button to switch persona at any time.</p>
      {quick.length > 0 && <div class="pub-quick">{quick.map((p) => <button key={p.userId} type="button" class="pub-quick-btn" onClick={() => { setEmail(p.email); setPassword(DEMO_PASSWORD); setError(null); }}>
        <strong>{p.name}</strong><span>{personaLabel(p)}</span>
      </button>)}</div>}
    </Note>}
  </div>;
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) { setError('Enter the email address you use to sign in.'); return; }
    setBusy(true);
    try { const r = await api.call('auth.requestPasswordReset', { email: email.trim() }); setSent(r.message); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return <div class="pub-auth-card">
    <span class="pub-auth-icon"><KeyRound size={22} aria-hidden="true" /></span>
    <h1 class="pub-auth-title">Reset your password</h1>
    {sent ? <>
      <Banner tone="success" title="Check your email" icon={MailCheck}>{sent}</Banner>
      <Note>Prototype: no email is sent. For security, the response is the same whether or not an account exists.</Note>
      <Button variant="secondary" block to="/login">Back to sign in</Button>
    </> : <form class="pub-form" onSubmit={submit} noValidate>
      <p class="pub-muted">Enter the email address you use for TALHEX. We’ll send a link to reset your password.</p>
      <Field label="Email" error={error}><Input type="email" autoComplete="email" value={email} onInput={(e) => setEmail(e.currentTarget.value)} /></Field>
      <Button type="submit" size="lg" block loading={busy}>Send reset link</Button>
      <p class="pub-center pub-small"><Link to="/login">Back to sign in</Link></p>
    </form>}
  </div>;
}

/** All of a persona's roles, e.g. "Employee · Acme Technologies / Talent" (some people hold more than one). */
function personaLabel(p) {
  return p.memberships.map((m) => `${m.roleLabel}${m.companyName && m.portal !== 'talent' ? ` · ${m.companyName.replace(' Pvt. Ltd.', '')}` : ''}`).join(' / ');
}
