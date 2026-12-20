// Tiny router: History API when served by the server, hash URLs in the single-file demo (file://).
import { useEffect, useState } from 'preact/hooks';

// Hash URLs work from file:// and on static hosts (e.g. GitHub Pages project sites, where deep links
// cannot be rewritten to index.html). The single-file build marks <html data-router="hash">.
const hashMode = typeof location !== 'undefined' && (location.protocol === 'file:' || document.documentElement.dataset.router === 'hash');
const listeners = new Set();
const emit = () => listeners.forEach((f) => f());

export function currentUrl() {
  const raw = hashMode ? (location.hash.slice(1) || '/') : location.pathname + location.search;
  const [path, qs = ''] = raw.split('?');
  return { path: path.replace(/\/+$/, '') || '/', query: Object.fromEntries(new URLSearchParams(qs)) };
}

export function href(to) { return hashMode ? `#${to}` : to; }

export function navigate(to, { replace = false, keepScroll = false } = {}) {
  if (hashMode) {
    if (replace) location.replace(`#${to}`); else location.hash = to;
  } else {
    history[replace ? 'replaceState' : 'pushState'](null, '', to);
    emit();
  }
  if (!keepScroll) window.scrollTo(0, 0);
}

if (typeof window !== 'undefined') window.addEventListener(hashMode ? 'hashchange' : 'popstate', emit);

export function useUrl() {
  const [url, setUrl] = useState(currentUrl);
  useEffect(() => {
    const f = () => setUrl(currentUrl());
    listeners.add(f);
    return () => listeners.delete(f);
  }, []);
  return url;
}

/** Match `/company/recruitment/:id` against a path. Returns params or null. */
export function matchPath(pattern, path) {
  const p = pattern.split('/').filter(Boolean);
  const s = path.split('/').filter(Boolean);
  if (p.length !== s.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(s[i]);
    else if (p[i] !== s[i]) return null;
  }
  return params;
}

/** Query-string helper: returns a URL for the current path with some query params replaced. */
export function withQuery(path, query) {
  const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
  return qs ? `${path}?${qs}` : path;
}

export function Link({ to, children, class: cls, className, replace, ...rest }) {
  const onClick = (e) => {
    if (rest.onClick) rest.onClick(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || rest.target === '_blank') return;
    e.preventDefault();
    navigate(to, { replace });
  };
  return <a {...rest} href={href(to)} class={cls || className} onClick={onClick}>{children}</a>;
}

export function Redirect({ to }) {
  useEffect(() => { navigate(to, { replace: true }); }, [to]);
  return null;
}
