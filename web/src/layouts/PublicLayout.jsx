import { useEffect, useRef, useState } from 'preact/hooks';
import { ChevronDown, Menu as MenuIcon, X } from 'lucide-preact';
import logo from '../../public/assets/talhex-logo-192.webp';
import { BRAND, FOOTER_COLUMNS, LEGAL_ENTITY, PUBLIC_NAV } from '../content/site.js';
import { Link, useUrl } from '../lib/router.jsx';
import { portalHome } from '../lib/session.js';
import { useStore } from '../lib/store.js';
import { Button, Icon } from '../ui/index.jsx';

export function Logo({ size = 52, to = '/' }) {
  // The supplied logo artwork is used unchanged (no recreated lockup).
  return <Link to={to} class="logo-link" aria-label={`${BRAND} — home`}>
    <img src={logo} width={size} height={size} alt={BRAND} class="logo-img" style={{ width: `${size}px`, height: `${size}px` }} />
  </Link>;
}

function NavDropdown({ item, path }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', key); };
  }, [open]);
  useEffect(() => setOpen(false), [path]);
  const active = path.startsWith(item.to);
  return <div class="nav-dd" ref={ref} onMouseLeave={() => setOpen(false)}>
    <button type="button" class={`nav-link${active ? ' is-active' : ''}`} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)} onMouseEnter={() => setOpen(true)}>
      {item.label}<ChevronDown size={15} aria-hidden="true" />
    </button>
    {open && <div class="nav-dd-pop">
      <div class="nav-dd-grid">
        {item.children.map((c) => <Link key={c.to} to={c.to} class="nav-dd-item"><strong>{c.label}</strong><span>{c.hint}</span></Link>)}
      </div>
      <Link to={item.to} class="nav-dd-all">All solutions →</Link>
    </div>}
  </div>;
}

export function PublicLayout({ children }) {
  const { path } = useUrl();
  const me = useStore((s) => s.me);
  const [mobile, setMobile] = useState(false);
  useEffect(() => setMobile(false), [path]);
  const signedIn = !!me?.user;
  return <div class="public">
    <a href="#main" class="skip-link" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
    <header class="site-header">
      <div class="site-header-inner">
        <Logo />
        <nav class="site-nav" aria-label="Main">
          {PUBLIC_NAV.map((n) => n.children ? <NavDropdown key={n.to} item={n} path={path} />
            : <Link key={n.to} to={n.to} class={`nav-link${path.startsWith(n.to) ? ' is-active' : ''}`}>{n.label}</Link>)}
        </nav>
        <div class="site-actions">
          {signedIn
            ? <Button variant="secondary" to={portalHome(me)}>Go to workspace</Button>
            : <Link to="/login" class="nav-link signin">Sign in</Link>}
          <Button to="/contact?intent=demo">Book a demo</Button>
        </div>
        <button type="button" class="icon-btn mobile-toggle" aria-label={mobile ? 'Close menu' : 'Open menu'} aria-expanded={mobile} onClick={() => setMobile(!mobile)}>
          {mobile ? <X size={22} /> : <MenuIcon size={22} />}
        </button>
      </div>
      {mobile && <div class="mobile-nav">
        {PUBLIC_NAV.map((n) => <div key={n.to}>
          <Link to={n.to} class="mobile-link">{n.label}</Link>
          {n.children && <div class="mobile-sub">{n.children.map((c) => <Link key={c.to} to={c.to} class="mobile-sublink">{c.label}</Link>)}</div>}
        </div>)}
        <Link to="/contact" class="mobile-link">Contact</Link>
        <Link to="/talent" class="mobile-link">For talent</Link>
        <div class="mobile-actions">
          <Button to="/contact?intent=demo" block>Book a demo</Button>
          <Button variant="secondary" to={signedIn ? portalHome(me) : '/login'} block>{signedIn ? 'Go to workspace' : 'Sign in'}</Button>
        </div>
      </div>}
    </header>
    <main id="main" tabIndex={-1} class="public-main">{children}</main>
    <footer class="site-footer">
      <div class="site-footer-inner">
        <div class="footer-brand">
          <Logo size={64} />
          <p>Human-led recruitment and people operations, organised in one place.</p>
          <p class="footer-candidates">Looking for a role? <Link to="/talent">Create a talent profile</Link></p>
        </div>
        {FOOTER_COLUMNS.map((col) => <div key={col.title} class="footer-col">
          <h2>{col.title}</h2>
          <ul>{col.links.map((l) => <li key={l.to}><Link to={l.to}>{l.label}</Link></li>)}</ul>
        </div>)}
      </div>
      <div class="site-footer-legal">
        <span>© {new Date().getFullYear()} {LEGAL_ENTITY}. {BRAND} is operated by {LEGAL_ENTITY}.</span>
        <span>Sample data only · Prototype</span>
      </div>
    </footer>
  </div>;
}

/** Minimal layout for sign-in and signup flows. */
export function AuthLayout({ children, aside }) {
  return <div class="auth">
    <div class="auth-main">
      <div class="auth-top"><Logo size={56} /><Link to="/" class="small">← Back to website</Link></div>
      <main id="main" class="auth-content">{children}</main>
      <footer class="auth-foot small muted">© {new Date().getFullYear()} {LEGAL_ENTITY} · <Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link></footer>
    </div>
    {aside !== false && <aside class="auth-aside" aria-hidden="true">{aside || <div class="auth-aside-inner">
      <p class="serif auth-quote">Your HR, expertly managed.</p>
      <p>Human-led recruitment and end-to-end people operations, organised in one place.</p>
      <ul class="auth-points">
        <li><Icon name="ShieldCheck" />Company details stay private until a candidate is shortlisted</li>
        <li><Icon name="Users" />Every shortlist decision is made by a person</li>
        <li><Icon name="FolderOpen" />Delivered digitally, as organised files, or both</li>
      </ul>
    </div>}</aside>}
  </div>;
}
