import { useEffect, useState } from 'preact/hooks';
import { Bell, Building2, ChevronDown, Globe, LogOut, Menu as MenuIcon, MessageCircle, Sparkles, UserRound, X } from 'lucide-preact';
import { formatDateTime, relativeTime } from '../../../core/format.js';
import { COMPANY_MODULES, EMPLOYEE_MODULES, HR_MODULES, TALENT_MODULES, visibleModules } from '../../../core/features.js';
import { Link, navigate, useUrl } from '../lib/router.jsx';
import { portalHome, signOut, switchWorkspace } from '../lib/session.js';
import { act, openSupport, useApi, useStore } from '../lib/store.js';
import { Avatar, Badge, Banner, Button, cx, Icon, IconButton, Menu, ReleaseBadge } from '../ui/index.jsx';
import { Logo } from './PublicLayout.jsx';

export const PORTALS = {
  company: { label: 'Company workspace', modules: COMPANY_MODULES, planGated: true },
  talent: { label: 'Talent portal', modules: TALENT_MODULES },
  employee: { label: 'Employee portal', modules: EMPLOYEE_MODULES },
  hr: { label: 'TALHEX HR workspace', modules: HR_MODULES },
};

/** Modules visible to the signed-in user in their active workspace (role × plan × release preview). */
export function modulesFor(me) {
  const a = me?.active;
  if (!a) return [];
  const p = PORTALS[a.portal];
  return visibleModules(p.modules, { role: a.role, plan: p.planGated ? a.plan : undefined, release: me.flags?.releasePreview || 4 });
}

function activeModule(modules, path) {
  return modules.filter((m) => path === m.path || path.startsWith(`${m.path}/`)).sort((a, b) => b.path.length - a.path.length)[0];
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const unread = useStore((s) => s.me?.unread || 0);
  const q = useApi(open ? 'notifications.list' : null);
  const items = q.data?.items || [];
  return <div class="menu">
    <button type="button" class="icon-btn topbar-bell" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
      <Bell size={19} aria-hidden="true" />{unread > 0 && <span class="bell-dot">{unread > 9 ? '9+' : unread}</span>}
    </button>
    {open && <>
      <div class="menu-scrim" onClick={() => setOpen(false)} />
      <div class="menu-pop align-right notif-pop" role="dialog" aria-label="Notifications">
        <div class="notif-head"><strong>Notifications</strong>{unread > 0 && <button type="button" class="btn-link btn small" onClick={() => act('notifications.markRead', {})}>Mark all as read</button>}</div>
        <div class="notif-list">
          {q.loading && <p class="muted small notif-empty">Loading…</p>}
          {!q.loading && !items.length && <p class="muted small notif-empty">You’re all caught up.</p>}
          {items.map((n) => <button key={n.id} type="button" class={cx('notif', !n.readAt && 'is-unread')} onClick={() => { setOpen(false); act('notifications.markRead', { id: n.id }, { quiet: true }); if (n.link) navigate(n.link); }}>
            <span class="notif-dot" aria-hidden="true" />
            <span class="notif-text">{n.text}<time title={formatDateTime(n.at)}>{relativeTime(n.at)}</time></span>
          </button>)}
        </div>
      </div>
    </>}
  </div>;
}

function WorkspaceSwitcher({ me }) {
  const a = me.active;
  const others = me.memberships.filter((m) => m.id !== a.id);
  const label = <span class="ws-label">
    <span class="ws-icon"><Building2 size={16} aria-hidden="true" /></span>
    <span class="ws-text"><strong>{a.companyName || PORTALS[a.portal].label}</strong><small>{a.roleLabel}{a.planName ? ` · ${a.planName}` : ''}</small></span>
    {others.length > 0 && <ChevronDown size={16} aria-hidden="true" />}
  </span>;
  if (!others.length) return <div class="ws-static">{label}</div>;
  return <Menu align="left" label="Switch workspace" class="ws-menu" trigger={label} items={[
    { header: 'Switch workspace' },
    ...me.memberships.map((m) => ({ label: m.companyName || PORTALS[m.portal]?.label, hint: m.roleLabel, active: m.id === a.id, onClick: () => m.id !== a.id && switchWorkspace(m.id) })),
  ]} />;
}

export function AppLayout({ children, module }) {
  const me = useStore((s) => s.me);
  const { path } = useUrl();
  const [navOpen, setNavOpen] = useState(false);
  useEffect(() => setNavOpen(false), [path]);
  const a = me.active;
  const portal = PORTALS[a.portal];
  const modules = modulesFor(me);
  // Prefer the route's declared module (e.g. /hr/applications/:id belongs to Requirements); fall back to the longest path prefix.
  const current = (module && modules.find((m) => m.key === module)) || activeModule(modules, path);
  const showSupport = ['company', 'talent', 'employee'].includes(a.portal);
  const annotations = me.flags?.annotations !== false;

  return <div class={cx('app', `portal-${a.portal}`, navOpen && 'nav-open')}>
    <a href="#main" class="skip-link" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
    <aside class="sidebar" aria-label={`${portal.label} navigation`}>
      <div class="sidebar-brand"><Logo size={44} to={portalHome(me)} /><div class="sidebar-portal">{portal.label}</div>
        <IconButton class="sidebar-close" label="Close navigation" icon={X} onClick={() => setNavOpen(false)} /></div>
      <nav class="sidebar-nav">
        {modules.map((m) => <Link key={m.key} to={m.path} class={cx('side-link', current?.key === m.key && 'is-active')} aria-current={current?.key === m.key ? 'page' : undefined}>
          <Icon name={m.icon} size={18} /><span>{m.label}</span>{annotations && m.release > 2 && <ReleaseBadge release={m.release} />}
        </Link>)}
      </nav>
      {showSupport && <div class="sidebar-help">
        <div class="sidebar-help-title">Need help?</div>
        <button type="button" class="side-help-btn" onClick={() => openSupport('tali')}><Sparkles size={16} aria-hidden="true" />Ask Tali <span class="ai-tag">AI</span></button>
        <button type="button" class="side-help-btn" onClick={() => openSupport('human')}><MessageCircle size={16} aria-hidden="true" />Chat with a human</button>
      </div>}
    </aside>
    <div class="sidebar-scrim" onClick={() => setNavOpen(false)} />
    <div class="app-main">
      <header class="topbar">
        <IconButton class="nav-toggle" label="Open navigation" icon={MenuIcon} onClick={() => setNavOpen(true)} />
        <WorkspaceSwitcher me={me} />
        <div class="topbar-right">
          <Notifications />
          <Menu label="Account" trigger={<span class="account-trigger"><Avatar name={me.user.name} size={34} /><span class="account-text"><strong>{me.user.name}</strong><small>{me.user.title || a.roleLabel}</small></span><ChevronDown size={16} aria-hidden="true" /></span>} items={[
            { header: me.user.email },
            a.portal === 'talent' && { label: 'My profile', icon: UserRound, to: '/talent-portal/profile' },
            a.portal === 'employee' && { label: 'My profile', icon: UserRound, to: '/employee/profile' },
            a.portal === 'company' && a.role === 'company_admin' && { label: 'Company settings', icon: Building2, to: '/company/settings' },
            { label: 'TALHEX website', icon: Globe, to: '/' },
            { divider: true },
            { label: 'Sign out', icon: LogOut, onClick: signOut, danger: true },
          ]} />
        </div>
      </header>
      {a.portal === 'company' && a.companyStatus && a.companyStatus !== 'active' && <div class="status-strip">
        <Banner tone="warning" title={a.companyStatusLabel}>
          Your workspace is set up. TALHEX will confirm requirements and start the shortlist SLA once your quote is accepted.{' '}
          {a.role === 'company_admin' && <Link to="/company/settings?tab=billing">View quote status</Link>}
        </Banner>
      </div>}
      <main id="main" tabIndex={-1} class="app-content">{children}</main>
    </div>
  </div>;
}

/** Shown when a route belongs to a module that is not in the user's role, plan or release preview. */
export function ModuleUnavailable({ module, me }) {
  const a = me.active;
  const release = me.flags?.releasePreview || 4;
  const reason = module.release > release ? `planned for Release ${module.release} (the prototype is previewing Release ${release})`
    : module.roles && !module.roles.includes(a.role) ? `not available to the ${a.roleLabel} role`
      : 'not included in your current plan';
  return <div class="card"><div class="card-body">
    <div class="empty">
      <span class="empty-icon"><Icon name={module.icon} size={22} /></span>
      <h1 class="empty-title">{module.label} is {reason}.</h1>
      <div class="empty-text">Navigation only shows features in your active plan and release phase. Contact your TALHEX HR manager to discuss changes.</div>
      <div class="empty-action"><Button variant="secondary" to={portalHome(me)}>Back to overview</Button></div>
    </div>
  </div></div>;
}
