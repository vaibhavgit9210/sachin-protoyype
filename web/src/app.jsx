import { Component } from 'preact';
import { useEffect } from 'preact/hooks';
import { Compass } from 'lucide-preact';
import { AppLayout, ModuleUnavailable, modulesFor, PORTALS } from './layouts/AppLayout.jsx';
import { AuthLayout, PublicLayout } from './layouts/PublicLayout.jsx';
import { matchPath, Redirect, useUrl, withQuery } from './lib/router.jsx';
import { portalHome, switchWorkspace } from './lib/session.js';
import { useStore } from './lib/store.js';
import { Button, DialogHost, EmptyState, ErrorState, Loading, Toaster } from './ui/index.jsx';
import { companyRoutes } from './views/company/index.jsx';
import { employeeRoutes } from './views/employee/index.jsx';
import { hrRoutes } from './views/hr/index.jsx';
import { publicRoutes } from './views/public/index.jsx';
import { talentRoutes } from './views/talent/index.jsx';
import { DemoPanel } from './widgets/DemoPanel.jsx';
import { SupportWidget } from './widgets/SupportWidget.jsx';

/**
 * Route objects: { path: '/company/recruitment/:id', view: Component, title: 'Position', module?: 'recruitment', layout?: 'auth' | 'bare' }
 * Views receive { params, query, me }.
 */
const AREAS = [
  { prefix: '/company', portal: 'company', routes: companyRoutes },
  { prefix: '/talent-portal', portal: 'talent', routes: talentRoutes },
  { prefix: '/employee', portal: 'employee', routes: employeeRoutes },
  { prefix: '/hr', portal: 'hr', routes: hrRoutes },
];

function findRoute(routes, path) {
  for (const route of routes) {
    const params = matchPath(route.path, path);
    if (params) return { route, params };
  }
  return null;
}

class Boundary extends Component {
  state = { error: null };
  componentDidCatch(error) { console.error(error); this.setState({ error }); }
  render() { return this.state.error ? <ErrorState error={{ message: 'This screen failed to render. The error has been logged to the console.' }} /> : this.props.children; }
}

function NotFound({ me }) {
  return <EmptyState as="h1" icon={Compass} title="Page not found" action={<Button variant="secondary" to={me?.user ? portalHome(me) : '/'}>{me?.user ? 'Back to my workspace' : 'Go to the homepage'}</Button>}>
    The page you’re looking for doesn’t exist or has moved.
  </EmptyState>;
}

function WrongPortal({ me, area }) {
  const target = me.memberships.find((m) => m.portal === area.portal);
  return <div class="card"><div class="card-body">
    <EmptyState as="h1" title={`This page is in the ${PORTALS[area.portal].label.toLowerCase()}`}
      action={<div class="row">{target && <Button onClick={() => switchWorkspace(target.id)}>Switch to {target.companyName || PORTALS[area.portal].label}</Button>}<Button variant="secondary" to={portalHome(me)}>Back to my workspace</Button></div>}>
      {target ? `You’re currently working as ${me.active.roleLabel}${me.active.companyName ? ` at ${me.active.companyName}` : ''}.` : `Your account (${me.active.roleLabel}) does not have access to it.`}
    </EmptyState>
  </div></div>;
}

function Overlays() {
  return <><Toaster /><DialogHost /><SupportWidget /><DemoPanel /></>;
}

export function App() {
  const ready = useStore((s) => s.ready);
  const bootError = useStore((s) => s.bootError);
  const me = useStore((s) => s.me);
  const { path, query } = useUrl();
  const area = AREAS.find((a) => path === a.prefix || path.startsWith(`${a.prefix}/`));
  const found = findRoute(area ? area.routes : publicRoutes, path);

  useEffect(() => {
    const t = found?.route.title;
    document.title = t ? `${typeof t === 'function' ? t(found.params) : t} · TALHEX` : 'TALHEX – People & HR Solutions';
  }, [path, found?.route]);

  if (!ready) return <div class="boot"><Loading label="Starting TALHEX…" /></div>;
  if (bootError) return <div class="boot"><ErrorState error={{ message: bootError }} onRetry={() => location.reload()} /></div>;

  if (area) {
    if (!me?.user) return <Redirect to={withQuery('/login', { next: path })} />;
    let content;
    if (me.active.portal !== area.portal) content = <WrongPortal me={me} area={area} />;
    else if (!found) content = <NotFound me={me} />;
    else {
      const mod = found.route.module && PORTALS[area.portal].modules.find((m) => m.key === found.route.module);
      if (mod && !modulesFor(me).some((m) => m.key === mod.key)) content = <ModuleUnavailable module={mod} me={me} />;
      else { const V = found.route.view; content = <V params={found.params} query={query} me={me} />; }
    }
    return <><AppLayout module={found?.route.module}><Boundary key={path}>{content}</Boundary></AppLayout><Overlays /></>;
  }

  if (!found) return <><PublicLayout><div class="container section-pad"><NotFound me={me} /></div></PublicLayout><Overlays /></>;
  const V = found.route.view;
  const view = <Boundary key={path}><V params={found.params} query={query} me={me} /></Boundary>;
  const layout = found.route.layout === 'auth' ? <AuthLayout aside={found.route.aside}>{view}</AuthLayout> : found.route.layout === 'bare' ? view : <PublicLayout>{view}</PublicLayout>;
  return <>{layout}<Overlays /></>;
}
