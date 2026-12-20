import { useEffect, useMemo, useState } from 'preact/hooks';
import { CalendarCheck, CheckCircle2, Clock, Mail, MessageSquare, ShieldCheck, UserRound } from 'lucide-preact';
import { formatDateTime } from '../../../../core/format.js';
import { SOLUTIONS } from '../../content/site.js';
import { Link, navigate, withQuery } from '../../lib/router.jsx';
import { api, useApi } from '../../lib/store.js';
import { Banner, Button, Checkbox, cx, Field, Input, Loading, Note, Select, Textarea, useForm } from '../../ui/index.jsx';
import { PageHero } from './shared.jsx';

const SIZES = ['1–10', '11–50', '51–200', '201–500', '501–1,000', '1,000+'];
const PLAN_INTEREST = { recruit: 'Recruitment', managed: 'Managed HR', complete: 'Managed HR' };
const dayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });

export function Contact({ query }) {
  const booking = query.intent === 'demo';
  const setMode = (demo) => navigate(withQuery('/contact', { ...query, intent: demo ? 'demo' : undefined }), { replace: true, keepScroll: true });
  const [done, setDone] = useState(null);
  return <>
    <PageHero eyebrow="Contact" title={booking ? 'Book a consultation' : 'Talk to TALHEX'}>
      <p>{booking ? 'Pick a time for a short video call with a TALHEX HR manager. We’ll walk through your hiring plans and show the workspace.' : 'Tell us what you need and a TALHEX HR manager will get back to you.'}</p>
    </PageHero>
    <section class="pub-section pub-tone-white">
      <div class="container pub-contact">
        <div class="pub-contact-main">
          {done ? <Success result={done} onReset={() => setDone(null)} /> : <>
            <div class="pub-seg" role="tablist" aria-label="Contact options">
              <button type="button" role="tab" aria-selected={booking} class={cx('pub-seg-btn', booking && 'is-active')} onClick={() => setMode(true)}><CalendarCheck size={16} aria-hidden="true" />Book a consultation</button>
              <button type="button" role="tab" aria-selected={!booking} class={cx('pub-seg-btn', !booking && 'is-active')} onClick={() => setMode(false)}><MessageSquare size={16} aria-hidden="true" />Send an enquiry</button>
            </div>
            <ContactForm booking={booking} plan={query.plan} onDone={setDone} />
          </>}
        </div>
        <aside class="pub-contact-side">
          <div class="pub-card pub-side-card">
            <h2 class="pub-h4">What happens next</h2>
            <ol class="pub-numbered is-small">
              <li><strong>We review your request</strong><span>A TALHEX HR manager reads it — not a bot.</span></li>
              <li><strong>Consultation</strong><span>We discuss roles, team size and preferred delivery format.</span></li>
              <li><strong>Written quote</strong><span>Your workspace starts with “Quote pending” until you accept.</span></li>
            </ol>
          </div>
          <div class="pub-card pub-side-card">
            <h2 class="pub-h4">Contact details</h2>
            <ul class="pub-contact-list">
              <li><Mail size={16} aria-hidden="true" /><span>Email address to be confirmed</span></li>
              <li><Clock size={16} aria-hidden="true" /><span>Monday–Friday, 9:30–18:30 IST</span></li>
            </ul>
            <Note>Official email, phone and registered address will be added from company records before launch.</Note>
          </div>
          <div class="pub-card pub-side-card is-quiet">
            <h2 class="pub-h4"><UserRound size={16} aria-hidden="true" /> Looking for a job?</h2>
            <p class="pub-small">Candidates don’t need to contact sales. <Link to="/talent">Create a talent profile</Link> instead.</p>
          </div>
        </aside>
      </div>
    </section>
  </>;
}

function ContactForm({ booking, plan, onDone }) {
  const f = useForm({ name: '', email: '', company: '', phone: '', companySize: '', interest: PLAN_INTEREST[plan] || '', message: plan ? `Interested in the ${plan === 'recruit' ? 'Recruit' : plan === 'managed' ? 'Managed HR' : 'Complete HR'} package.` : '', consentToContact: false, slot: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const slots = useApi(booking ? 'public.bookingSlots' : null);
  useEffect(() => { setErrors({}); setFormError(null); }, [booking]);

  const byDay = useMemo(() => {
    const g = new Map();
    for (const s of slots.data || []) { if (!g.has(s.date)) g.set(s.date, []); g.get(s.date).push(s); }
    return [...g.entries()].slice(0, 4);
  }, [slots.data]);

  const submit = async (e) => {
    e.preventDefault();
    const v = f.values;
    const errs = {};
    if (!v.name.trim()) errs.name = 'Enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) errs.email = 'Enter a valid email address.';
    if (!v.company.trim()) errs.company = 'Enter your company name.';
    if (!v.interest) errs.interest = 'Choose what you’re interested in.';
    if (booking && !v.slot) errs.slot = 'Choose a time for the consultation.';
    if (!v.consentToContact) errs.consentToContact = 'Please confirm we may contact you about this request.';
    setErrors(errs); setFormError(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const r = await api.call('public.submitEnquiry', { ...v, name: v.name.trim(), email: v.email.trim(), company: v.company.trim(), slot: booking ? v.slot : undefined, kind: booking ? 'consultation' : 'enquiry' });
      onDone({ ...r, booking, name: v.name.trim(), email: v.email.trim() });
    } catch (err) {
      const fields = err.details?.fields || [];
      if (fields.length) setErrors(Object.fromEntries(fields.map((k) => [k, err.message])));
      else setFormError(err.message);
    } finally { setBusy(false); }
  };

  return <form class="pub-form" onSubmit={submit} noValidate>
    {booking && <fieldset class="pub-slots">
      <legend class="field-label">Choose a time (IST) <span class="req" aria-hidden="true">*</span></legend>
      {slots.loading && <Loading inline label="Loading available times…" />}
      <div class="pub-slot-days">
        {byDay.map(([date, list]) => <div key={date} class="pub-slot-day">
          <div class="pub-slot-date">{dayFmt.format(new Date(`${date}T06:30:00Z`))}</div>
          {list.map((s) => <label key={s.iso} class={cx('pub-slot', f.values.slot === s.iso && 'is-selected')}>
            <input type="radio" name="slot" value={s.iso} checked={f.values.slot === s.iso} onChange={() => f.set('slot', s.iso)} />
            {s.time.replace(' IST', '')}
          </label>)}
        </div>)}
      </div>
      {errors.slot && <p class="field-error" role="alert">{errors.slot}</p>}
      <p class="field-hint">30-minute video call. Weekends and listed public holidays are excluded.</p>
    </fieldset>}
    <div class="form-grid">
      <Field label="Your name" required error={errors.name}><Input autoComplete="name" {...f.bind('name')} /></Field>
      <Field label="Work email" required error={errors.email}><Input type="email" autoComplete="email" {...f.bind('email')} /></Field>
      <Field label="Company" required error={errors.company}><Input autoComplete="organization" {...f.bind('company')} /></Field>
      <Field label="Phone" optional><Input type="tel" autoComplete="tel" {...f.bind('phone')} /></Field>
      <Field label="Company size" optional><Select placeholder="Select size" options={SIZES.map((s) => [s, `${s} employees`])} {...f.bind('companySize')} /></Field>
      <Field label="Interested in" required error={errors.interest}><Select placeholder="Select a service" options={[...SOLUTIONS.map((s) => s.title), 'Not sure yet']} {...f.bind('interest')} /></Field>
      <Field label={booking ? 'Anything we should prepare?' : 'How can we help?'} optional class="span-2"><Textarea rows={4} {...f.bind('message')} placeholder={booking ? 'Roles you are hiring for, timelines, current HR setup…' : 'Tell us about your team and what you need.'} /></Field>
    </div>
    <div class={cx('pub-consent', errors.consentToContact && 'has-error')}>
      <Checkbox label="TALHEX may contact me about this request." hint="We use your details only to respond to this request. See our privacy notice." {...f.bindCheck('consentToContact')} />
      {errors.consentToContact && <p class="field-error" role="alert">{errors.consentToContact}</p>}
    </div>
    {formError && <Banner tone="danger" title="We couldn’t send your request">{formError}</Banner>}
    <div class="pub-form-actions">
      <Button type="submit" size="lg" loading={busy}>{booking ? 'Request consultation' : 'Send enquiry'}</Button>
      <span class="pub-small"><ShieldCheck size={14} aria-hidden="true" /> No obligation. Your details are used only to respond.</span>
    </div>
  </form>;
}

function Success({ result, onReset }) {
  return <div class="pub-success" role="status">
    <CheckCircle2 size={40} aria-hidden="true" class="pub-success-icon" />
    <h2 class="pub-h2">{result.booking ? 'Consultation requested' : 'Thank you — we’ve received your enquiry'}</h2>
    <p>Reference <strong class="mono">{result.reference}</strong>{result.slot ? <> · requested time <strong>{formatDateTime(result.slot)}</strong></> : null}</p>
    <p class="pub-muted">A TALHEX HR manager will {result.booking ? 'confirm the time' : 'reply'} at <strong>{result.email}</strong>.</p>
    <Note>Prototype: no email is sent. The request appears in the TALHEX HR team’s notifications.</Note>
    <div class="pub-actions pub-center-actions">
      <Button variant="secondary" to="/solutions">Explore our services</Button>
      <Button variant="ghost" onClick={onReset}>Send another request</Button>
    </div>
  </div>;
}
