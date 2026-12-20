// TALHEX UI kit. Conventions:
// * Status is always communicated with text + colour (never colour alone).
// * Muted gold is reserved for the shortlist highlight — never for body text.
// * Components are small and composable; layout comes from CSS utility classes in styles/ui.css.
import { createContext } from 'preact';
import { useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  AlertTriangle, ArrowLeft, BarChart3, Briefcase, Building2, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronRight, ChevronUp,
  ClipboardCheck, Clock, Download, Eye, FileText, FolderOpen, Headset, HeartHandshake, Home, Inbox, Info, LayoutDashboard, Loader2, Lock,
  MessageSquare, PackageCheck, ScrollText, Search, Settings, ShieldCheck, TrendingUp, Upload, UserRound, Users, Wallet, X, XCircle,
} from 'lucide-preact';
import { formatDateTime, formatShortDate, initials, relativeTime } from '../../../core/format.js';
import { SLA_STATES } from '../../../core/sla.js';
import { STAGE } from '../../../core/workflow.js';
import { href as routeHref, Link, navigate } from '../lib/router.jsx';
import { closeDialog, dismissToast, openDocument, useStore } from '../lib/store.js';

const cx = (...a) => a.flat().filter(Boolean).join(' ');
export { cx };

// ------------------------------------------------------------------ icons (module navigation uses names from core/features.js)
export const ICONS = { LayoutDashboard, Briefcase, Users, FolderOpen, ClipboardCheck, Wallet, CalendarDays, TrendingUp, HeartHandshake, Headset, BarChart3, Settings, UserRound, Search, MessageSquare, ShieldCheck, Home, FileText, Clock, Inbox, Building2, PackageCheck, ScrollText };
export function Icon({ name, size = 18, ...rest }) {
  const C = ICONS[name] || Info;
  return <C size={size} aria-hidden="true" {...rest} />;
}

// ------------------------------------------------------------------ buttons
/**
 * <Button variant="primary|secondary|ghost|danger|link" size="sm|md|lg" icon={Plus} to="/path" loading>
 * `to` renders an internal link; `href` an external one.
 */
export function Button({ variant = 'primary', size = 'md', icon: I, iconRight: IR, loading, disabled, to, href, type = 'button', block, children, class: cls, ...rest }) {
  const c = cx('btn', `btn-${variant}`, `btn-${size}`, block && 'btn-block', !children && 'btn-icon-only', cls);
  const inner = <>
    {loading ? <Loader2 size={16} class="spin" aria-hidden="true" /> : I ? <I size={size === 'sm' ? 15 : 17} aria-hidden="true" /> : null}
    {children && <span>{children}</span>}
    {IR && !loading && <IR size={16} aria-hidden="true" />}
  </>;
  if (to && !disabled) return <Link to={to} class={c} {...rest}>{inner}</Link>;
  if (href && !disabled) return <a href={href} class={c} target="_blank" rel="noopener noreferrer" {...rest}>{inner}</a>;
  return <button type={type} class={c} disabled={disabled || loading} aria-busy={loading ? 'true' : undefined} {...rest}>{inner}</button>;
}

export function IconButton({ label, icon: I, size = 18, class: cls, ...rest }) {
  return <button type="button" class={cx('icon-btn', cls)} aria-label={label} title={label} {...rest}><I size={size} aria-hidden="true" /></button>;
}

// ------------------------------------------------------------------ status
const TONE_ICON = { success: CheckCircle2, warning: AlertTriangle, danger: XCircle, info: Info, gold: Check };
/** Generic status pill. tone: neutral | info | success | warning | danger | muted | gold | slate | action | plum */
export function Pill({ tone = 'neutral', children, title, icon, class: cls, size }) {
  const I = icon === false ? null : icon || TONE_ICON[tone];
  return <span class={cx('pill', `tone-${tone}`, size === 'sm' && 'pill-sm', cls)} title={title}>
    {I ? <I size={13} aria-hidden="true" /> : <span class="dot" aria-hidden="true" />}
    <span>{children}</span>
  </span>;
}
export function StagePill({ stage, label, audience = 'internal', size }) {
  const s = STAGE[stage];
  if (!s) return <Pill>{label || stage}</Pill>;
  return <Pill tone={s.tone} size={size} title={s.description}>{label || (audience === 'candidate' ? s.candidateLabel : s.label)}</Pill>;
}
/** `sla` is the object returned by core/sla.js evaluateSla (requirement rows include it as `sla`). */
export function SlaBadge({ sla, showDetail = false }) {
  if (!sla) return null;
  const tone = sla.tone || SLA_STATES[sla.state]?.tone || 'neutral';
  return <span class="sla-badge">
    <Pill tone={tone} title={sla.detail} icon={Clock}>{sla.label}</Pill>
    {showDetail && sla.detail && <span class="muted small">{sla.detail}</span>}
  </span>;
}
export function Badge({ children, tone = 'plum' }) { return children ? <span class={cx('badge', `tone-${tone}`)}>{children}</span> : null; }
export function ReleaseBadge({ release }) { return release ? <span class="release-badge" title={`Planned for Release ${release}`}>R{release}</span> : null; }
export function Locked({ children = 'Locked until shortlist' }) { return <span class="locked"><Lock size={13} aria-hidden="true" />{children}</span>; }

// ------------------------------------------------------------------ layout blocks
export function PageHeader({ title, subtitle, eyebrow, back, actions, meta, children }) {
  return <header class="page-header">
    {back && <Link to={back.to} class="back-link"><ArrowLeft size={16} aria-hidden="true" />{back.label || 'Back'}</Link>}
    <div class="page-header-row">
      <div class="page-header-text">
        {eyebrow && <div class="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {subtitle && <p class="page-subtitle">{subtitle}</p>}
        {meta && <div class="page-meta">{meta}</div>}
      </div>
      {actions && <div class="page-actions">{actions}</div>}
    </div>
    {children}
  </header>;
}

export function Card({ title, subtitle, actions, children, pad = true, class: cls, footer, icon: I, id }) {
  return <section class={cx('card', cls)} id={id}>
    {(title || actions) && <div class="card-head">
      <div>
        {title && <h2 class="card-title">{I && <I size={18} aria-hidden="true" />}{title}</h2>}
        {subtitle && <p class="card-subtitle">{subtitle}</p>}
      </div>
      {actions && <div class="card-actions">{actions}</div>}
    </div>}
    <div class={pad ? 'card-body' : 'card-body flush'}>{children}</div>
    {footer && <div class="card-foot">{footer}</div>}
  </section>;
}

export function MetricCard({ label, value, hint, icon: I, tone, to }) {
  const body = <>
    <div class="metric-top">{I && <span class={cx('metric-icon', tone && `tone-${tone}`)}><I size={18} aria-hidden="true" /></span>}<span class="metric-label">{label}</span></div>
    <div class="metric-value">{value}</div>
    {hint && <div class="metric-hint">{hint}</div>}
  </>;
  return to ? <Link to={to} class="metric-card is-link">{body}</Link> : <div class="metric-card">{body}</div>;
}

export function KV({ items, cols = 2 }) {
  return <dl class={cx('kv', `cols-${cols}`)}>
    {items.filter(Boolean).map(([k, v, extra]) => <div class="kv-item" key={k}><dt>{k}</dt><dd>{v ?? '—'}{extra}</dd></div>)}
  </dl>;
}

export function Banner({ tone = 'info', title, children, actions, icon }) {
  const I = icon || TONE_ICON[tone] || Info;
  return <div class={cx('banner', `tone-${tone}`)} role={tone === 'danger' ? 'alert' : 'status'}>
    <I size={18} aria-hidden="true" class="banner-icon" />
    <div class="banner-text">{title && <strong>{title}</strong>}{children && <div>{children}</div>}</div>
    {actions && <div class="banner-actions">{actions}</div>}
  </div>;
}

/** Prototype annotations (`kind="prototype"`) are hidden when annotations are switched off in the demo panel. */
export function Note({ kind = 'prototype', title, children }) {
  const on = useStore((s) => s.me?.flags?.annotations !== false);
  if (kind === 'prototype' && !on) return null;
  const label = { prototype: 'Prototype note', privacy: 'Privacy', info: 'Note', warning: 'Important' }[kind];
  return <aside class={cx('note', `note-${kind}`)}>
    <div class="note-label">{title || label}</div>
    <div class="note-body">{children}</div>
  </aside>;
}

/** `as="h1"` when the empty state IS the page (not found, no access), so every page keeps a top-level heading. */
export function EmptyState({ icon: I = Inbox, title, children, action, as: T = 'div' }) {
  return <div class="empty">
    <span class="empty-icon"><I size={22} aria-hidden="true" /></span>
    <T class="empty-title">{title}</T>
    {children && <div class="empty-text">{children}</div>}
    {action && <div class="empty-action">{action}</div>}
  </div>;
}

export function Loading({ label = 'Loading…', inline }) {
  return <div class={cx('loading', inline && 'inline')} role="status"><Loader2 size={18} class="spin" aria-hidden="true" /><span>{label}</span></div>;
}

export function ErrorState({ error, onRetry }) {
  const notFound = error?.code === 'NOT_FOUND' || error?.status === 404;
  const forbidden = error?.code === 'FORBIDDEN' || error?.status === 403;
  // When the failed query is the whole page (e.g. a record outside your access), its title becomes the page's h1.
  const ref = useRef(null);
  const [isPage, setIsPage] = useState(false);
  useLayoutEffect(() => { const main = ref.current?.closest('main') || document; setIsPage(!main.querySelector('h1')); }, []);
  const T = isPage ? 'h1' : 'div';
  return <div class="empty error-state" role="alert" ref={ref}>
    <span class="empty-icon tone-danger">{forbidden ? <Lock size={22} /> : <AlertTriangle size={22} />}</span>
    <T class="empty-title">{notFound ? 'Not found' : forbidden ? 'You don’t have access to this' : 'Something went wrong'}</T>
    <div class="empty-text">{error?.message || 'Please try again.'}</div>
    {onRetry && !notFound && !forbidden && <div class="empty-action"><Button variant="secondary" onClick={onRetry}>Try again</Button></div>}
  </div>;
}

/** `<Query q={useApi(...)}>{(data) => …}</Query>` renders loading / error states for you. */
export function Query({ q, children, loading }) {
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />;
  if (q.loading || q.data === undefined) return loading || <Loading />;
  return children(q.data);
}

export function Avatar({ name, size = 36, tone = 'plum', locked }) {
  return <span class={cx('avatar', `tone-${tone}`)} style={{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.38)}px` }} aria-hidden="true">
    {locked ? <Lock size={Math.round(size * 0.42)} /> : initials(name || '?')}
  </span>;
}

export function Progress({ value, max = 100, label, tone = 'plum' }) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  return <div class="progress-wrap">
    {label && <div class="progress-label"><span>{label}</span><span>{pct}%</span></div>}
    <div class={cx('progress', `tone-${tone}`)} role="progressbar" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100" aria-label={label}><span style={{ width: `${pct}%` }} /></div>
  </div>;
}

/** Chevron pipeline. items: [{ key, label, count, highlight, hint }] */
export function Pipeline({ items, active, onSelect, label = 'Pipeline' }) {
  return <ol class="pipeline" aria-label={label}>
    {items.map((it) => {
      const Tag = onSelect ? 'button' : 'div';
      return <li key={it.key} class={cx('pipeline-step', it.highlight && 'is-highlight', active === it.key && 'is-active')}>
        <Tag type={onSelect ? 'button' : undefined} onClick={onSelect ? () => onSelect(it.key) : undefined} aria-pressed={onSelect ? active === it.key : undefined} title={it.hint}>
          <span class="pipeline-count">{it.count ?? '—'}</span>
          <span class="pipeline-label">{it.label}</span>
        </Tag>
      </li>;
    })}
  </ol>;
}

export function Stepper({ steps, current }) {
  return <ol class="stepper">
    {steps.map((s, i) => {
      const state = i < current ? 'done' : i === current ? 'current' : 'todo';
      return <li key={s} class={cx('step', `is-${state}`)} aria-current={state === 'current' ? 'step' : undefined}>
        <span class="step-dot">{state === 'done' ? <Check size={14} aria-hidden="true" /> : i + 1}</span>
        <span class="step-label">{s}</span>
      </li>;
    })}
  </ol>;
}

/** items: [{ at, title, body, tone, actor }] — newest first is up to the caller. */
export function Timeline({ items, empty = 'Nothing yet.' }) {
  if (!items?.length) return <p class="muted">{empty}</p>;
  return <ol class="timeline">
    {items.map((it, i) => <li key={i} class={cx('timeline-item', it.tone && `tone-${it.tone}`)}>
      <span class="timeline-dot" aria-hidden="true" />
      <div class="timeline-content">
        <div class="timeline-title">{it.title}</div>
        {it.body && <div class="timeline-body">{it.body}</div>}
        <div class="timeline-meta">{[it.actor, it.at && <time title={formatDateTime(it.at)}>{relativeTime(it.at)}</time>].filter(Boolean).reduce((acc, x, j) => (j ? [...acc, ' · ', x] : [x]), [])}</div>
      </div>
    </li>)}
  </ol>;
}

export function Tabs({ tabs, value, onChange, label = 'Sections' }) {
  return <div class="tabs" role="tablist" aria-label={label}>
    {tabs.filter(Boolean).map((t) => <button key={t.id} type="button" role="tab" aria-selected={value === t.id} class={cx('tab', value === t.id && 'is-active')} onClick={() => onChange(t.id)}>
      {t.label}{t.count !== undefined && <span class="tab-count">{t.count}</span>}
    </button>)}
  </div>;
}

export function DateText({ value, withTime, relative }) {
  if (!value) return <span class="muted">—</span>;
  return <time dateTime={value} title={formatDateTime(value)}>{relative ? relativeTime(value) : withTime ? formatDateTime(value) : formatShortDate(value)}</time>;
}

// ------------------------------------------------------------------ table
/**
 * columns: [{ key, label, render?(row), sort?: (row)=>value | true, align?, width?, class? }]
 * rowHref(row) makes rows navigable (keyboard accessible); onRowClick for custom actions.
 */
export function Table({ columns, rows, rowKey = 'id', rowHref, onRowClick, empty = 'Nothing to show.', initialSort, dense, caption, rowClass }) {
  const [sort, setSort] = useState(initialSort || null); // { key, dir }
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sort) return rows;
    const get = typeof col.sort === 'function' ? col.sort : (r) => r[col.key];
    return [...rows].sort((a, b) => {
      const x = get(a); const y = get(b);
      const r = x == null ? 1 : y == null ? -1 : typeof x === 'number' ? x - y : String(x).localeCompare(String(y));
      return sort.dir === 'desc' ? -r : r;
    });
  }, [rows, sort, columns]);
  if (!rows?.length) return <div class="table-empty">{typeof empty === 'string' ? <p class="muted">{empty}</p> : empty}</div>;
  const toggle = (key) => setSort((s) => (s?.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));
  return <div class="table-wrap">
    <table class={cx('table', dense && 'dense')}>
      {caption && <caption class="sr-only">{caption}</caption>}
      <thead><tr>{columns.map((c) => <th key={c.key} style={c.width ? { width: c.width } : undefined} class={cx(c.align && `align-${c.align}`)} aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
        {c.sort ? <button type="button" class="th-sort" onClick={() => toggle(c.key)}>{c.label}{sort?.key === c.key ? (sort.dir === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <span class="th-sort-ph" />}</button> : c.label}
      </th>)}</tr></thead>
      <tbody>{sorted.map((r) => {
        const to = rowHref?.(r);
        const click = to ? () => navigate(to) : onRowClick ? () => onRowClick(r) : null;
        return <tr key={r[rowKey]} class={cx(click && 'is-clickable', rowClass?.(r))} onClick={click ? (e) => { if (!e.target.closest('a,button,input,select,textarea,label')) click(); } : undefined}>
          {columns.map((c, i) => <td key={c.key} class={cx(c.align && `align-${c.align}`, c.class)}>
            {i === 0 && to ? <Link to={to} class="row-link">{c.render ? c.render(r) : r[c.key]}</Link> : c.render ? c.render(r) : r[c.key] ?? '—'}
          </td>)}
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

// ------------------------------------------------------------------ overlays
export function Modal({ open, title, description, onClose, children, footer, size = 'md' }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    setTimeout(() => ref.current?.querySelector('input,select,textarea,button:not(.modal-close)')?.focus(), 30);
    return () => { document.removeEventListener('keydown', onKey); document.body.classList.remove('modal-open'); prev?.focus?.(); };
  }, [open]);
  if (!open) return null;
  return <div class="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
    <div class={cx('modal', `modal-${size}`)} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref}>
      <div class="modal-head">
        <div><h2 id={titleId}>{title}</h2>{description && <p class="muted">{description}</p>}</div>
        {onClose && <IconButton class="modal-close" label="Close" icon={X} onClick={onClose} />}
      </div>
      <div class="modal-body">{children}</div>
      {footer && <div class="modal-foot">{footer}</div>}
    </div>
  </div>;
}

/** Rendered once in the app root; opened with `ask()` from lib/store.js. */
export function DialogHost() {
  const d = useStore((s) => s.dialog);
  const [vals, setVals] = useState({});
  const [err, setErr] = useState(null);
  useEffect(() => { setVals(Object.fromEntries((d?.fields || []).map((f) => [f.name, f.value ?? (f.type === 'checkbox' ? false : '')]))); setErr(null); }, [d]);
  if (!d) return null;
  const submit = (e) => {
    e.preventDefault();
    for (const f of d.fields || []) {
      const v = vals[f.name];
      if (f.required && (f.type === 'checkbox' ? !v : !String(v || '').trim())) return setErr(`${f.label} is required.`);
      if (f.minLength && String(v || '').trim().length < f.minLength) return setErr(`${f.label} needs at least ${f.minLength} characters.`);
    }
    closeDialog(vals);
  };
  return <Modal open title={d.title} onClose={() => closeDialog(null)} size={d.size || 'sm'}>
    <form onSubmit={submit} class="stack">
      {d.message && <div class="dialog-message">{d.message}</div>}
      {(d.fields || []).map((f) => <Field key={f.name} label={f.type === 'checkbox' ? null : f.label} hint={f.help}>
        {f.type === 'textarea' ? <Textarea value={vals[f.name]} placeholder={f.placeholder} onInput={(e) => setVals({ ...vals, [f.name]: e.currentTarget.value })} rows={f.rows || 3} />
          : f.type === 'select' ? <Select value={vals[f.name]} options={f.options} placeholder={f.placeholder} onChange={(e) => setVals({ ...vals, [f.name]: e.currentTarget.value })} />
          : f.type === 'checkbox' ? <Checkbox label={f.label} checked={!!vals[f.name]} onChange={(e) => setVals({ ...vals, [f.name]: e.currentTarget.checked })} />
          : <Input type={f.type || 'text'} value={vals[f.name]} placeholder={f.placeholder} min={f.min} max={f.max} onInput={(e) => setVals({ ...vals, [f.name]: e.currentTarget.value })} />}
      </Field>)}
      {err && <p class="field-error" role="alert">{err}</p>}
      <div class="modal-foot inline">
        <Button variant="ghost" onClick={() => closeDialog(null)}>{d.cancelLabel || 'Cancel'}</Button>
        <Button type="submit" variant={d.tone === 'danger' ? 'danger' : 'primary'}>{d.confirmLabel || 'Confirm'}</Button>
      </div>
    </form>
  </Modal>;
}

export function Toaster() {
  const toasts = useStore((s) => s.toasts);
  return <div class="toaster" aria-live="polite" aria-atomic="false">
    {toasts.map((t) => <div key={t.id} class={cx('toast', `tone-${t.tone}`)} role={t.tone === 'error' ? 'alert' : 'status'}>
      {t.tone === 'success' ? <CheckCircle2 size={18} aria-hidden="true" /> : t.tone === 'error' ? <XCircle size={18} aria-hidden="true" /> : <Info size={18} aria-hidden="true" />}
      <span>{t.message}</span>
      <IconButton label="Dismiss" icon={X} size={16} onClick={() => dismissToast(t.id)} />
    </div>)}
  </div>;
}

/** Simple dropdown menu. items: [{ label, onClick, to, icon, danger, hint, divider, header }] */
export function Menu({ trigger, items, align = 'right', label = 'Menu', class: cls }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', key); };
  }, [open]);
  return <div class={cx('menu', cls)} ref={ref}>
    <button type="button" class="menu-trigger" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>{trigger}</button>
    {open && <div class={cx('menu-pop', `align-${align}`)} role="menu">
      {items.filter(Boolean).map((it, i) => it.divider ? <hr key={i} />
        : it.header ? <div key={i} class="menu-header">{it.header}</div>
        : <button key={i} type="button" role="menuitem" class={cx('menu-item', it.danger && 'is-danger', it.active && 'is-active')} onClick={() => { setOpen(false); if (it.to) navigate(it.to); else it.onClick?.(); }}>
          {it.icon && <it.icon size={16} aria-hidden="true" />}
          <span class="menu-item-text"><span>{it.label}</span>{it.hint && <small>{it.hint}</small>}</span>
          {it.active && <Check size={15} aria-hidden="true" />}
        </button>)}
    </div>}
  </div>;
}

// ------------------------------------------------------------------ forms
const FieldCtx = createContext(null);
export function Field({ label, hint, error, required, children, class: cls, optional }) {
  const id = useId();
  return <FieldCtx.Provider value={{ id, describedBy: hint || error ? `${id}-desc` : undefined, invalid: !!error }}>
    <div class={cx('field', error && 'has-error', cls)}>
      {label && <label class="field-label" for={id}>{label}{required && <span class="req" aria-hidden="true"> *</span>}{optional && <span class="optional"> (optional)</span>}</label>}
      {children}
      {(hint || error) && <div id={`${id}-desc`} class={error ? 'field-error' : 'field-hint'}>{error || hint}</div>}
    </div>
  </FieldCtx.Provider>;
}
const useField = () => useContext(FieldCtx) || {};
export function Input({ class: cls, ...p }) { const f = useField(); return <input id={f.id} aria-describedby={f.describedBy} aria-invalid={f.invalid || undefined} class={cx('input', cls)} {...p} value={p.value ?? ''} />; }
export function Textarea({ class: cls, rows = 4, ...p }) { const f = useField(); return <textarea id={f.id} aria-describedby={f.describedBy} aria-invalid={f.invalid || undefined} class={cx('input', 'textarea', cls)} rows={rows} {...p} value={p.value ?? ''} />; }
/** options: [{ value, label }] or [[value, label]] or { value: label } */
export function Select({ options, placeholder, class: cls, ...p }) {
  const f = useField();
  const opts = Array.isArray(options) ? options.map((o) => (Array.isArray(o) ? { value: o[0], label: o[1] } : typeof o === 'string' ? { value: o, label: o } : o)) : Object.entries(options || {}).map(([value, l]) => ({ value, label: typeof l === 'string' ? l : l.label }));
  return <select id={f.id} aria-describedby={f.describedBy} class={cx('input', 'select', cls)} {...p} value={p.value ?? ''}>
    {placeholder !== undefined && <option value="" disabled={p.required}>{placeholder}</option>}
    {opts.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
  </select>;
}
export function Checkbox({ label, hint, class: cls, ...p }) {
  return <label class={cx('check', cls)}>
    <input type="checkbox" {...p} />
    <span class="check-text"><span>{label}</span>{hint && <small>{hint}</small>}</span>
  </label>;
}
export function Toggle({ label, hint, checked, onChange, disabled }) {
  return <label class="toggle">
    <input type="checkbox" role="switch" checked={checked} onChange={onChange} disabled={disabled} />
    <span class="toggle-track" aria-hidden="true"><span class="toggle-thumb" /></span>
    <span class="check-text"><span>{label}</span>{hint && <small>{hint}</small>}</span>
  </label>;
}
/** Large selectable cards. options: [{ value, label, description, icon, badge }] */
export function RadioCards({ name, options, value, onChange, columns = 3 }) {
  return <div class={cx('radio-cards', `cols-${columns}`)} role="radiogroup">
    {options.map((o) => <label key={o.value} class={cx('radio-card', value === o.value && 'is-selected')}>
      <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
      <span class="radio-card-head">{o.icon && <o.icon size={18} aria-hidden="true" />}<strong>{o.label}</strong>{o.badge}</span>
      {o.description && <span class="radio-card-text">{o.description}</span>}
      {o.children}
    </label>)}
  </div>;
}
/** Multi-select as checkbox chips. options: [{ value, label }] or strings */
export function MultiCheck({ options, value = [], onChange }) {
  const opts = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const toggle = (v) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return <div class="chips">{opts.map((o) => <label key={o.value} class={cx('chip', value.includes(o.value) && 'is-selected')}>
    <input type="checkbox" checked={value.includes(o.value)} onChange={() => toggle(o.value)} />{value.includes(o.value) && <Check size={14} aria-hidden="true" />}{o.label}
  </label>)}</div>;
}

/** Controlled form state helper: const { values, set, bind, bindCheck, reset } = useForm({ title: '' }) */
export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const set = (k, v) => setValues((s) => (typeof k === 'object' ? { ...s, ...k } : { ...s, [k]: v }));
  return {
    values, set, reset: (v = initial) => setValues(v),
    bind: (k) => ({ value: values[k] ?? '', onInput: (e) => set(k, e.currentTarget.value), onChange: (e) => set(k, e.currentTarget.value), name: k }),
    bindCheck: (k) => ({ checked: !!values[k], onChange: (e) => set(k, e.currentTarget.checked), name: k }),
  };
}

const MAX_UPLOAD = 5 * 1024 * 1024;
const ACCEPT = { 'application/pdf': 'PDF', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX', 'image/png': 'PNG', 'image/jpeg': 'JPG' };
/** File picker that reads the file as base64: onFile({ filename, mime, base64, size }). */
export function FileDrop({ onFile, label = 'Choose a file', hint = 'PDF, DOCX, PNG or JPG · max 5 MB', disabled }) {
  const [err, setErr] = useState(null);
  const [drag, setDrag] = useState(false);
  const read = (file) => {
    setErr(null);
    if (!file) return;
    if (!ACCEPT[file.type]) return setErr('Upload a PDF, Word (.docx), PNG or JPG file.');
    if (file.size > MAX_UPLOAD) return setErr('Files must be 5 MB or smaller.');
    const r = new FileReader();
    r.onload = () => onFile({ filename: file.name, mime: file.type, size: file.size, base64: String(r.result).split(',')[1] || '' });
    r.onerror = () => setErr('Could not read the file.');
    r.readAsDataURL(file);
  };
  return <div>
    <label class={cx('filedrop', drag && 'is-drag', disabled && 'is-disabled')} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); read(e.dataTransfer.files[0]); }}>
      <input type="file" accept={Object.keys(ACCEPT).join(',')} disabled={disabled} onChange={(e) => { read(e.currentTarget.files[0]); e.currentTarget.value = ''; }} />
      <Upload size={20} aria-hidden="true" />
      <span><strong>{label}</strong> or drag it here</span>
      <small>{hint}</small>
    </label>
    {err && <p class="field-error" role="alert">{err}</p>}
  </div>;
}

// ------------------------------------------------------------------ documents
/** Buttons to preview (PDF) / download a document. `doc`: { id, version?, mime?, filename?, title? } */
export function DocActions({ doc, size = 'sm', label }) {
  const [busy, setBusy] = useState(null);
  const run = async (preview) => { setBusy(preview ? 'p' : 'd'); await openDocument({ id: doc.id, version: doc.version }, { preview }); setBusy(null); };
  const isPdf = !doc.mime || doc.mime === 'application/pdf' || String(doc.filename || doc.id).endsWith('.pdf');
  return <span class="doc-actions">
    {isPdf && <Button variant="ghost" size={size} icon={Eye} loading={busy === 'p'} onClick={() => run(true)} aria-label={`Preview ${doc.title || doc.filename || 'document'}`}>{label ? null : 'View'}</Button>}
    <Button variant="secondary" size={size} icon={Download} loading={busy === 'd'} onClick={() => run(false)} aria-label={`Download ${doc.title || doc.filename || 'document'}`}>{label || 'Download'}</Button>
  </span>;
}

export function FileIcon({ name }) {
  const ext = String(name || '').split('.').pop().toLowerCase();
  return <span class={cx('file-icon', `ext-${ext}`)} aria-hidden="true">{ext.slice(0, 4).toUpperCase() || 'FILE'}</span>;
}

// ------------------------------------------------------------------ misc
export function Section({ title, actions, children, description }) {
  return <section class="section">
    {(title || actions) && <div class="section-head"><div>{title && <h2 class="section-title">{title}</h2>}{description && <p class="muted">{description}</p>}</div>{actions}</div>}
    {children}
  </section>;
}
export function Split({ children, class: cls }) { return <div class={cx('split', cls)}>{children}</div>; }
export function ExternalHref(to) { return routeHref(to); }
export function ChevronLink({ to, children }) { return <Link to={to} class="chevron-link">{children}<ChevronRight size={16} aria-hidden="true" /></Link>; }
export function Hint({ children }) { return <p class="hint"><Info size={14} aria-hidden="true" />{children}</p>; }
export function ShieldNote({ children }) { return <p class="shield-note"><ShieldCheck size={15} aria-hidden="true" />{children}</p>; }
