import { ArrowRight, Bot, Clock, Layers, MessageCircle, ShieldCheck, UserRound, Users } from 'lucide-preact';
import heroImg from '../../../public/assets/hero-concept.webp';
import { SOLUTIONS } from '../../content/site.js';
import { Link } from '../../lib/router.jsx';
import { Button, Icon, Note } from '../../ui/index.jsx';
import { CheckList, ClassicTree, CtaBand, DeliveryCards, DemoWalkthrough, Faq, PreviewDashboard, Section, SLA_FOOTNOTE, StepsRow, TextLink, useSiteConfig } from './shared.jsx';

export const HOME_FAQ = [
  ['What does “3–5 business days” mean?', <p>It is our target for delivering a first structured shortlist after TALHEX confirms your role brief. It is not a guarantee of a hire. Weekends and listed public holidays are excluded, the clock pauses while we wait for your input, and specialised roles can have a different target agreed in your SLA.</p>],
  ['Who makes the hiring decisions?', <p>You do. TALHEX recruiters source, screen and assess candidates and recommend a shortlist; your team interviews, gives feedback and approves the offer. Our AI assistant, Tali, never shortlists, rejects or assesses people.</p>],
  ['Do we have to use the online workspace?', <p>No. Choose <strong>Digital</strong> (your TALHEX workspace), <strong>Classic</strong> (organised Drive folders with PDF, Word, Excel or Google files) or <strong>Hybrid</strong> (both). All three come from the same approved records.</p>],
  ['How is candidate privacy protected?', <p>Before a shortlist, candidates see only a general role summary and you see only aggregate counts. After an authorised recruiter approves the shortlist, you see only the profile fields the candidate agreed to share. Every access grant is logged and revoked if the application closes.</p>],
  ['How much does it cost?', <p>Packages and recruitment fees are agreed during a short consultation, based on your team size, hiring volume and services. We’ll send a written quote — your service starts once it is accepted.</p>],
  ['Can we start with recruitment and add HR later?', <p>Yes. Many teams start with structured recruitment and add onboarding, documentation, leave and helpdesk support as they grow. Employee records continue from the same hire, so nothing is re-entered.</p>],
];

export function Home() {
  const cfg = useSiteConfig();
  const delivery = cfg.data?.delivery;
  const plans = cfg.data?.plans || [];
  return <div class="pub-home">
    {/* Hero */}
    <section class="pub-hero">
      <div class="container pub-hero-inner">
        <div class="pub-hero-text">
          <div class="pub-eyebrow">TALHEX – People & HR Solutions</div>
          <h1 class="pub-display pub-hero-title">Your HR, expertly managed.</h1>
          <span class="pub-rule" aria-hidden="true" />
          <p class="pub-lead">Human-led recruitment and end-to-end people operations, organised in one place.</p>
          <div class="pub-actions">
            <Button size="lg" to="/solutions" iconRight={ArrowRight}>Explore our services</Button>
            <Button size="lg" variant="secondary" to="/contact?intent=demo" class="pub-hero-secondary">Book a demo</Button>
          </div>
          <p class="pub-hero-sub">Already a client or candidate? <Link to="/login">Sign in</Link></p>
        </div>
        <div class="pub-hero-media">
          <div class="pub-hero-frame">
            <img src={heroImg} alt="An HR professional working with a colleague in a modern office" width="729" height="443" loading="eager" />
          </div>
          <Note>Placeholder photograph cropped from the design concept. Replace with licensed, authentic corporate photography of the TALHEX team before launch.</Note>
        </div>
      </div>
    </section>

    {/* USP */}
    <section class="pub-usp" aria-label="Why TALHEX">
      <div class="container">
        <div class="pub-usp-grid">
          <div class="pub-usp-item"><Clock size={22} aria-hidden="true" /><div><strong>3–5 business days</strong><span>Target for a first shortlist*</span></div></div>
          <div class="pub-usp-item"><Users size={22} aria-hidden="true" /><div><strong>Human-led</strong><span>Sourcing, screening and assessment</span></div></div>
          <div class="pub-usp-item"><Layers size={22} aria-hidden="true" /><div><strong>Your way</strong><span>Dashboard, Classic files or both</span></div></div>
        </div>
        <p class="pub-footnote">* {SLA_FOOTNOTE}</p>
      </div>
    </section>

    {/* Services */}
    <Section eyebrow="Our services" title="Recruitment and people operations, under one roof" intro="Start with structured hiring and add the HR support your team needs. Every service runs on the same organised record." tone="white">
      <div class="pub-service-grid">
        {SOLUTIONS.map((s) => <Link key={s.slug} to={`/solutions/${s.slug}`} class="pub-card pub-service-card">
          <span class="pub-icon-tile"><Icon name={s.icon} size={20} /></span>
          <h3>{s.title}</h3>
          <p>{s.summary}</p>
          <span class="pub-card-link">Learn more<ArrowRight size={15} aria-hidden="true" /></span>
        </Link>)}
        <div class="pub-card pub-service-card is-plain">
          <span class="pub-icon-tile"><ShieldCheck size={20} aria-hidden="true" /></span>
          <h3>Policies & compliance coordination</h3>
          <p>Policy library, acknowledgements and compliance-calendar tasks, with specialist review where required.</p>
          <span class="pub-small">Included in Managed HR and Complete HR</span>
        </div>
      </div>
    </Section>

    {/* How it works */}
    <Section eyebrow="How it works" title="From role brief to a structured shortlist — and beyond" tone="ivory">
      <StepsRow />
      <div class="pub-center-link"><TextLink to="/how-it-works">See the full process and who does what</TextLink></div>
    </Section>

    {/* Platform preview */}
    <Section eyebrow="One HR ecosystem" title="Company, talent and employee views that work together" tone="white">
      <div class="pub-split is-preview">
        <div class="pub-split-text">
          <p class="pub-intro">One underlying record, three separate portals — each person sees only what their role allows.</p>
          <ul class="pub-feature-list">
            <li><span class="pub-icon-tile is-sm"><Icon name="Building2" size={16} /></span><div><strong>Company workspace</strong><span>Requirements, pipeline, consented candidate dossiers, employees, documents and reports.</span></div></li>
            <li><span class="pub-icon-tile is-sm"><UserRound size={16} aria-hidden="true" /></span><div><strong>Talent portal</strong><span>Candidates manage one profile, their consent and their applications.</span></div></li>
            <li><span class="pub-icon-tile is-sm"><Icon name="Users" size={16} /></span><div><strong>Employee portal</strong><span>Onboarding, documents, leave and HR requests after an authorised hire.</span></div></li>
          </ul>
          <div class="pub-actions"><Button variant="secondary" to="/platform" iconRight={ArrowRight}>Explore the platform</Button></div>
        </div>
        <PreviewDashboard />
      </div>
      <DemoWalkthrough />
    </Section>

    {/* Delivery options */}
    <Section eyebrow="Delivery options" title="Digital, Classic or Hybrid — from the same approved records" intro="Choose how you receive candidates and HR documents. Change your preference at any time." tone="ivory">
      <div class="pub-split is-top">
        {delivery ? <DeliveryCards delivery={delivery} /> : <div />}
        <div>
          <ClassicTree />
          <p class="pub-small pub-mt">Classic exports are generated from approved records into template-based folders, with restricted sharing — never public links. Each delivery is logged with the versions it contains.</p>
        </div>
      </div>
    </Section>

    {/* Support */}
    <Section eyebrow="Support" title="Quick answers from Tali. Real people for everything that matters." tone="white">
      <div class="pub-support-grid">
        <div class="pub-card pub-support-card">
          <div class="pub-support-head"><span class="pub-icon-tile"><Bot size={20} aria-hidden="true" /></span><div><h3>Ask Tali</h3><span class="pub-ai-tag">AI assistant</span></div></div>
          <CheckList items={['Finds your way around the workspace', 'Answers common questions', 'Looks up documents you already have access to']} />
          <p class="pub-small">Tali never shortlists, rejects or assesses people, and never makes employment or pay decisions.</p>
        </div>
        <div class="pub-card pub-support-card">
          <div class="pub-support-head"><span class="pub-icon-tile"><MessageCircle size={20} aria-hidden="true" /></span><div><h3>Chat with a human</h3><span class="pub-human-tag">TALHEX HR professional</span></div></div>
          <CheckList items={['An assigned professional who owns your request', 'Clear status from open to resolved', 'Sensitive matters handled confidentially']} />
          <p class="pub-small">When Tali hands over, you see exactly what will be shared before anything is sent.</p>
        </div>
      </div>
    </Section>

    {/* Pricing teaser + FAQ */}
    <Section eyebrow="Pricing and next step" title="Packages that fit how you hire and grow" tone="ivory">
      <div class="pub-plan-teaser">
        {plans.map((p) => <div key={p.id} class="pub-card pub-plan-mini">
          <h3>{p.name}</h3>
          <p>{p.tagline}</p>
        </div>)}
      </div>
      <p class="pub-small pub-center">Pricing is shared in a written quote after a short consultation.</p>
      <div class="pub-actions pub-center-actions">
        <Button to="/pricing">View packages</Button>
        <Button variant="secondary" to="/contact?intent=demo">Request a consultation</Button>
      </div>
      <div class="pub-faq-wrap">
        <h2 class="pub-h3">Frequently asked questions</h2>
        <Faq items={HOME_FAQ} />
      </div>
    </Section>

    <CtaBand />
  </div>;
}
