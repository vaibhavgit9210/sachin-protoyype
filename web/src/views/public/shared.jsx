// Shared building blocks for the public website. Copy is draft pending TALHEX approval; counts in
// previews are illustrative sample data and are labelled as such.
import { ArrowRight, Check, ChevronRight, File, FileText, Folder, FolderOpen, Layers, LayoutDashboard, Lock, Sparkles, UserRound, X } from 'lucide-preact';
import { CLIENT_PIPELINE, SERVICE_STEPS } from '../../../../core/workflow.js';
import { Link } from '../../lib/router.jsx';
import { loginAs } from '../../lib/session.js';
import { useApi, useStore } from '../../lib/store.js';
import { Avatar, Button, cx, Icon, Pill, Pipeline } from '../../ui/index.jsx';

/** Site config (plans, delivery formats, SLA target) from the service — the single source for public copy. */
export function useSiteConfig() { return useApi('public.siteConfig'); }

export const SLA_FOOTNOTE = 'The target starts once role requirements are confirmed. Specialised roles and exceptions are covered in the agreed SLA. It is a target for a first structured shortlist — not a guaranteed hire.';

export function PageHero({ eyebrow, title, children, actions, aside, tone = 'ivory', narrow }) {
  return <section class={cx('pub-page-hero', `pub-tone-${tone}`)}>
    <div class={cx('container', 'pub-page-hero-inner', aside && 'has-aside')}>
      <div class={cx('pub-page-hero-text', narrow && 'is-narrow')}>
        {eyebrow && <div class="pub-eyebrow">{eyebrow}</div>}
        <h1 class="pub-display">{title}</h1>
        <span class="pub-rule" aria-hidden="true" />
        {children && <div class="pub-lead">{children}</div>}
        {actions && <div class="pub-actions">{actions}</div>}
      </div>
      {aside && <div class="pub-page-hero-aside">{aside}</div>}
    </div>
  </section>;
}

export function Section({ id, eyebrow, title, intro, children, tone = 'white', center, class: cls }) {
  return <section id={id} class={cx('pub-section', `pub-tone-${tone}`, cls)}>
    <div class="container">
      {(eyebrow || title || intro) && <div class={cx('pub-section-head', center && 'is-center')}>
        {eyebrow && <div class="pub-eyebrow">{eyebrow}</div>}
        {title && <h2 class="pub-h2">{title}</h2>}
        {intro && <p class="pub-intro">{intro}</p>}
      </div>}
      {children}
    </div>
  </section>;
}

export function CheckList({ items, tone }) {
  return <ul class={cx('pub-checks', tone && `pub-checks-${tone}`)}>
    {items.map((t) => <li key={t}>{tone === 'no' ? <X size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}<span>{t}</span></li>)}
  </ul>;
}

/** Native <details> accordion — keyboard and screen-reader friendly without extra script. */
export function Faq({ items }) {
  return <div class="pub-faq">
    {items.map(([q, a]) => <details key={q} class="pub-faq-item">
      <summary><span>{q}</span><ChevronRight size={18} aria-hidden="true" /></summary>
      <div class="pub-faq-body">{a}</div>
    </details>)}
  </div>;
}

export function CtaBand({ title = 'Let’s organise your HR.', text = 'Tell us about your team and hiring plans. We’ll recommend a package and delivery format — with no obligation.', secondary }) {
  return <section class="pub-cta-band">
    <div class="container pub-cta-inner">
      <div>
        <h2 class="pub-h2 pub-on-dark">{title}</h2>
        <p>{text}</p>
      </div>
      <div class="pub-actions">
        <Button size="lg" class="pub-btn-on-dark" to="/contact?intent=demo">Book a demo</Button>
        {secondary !== false && <Button size="lg" variant="light" to={secondary?.to || '/solutions'}>{secondary?.label || 'Explore our services'}</Button>}
      </div>
    </div>
  </section>;
}

/** The five canonical service steps (core/workflow.js SERVICE_STEPS) — marketing copy cannot drift from the workflow. */
export function StepsRow({ compact }) {
  return <ol class={cx('pub-steps', compact && 'is-compact')}>
    {SERVICE_STEPS.map((s, i) => <li key={s.key} class="pub-step">
      <div class="pub-step-top"><span class="pub-step-num">{String(i + 1).padStart(2, '0')}</span>{i < SERVICE_STEPS.length - 1 && <ArrowRight size={18} class="pub-step-arrow" aria-hidden="true" />}</div>
      <h3>{s.title}</h3>
      <p>{s.text}</p>
      <span class={cx('pub-owner', s.owner === 'TALHEX' ? 'is-talhex' : s.owner === 'You' ? 'is-you' : 'is-both')}>{s.owner === 'You' ? 'Your team' : s.owner === 'You + TALHEX' ? 'Your team + TALHEX' : 'TALHEX'}</span>
    </li>)}
  </ol>;
}

/** Classic delivery folder template (handover §Classic folder example). */
export function ClassicTree() {
  const T = ({ depth = 0, icon = 'folder', children, muted }) => <li class={cx('pub-tree-row', muted && 'is-muted')} style={{ '--depth': depth }}>
    {icon === 'folder' ? <Folder size={15} aria-hidden="true" /> : icon === 'open' ? <FolderOpen size={15} aria-hidden="true" /> : <FileText size={15} aria-hidden="true" />}
    <span>{children}</span>
  </li>;
  return <div class="pub-tree" role="group" aria-label="Classic delivery: example folder structure">
    <div class="pub-tree-head"><span class="pub-dot r" /><span class="pub-dot y" /><span class="pub-dot g" /><span>Shared Drive · restricted access</span></div>
    <ul>
      <T icon="open">CLIENT</T>
      <T depth={1} icon="open">01 Recruitment</T>
      <T depth={2} icon="open">Sales Manager</T>
      <T depth={3} icon="open">Shortlisted Candidates</T>
      <T depth={4} icon="open">Candidate Name</T>
      {['CV.pdf', 'Screening Report.docx', 'Assessment.pdf', 'Interview Notes.docx', 'Candidate Summary.pdf'].map((f) => <T key={f} depth={5} icon="file">{f}</T>)}
      <T depth={1} icon="open">02 Employees</T>
      <T depth={2} icon="open">Employee Name</T>
      {['01 Employment', '02 Identity & Documents', '03 Payroll', '04 Leave & Attendance', '05 Performance', '06 Policies', '07 Exit'].map((f) => <T key={f} depth={3}>{f}</T>)}
      <T depth={1}>03 Policies</T>
      <T depth={1}>04 Payroll</T>
      <T depth={1}>05 HR Reports</T>
    </ul>
  </div>;
}

const DELIVERY_ICONS = { digital: LayoutDashboard, classic: FolderOpen, hybrid: Layers };
const DELIVERY_POINTS = {
  digital: ['Live pipeline, dossiers and documents', 'Comment, compare and approve in one place', 'Role-based access for every user'],
  classic: ['Template-based Drive folders', 'PDF, Word, Excel or Google files', 'Delivery and version logged'],
  hybrid: ['Workspace for day-to-day decisions', 'Selected exports for records and sharing', 'Same approved master data'],
};
export function DeliveryCards({ delivery }) {
  return <div class="pub-delivery">
    <div class="pub-master">
      <span class="pub-master-icon"><Icon name="ShieldCheck" size={20} /></span>
      <div><strong>One source of truth</strong><span>Recruiter records, HR workflows and approved documents</span></div>
    </div>
    <div class="pub-delivery-grid">
      {Object.entries(delivery).map(([k, d]) => <div key={k} class="pub-card pub-delivery-card">
        <span class="pub-icon-tile">{(() => { const I = DELIVERY_ICONS[k] || Layers; return <I size={20} aria-hidden="true" />; })()}</span>
        <div class="pub-delivery-body">
          <h3>{d.label}</h3>
          <p>{d.text}</p>
          <CheckList items={DELIVERY_POINTS[k] || []} />
        </div>
      </div>)}
    </div>
  </div>;
}

/**
 * Illustrative dashboard preview (static, labelled sample data). Pipeline columns come from the canonical
 * CLIENT_PIPELINE so the preview always matches the real workflow order.
 */
const PREVIEW_LABELS = { requirements: 'Open roles' }; // shorter label so all seven columns fit the mock-up

export function PreviewDashboard({ compact }) {
  const counts = { requirements: 4, screening: 12, assessed: 6, shortlisted: 5, interview: 3, offer: 1, hired: 2 };
  const rows = [
    { name: 'Candidate A', role: 'Senior Product Manager', stage: 'shortlisted', status: 'Review dossier', tone: 'action' },
    { name: 'Candidate B', role: 'Growth Marketing Manager', stage: 'interview', status: 'Interview Tue, 11:00', tone: 'info' },
    { name: 'Candidate C', role: 'Senior Product Manager', stage: 'offer', status: 'Offer accepted', tone: 'success' },
  ];
  return <figure class={cx('pub-preview', compact && 'is-compact')} aria-label="Illustrative preview of the company workspace with sample data">
    <div class="pub-preview-chrome"><span class="pub-dot r" /><span class="pub-dot y" /><span class="pub-dot g" /><span class="pub-preview-url">Company workspace</span></div>
    <div class="pub-preview-body">
      <div class="pub-preview-side" aria-hidden="true">
        {['LayoutDashboard', 'Briefcase', 'Users', 'FolderOpen', 'ClipboardCheck', 'CalendarDays', 'Headset'].map((n, i) => <span key={n} class={cx('pub-preview-nav', i === 0 && 'is-active')}><Icon name={n} size={14} /></span>)}
      </div>
      <div class="pub-preview-main">
        <div class="pub-preview-top"><strong>Overview</strong><span class="pub-preview-user"><Avatar name="Sample User" size={22} />HR Manager</span></div>
        <div class="pub-preview-metrics">
          {[['Open roles', 4], ['Candidates in review', 9], ['Interviews', 3], ['Pending HR tasks', 5]].map(([l, v]) => <div key={l} class="pub-preview-metric"><span>{l}</span><strong>{v}</strong></div>)}
        </div>
        <Pipeline label="Recruitment pipeline (sample)" items={CLIENT_PIPELINE.map((p) => ({ key: p.key, label: PREVIEW_LABELS[p.key] || p.label, count: counts[p.key], highlight: p.highlight }))} />
        {!compact && <table class="pub-preview-table">
          <thead><tr><th scope="col">Candidate</th><th scope="col">Stage</th><th scope="col">Next step</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.name}>
            <td><span class="pub-preview-person"><Avatar name={r.name} size={24} tone={r.stage === 'shortlisted' ? 'gold' : 'plum'} /><span><strong>{r.name}</strong><small>{r.role}</small></span></span></td>
            <td><Pill size="sm" tone={r.stage === 'shortlisted' ? 'gold' : 'slate'}>{r.stage === 'shortlisted' ? 'Shortlisted' : r.stage === 'interview' ? 'Client interview' : 'Offer'}</Pill></td>
            <td><Pill size="sm" tone={r.tone}>{r.status}</Pill></td>
          </tr>)}</tbody>
        </table>}
      </div>
    </div>
    <figcaption class="pub-preview-caption"><Sparkles size={13} aria-hidden="true" />Illustrative preview · sample data</figcaption>
  </figure>;
}

/** Before/after view of the shortlist gate — what a candidate and a client can see. */
export function ShortlistGate() {
  return <div class="pub-gate">
    <div class="pub-card pub-gate-card">
      <div class="pub-gate-label">Before shortlist</div>
      <h3>Candidate sees a general role summary</h3>
      <dl class="pub-gate-dl">
        <div><dt>Role</dt><dd>Marketing Executive</dd></div>
        <div><dt>Status</dt><dd><Pill size="sm">Screening</Pill></dd></div>
        <div><dt>Company</dt><dd><span class="locked"><Lock size={13} aria-hidden="true" />Locked until shortlist</span></dd></div>
      </dl>
      <p class="pub-small">The client sees aggregate counts only — no names, CVs or contact details.</p>
    </div>
    <div class="pub-gate-arrow" aria-hidden="true"><span>Authorised recruiter approves shortlist</span><ArrowRight size={20} /></div>
    <div class="pub-card pub-gate-card is-after">
      <div class="pub-gate-label">After shortlist</div>
      <h3>Both sides see only what is approved</h3>
      <ul class="pub-gate-list">
        <li><UserRound size={15} aria-hidden="true" /><span><strong>Candidate</strong> sees the company, salary range, location, work model and selection process — and decides whether to proceed.</span></li>
        <li><Icon name="Building2" size={15} /><span><strong>Client</strong> sees the dossier fields the candidate consented to share.</span></li>
        <li><File size={15} aria-hidden="true" /><span><strong>Both grants are logged</strong> and revoked if the application closes.</span></li>
      </ul>
      <Pill tone="gold">Shortlisted</Pill>
    </div>
  </div>;
}

/** In demo mode, lets visitors open the live prototype as a sample persona (clearly labelled). */
export function DemoWalkthrough({ title = 'Explore the clickable prototype' }) {
  const me = useStore((s) => s.me);
  if (!me?.flags?.demo) return null;
  const go = (userId, to) => loginAs(userId, undefined, { to });
  const items = [
    { user: 'usr_priya', label: 'Company workspace', who: 'Priya Menon · HR Manager, Acme (sample)', to: '/company', icon: 'Building2' },
    { user: 'usr_neha', label: 'Talent portal', who: 'Neha · candidate before shortlist', to: '/talent-portal', icon: 'UserRound' },
    { user: 'usr_divya', label: 'Employee portal', who: 'Divya · new employee at Acme', to: null, icon: 'Users' },
    { user: 'usr_ananya', label: 'TALHEX HR workspace', who: 'Ananya · TALHEX HR manager', to: '/hr', icon: 'ShieldCheck' },
  ];
  return <div class="pub-walk">
    <div class="pub-walk-head"><span class="pub-proto-tag">Prototype</span><strong>{title}</strong><span class="pub-small">Opens the working prototype as a fictional sample user. Every screen is permission-checked.</span></div>
    <div class="pub-walk-grid">
      {items.map((it) => <button key={it.user} type="button" class="pub-walk-item" onClick={() => go(it.user, it.to)}>
        <span class="pub-icon-tile is-sm"><Icon name={it.icon} size={16} /></span>
        <span class="pub-walk-text"><strong>{it.label}</strong><small>{it.who}</small></span>
        <ArrowRight size={16} aria-hidden="true" />
      </button>)}
    </div>
  </div>;
}

export function TextLink({ to, children }) {
  return <Link to={to} class="pub-textlink">{children}<ArrowRight size={15} aria-hidden="true" /></Link>;
}
