import { Check, Minus } from 'lucide-preact';
import { COMPANY_MODULES } from '../../../../core/features.js';
import { Button, cx, Loading, Note } from '../../ui/index.jsx';
import { CheckList, CtaBand, Faq, PageHero, Section, SLA_FOOTNOTE, useSiteConfig } from './shared.jsx';

const PRICING_FAQ = [
  ['Why don’t you publish prices?', <p>Fees depend on team size, hiring volume, role complexity and the services you choose. We confirm scope in a short consultation and send a written quote. Published prices will appear here once approved.</p>],
  ['How are recruitment fees charged?', <p>Recruitment fees are agreed per engagement during consultation and set out in your quote before any work starts.</p>],
  ['When does the service start?', <p>Your workspace is available as soon as you sign up, with the status “Quote pending”. TALHEX confirms requirements and starts the shortlist timer once your quote is accepted.</p>],
  ['Can we change package later?', <p>Yes. Add HR services as you grow. Your records continue on the same workspace — nothing is re-entered.</p>],
  ['Is there a minimum term?', <p>Terms are agreed in your quote and service agreement.</p>],
];

export function Pricing() {
  const cfg = useSiteConfig();
  const plans = cfg.data?.plans || [];
  const approved = !!cfg.data?.pricingApproved;
  const featured = 'managed';
  const mods = COMPANY_MODULES.filter((m) => m.key !== 'overview' && m.key !== 'settings');
  return <>
    <PageHero eyebrow="Pricing" title="Packages built around how you hire and grow" actions={<Button to="/contact?intent=demo">Request a consultation</Button>}>
      <p>Choose a starting point. We’ll confirm scope, delivery format and fees in a written quote — your service starts once it is accepted.</p>
    </PageHero>
    <Section tone="white">
      <Note>Package names, inclusions and limits are proposals pending TALHEX approval. No prices are shown until pricing is approved (super admin setting “Pricing approved”).</Note>
      {cfg.loading ? <Loading /> : <div class="pub-plans">
        {plans.map((p) => <article key={p.id} class={cx('pub-card', 'pub-plan', p.id === featured && 'is-featured')}>
          {p.id === featured && <span class="pub-plan-flag">Recommended starting point</span>}
          <h2 class="pub-h3">{p.name}</h2>
          <p class="pub-plan-tag">{p.tagline}</p>
          <div class="pub-plan-price">
            <strong>{approved ? 'As per approved price list' : 'On consultation'}</strong>
            <span>{approved ? 'Shared in your written quote' : 'Written quote after a short call'}</span>
          </div>
          <Button block variant={p.id === featured ? 'primary' : 'secondary'} to={`/contact?intent=demo&plan=${p.id}`}>Request a quote</Button>
          <h3 class="pub-plan-sub">Includes</h3>
          <CheckList items={p.inclusions} />
          <h3 class="pub-plan-sub">Limits & fees</h3>
          <ul class="pub-plan-limits">{p.limits.map((l) => <li key={l}>{l}</li>)}</ul>
        </article>)}
      </div>}
      <p class="pub-footnote">* {SLA_FOOTNOTE}</p>
    </Section>

    <Section eyebrow="Compare" title="What each package includes" tone="ivory">
      <div class="pub-table-wrap">
        <table class="pub-table pub-compare">
          <thead><tr><th scope="col">Module</th>{plans.map((p) => <th key={p.id} scope="col">{p.name}</th>)}</tr></thead>
          <tbody>{mods.map((m) => <tr key={m.key}>
            <th scope="row">{m.label}{m.release > 1 && <span class="pub-release"> · {m.release === 2 ? 'Release 2' : m.release === 3 ? 'Release 3' : 'Release 4'}</span>}</th>
            {plans.map((p) => <td key={p.id}>{p.modules.includes(m.key) ? <span class="pub-yes"><Check size={16} aria-hidden="true" />Included</span> : <span class="pub-no"><Minus size={16} aria-hidden="true" />Not included</span>}</td>)}
          </tr>)}
          <tr><th scope="row">Delivery: Digital, Classic or Hybrid</th>{plans.map((p) => <td key={p.id}><span class="pub-yes"><Check size={16} aria-hidden="true" />Included</span></td>)}</tr>
          <tr><th scope="row">Ask Tali (AI assistant)<span class="pub-release"> · Release 4</span></th>{plans.map((p) => <td key={p.id}><span class="pub-yes"><Check size={16} aria-hidden="true" />Included</span></td>)}</tr>
          </tbody>
        </table>
      </div>
      <p class="pub-small pub-mt">Modules marked with a release are introduced in that release phase.</p>
    </Section>

    <Section title="Pricing questions" tone="white"><div class="pub-faq-wrap is-left"><Faq items={PRICING_FAQ} /></div></Section>
    <CtaBand title="Get a quote for your team" text="A short consultation is enough to recommend a package and delivery format." secondary={{ to: '/solutions', label: 'Explore our services' }} />
  </>;
}
