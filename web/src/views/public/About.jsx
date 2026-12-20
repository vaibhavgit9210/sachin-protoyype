import { Eye, HeartHandshake, Lock, Users } from 'lucide-preact';
import { BRAND, LEGAL_ENTITY } from '../../content/site.js';
import { Button, Note } from '../../ui/index.jsx';
import { CtaBand, PageHero, Section } from './shared.jsx';

const PRINCIPLES = [
  { icon: Users, title: 'People decide', text: 'Recruiters screen and recommend; clients make hiring decisions. Technology organises the work — it never replaces judgement about people.' },
  { icon: Lock, title: 'Privacy by default', text: 'Candidates control what is shared. Company details and identities are released only at the shortlist gate, and every access is logged.' },
  { icon: Eye, title: 'Honest status', text: 'Dates, SLA states and next steps are shown as they are — including when something is at risk or on hold.' },
  { icon: HeartHandshake, title: 'Organised, your way', text: 'One accurate record, delivered as a digital workspace, organised files, or both.' },
];

export function About() {
  return <>
    <PageHero eyebrow="About TALHEX" title="Human-led HR, organised in one place">
      <p>TALHEX provides human-led recruitment and managed HR for growing companies. Clients choose an organised digital workspace, traditional documents, or both — and always know what is happening and who is responsible.</p>
    </PageHero>
    <Section eyebrow="Our mission" title="Make good HR the easy default for growing teams" tone="white">
      <div class="pub-prose">
        <p>Growing companies need careful hiring and reliable people operations long before they can build a full HR department. We combine experienced HR professionals with a workspace that keeps every requirement, candidate, document and decision in order.</p>
        <p>We are deliberately human-led. Our recruiters speak to candidates, check experience and make recommendations. Our clients interview and decide. Automation handles the routine — reminders, folders, access and records — so people can focus on judgement and care.</p>
      </div>
    </Section>
    <Section eyebrow="How we operate" title="Our principles" tone="ivory">
      <div class="pub-principles">
        {PRINCIPLES.map((p) => <div key={p.title} class="pub-card pub-principle">
          <span class="pub-icon-tile"><p.icon size={20} aria-hidden="true" /></span>
          <h3>{p.title}</h3>
          <p>{p.text}</p>
        </div>)}
      </div>
    </Section>
    <Section eyebrow="Our team" title="Real HR professionals behind every request" tone="white">
      <div class="pub-split is-top">
        <div class="pub-prose">
          <p>Every client has a named TALHEX HR manager and recruiter. When you contact us — through your workspace, by chat or by email — a person owns your request until it is resolved.</p>
          <p>Our AI assistant, Tali, helps with routine questions and navigation, and is always clearly labelled as AI.</p>
        </div>
        <Note>Team profiles, credentials and client case studies will be published here only once verified and approved. No credentials, logos or metrics are shown in this prototype.</Note>
      </div>
    </Section>
    <Section eyebrow="Legal entity" title="Who we are" tone="ivory">
      <div class="pub-card pub-entity">
        <dl>
          <div><dt>Brand</dt><dd>{BRAND}</dd></div>
          <div><dt>Legal entity</dt><dd>{LEGAL_ENTITY}</dd></div>
          <div><dt>Registered office, CIN and GSTIN</dt><dd class="pub-muted">To be added from company records before launch</dd></div>
        </dl>
        <Button variant="secondary" to="/contact">Contact us</Button>
      </div>
    </Section>
    <CtaBand />
  </>;
}
