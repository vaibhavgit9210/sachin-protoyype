import { Briefcase, Building2, Eye, Lock, MapPin, ShieldCheck, SlidersHorizontal, UserRound } from 'lucide-preact';
import { formatShortDate } from '../../../../core/format.js';
import { WORK_MODELS } from '../../../../core/workflow.js';
import { Link } from '../../lib/router.jsx';
import { portalHome } from '../../lib/session.js';
import { useApi, useStore } from '../../lib/store.js';
import { Button, EmptyState, Loading, Pill } from '../../ui/index.jsx';
import { Faq, PageHero, Section } from './shared.jsx';

const TALENT_FAQ = [
  ['When will I find out which company a role is with?', <p>Company names and detailed role information are shared once a TALHEX recruiter shortlists you for that role. Before then you see a general summary — role, city, work model and experience range — so client hiring plans stay confidential.</p>],
  ['Who can see my profile?', <p>TALHEX recruiters working on roles that match you. A client sees your information only after you are shortlisted for their role, and only the fields you agreed to share. You can keep your name, contact details and CV private until you confirm interest in that company.</p>],
  ['Can I stop a company from seeing my profile?', <p>Yes. Add companies to your blocked list (for example your current employer) in <em>Privacy & consent</em>.</p>],
  ['What happens if I’m not selected?', <p>Only that application closes, and the company’s access to it is revoked. Your talent profile stays, so we can consider you for other roles.</p>],
  ['Can I download or delete my data?', <p>Yes. You can download your data or request deletion from the talent portal at any time.</p>],
];

export function Talent() {
  const me = useStore((s) => s.me);
  const roles = useApi('public.openRoles');
  const isCandidate = me?.active?.role === 'candidate';
  const signedIn = !!me?.user;
  const cta = isCandidate
    ? <Button to="/talent-portal">Go to my applications</Button>
    : <Button to="/talent/signup">Create a talent profile</Button>;
  return <>
    <PageHero eyebrow="For talent" title="Your next role, handled with care"
      actions={<>{cta}{!signedIn && <Button variant="secondary" to="/login?next=/talent-portal">Sign in</Button>}</>}>
      <p>Create one profile and TALHEX recruiters will consider you for roles that fit. You decide what is shared, with whom and when.</p>
    </PageHero>
    <Section tone="white" eyebrow="How it works for candidates" title="Clear status, real people, your consent">
      <div class="pub-principles">
        <div class="pub-card pub-principle"><span class="pub-icon-tile"><UserRound size={20} aria-hidden="true" /></span><h3>One profile</h3><p>Your profile, CV and skills are kept in one place and reused across opportunities.</p></div>
        <div class="pub-card pub-principle"><span class="pub-icon-tile"><Lock size={20} aria-hidden="true" /></span><h3>Company revealed at shortlist</h3><p>Before shortlist you see a general role summary. After shortlist you see the company and full role — and choose whether to proceed.</p></div>
        <div class="pub-card pub-principle"><span class="pub-icon-tile"><SlidersHorizontal size={20} aria-hidden="true" /></span><h3>Field-level consent</h3><p>Choose exactly which details a company may see, and block companies you don’t want to see your profile.</p></div>
        <div class="pub-card pub-principle"><span class="pub-icon-tile"><Eye size={20} aria-hidden="true" /></span><h3>Honest status</h3><p>See where each application stands, schedule interviews and respond to offers in the talent portal.</p></div>
      </div>
    </Section>
    <Section tone="ivory" eyebrow="Open roles" title="Roles we are recruiting for" intro="Listings are anonymised: client names and detailed requirements are shared only with shortlisted candidates.">
      {roles.loading ? <Loading /> : roles.data?.length ? <div class="pub-roles">
        {roles.data.map((r) => <article key={r.id} class="pub-card pub-role-card">
          <div class="pub-role-top"><h3>{r.title}</h3><Pill size="sm" tone="neutral" icon={false}>{r.seniority || 'Experienced'}</Pill></div>
          <ul class="pub-role-meta">
            <li><MapPin size={15} aria-hidden="true" />{r.city} · {WORK_MODELS[r.workModel] || r.workModel}</li>
            <li><Briefcase size={15} aria-hidden="true" />{r.function} · {r.experienceBand}</li>
            <li><Building2 size={15} aria-hidden="true" />{r.industry}<span class="locked"><Lock size={12} aria-hidden="true" />Company shared at shortlist</span></li>
          </ul>
          <div class="pub-role-foot">
            <span class="pub-small">Posted {formatShortDate(r.postedAt)}</span>
            {isCandidate ? <Button size="sm" to="/talent-portal/roles">Express interest</Button> : <Button size="sm" variant="secondary" to={signedIn ? portalHome(me) : '/talent/signup'}>{signedIn ? 'Go to my workspace' : 'Create a profile to apply'}</Button>}
          </div>
        </article>)}
      </div> : <EmptyState icon={Briefcase} title="No roles are listed publicly right now" action={!isCandidate && <Button to="/talent/signup">Create a talent profile</Button>}>
        Many roles are filled from our talent pool without a public listing. Create a profile and a recruiter will contact you when a role fits.
      </EmptyState>}
    </Section>
    <Section tone="white" title="Questions from candidates"><div class="pub-faq-wrap is-left"><Faq items={TALENT_FAQ} /></div></Section>
    <section class="pub-cta-band is-talent">
      <div class="container pub-cta-inner">
        <div><h2 class="pub-h2 pub-on-dark">Ready when you are</h2><p>It takes a few minutes. You can add your CV and preferences later.</p></div>
        <div class="pub-actions">{isCandidate ? <Button size="lg" class="pub-btn-on-dark" to="/talent-portal">Go to my applications</Button> : <Button size="lg" class="pub-btn-on-dark" to="/talent/signup">Create a talent profile</Button>}</div>
      </div>
    </section>
    <p class="pub-candidate-note container"><ShieldCheck size={14} aria-hidden="true" />Hiring for your company? <Link to="/solutions/recruitment">See our recruitment services</Link> — client sign-up is separate from talent profiles.</p>
  </>;
}
