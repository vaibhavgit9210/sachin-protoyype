// Shared building blocks for the TALHEX internal HR workspace.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Search, X } from 'lucide-preact';
import { formatDate, formatDateTime, relativeTime } from '../../../../core/format.js';
import { ROLES } from '../../../../core/policy.js';
import { REQUIREMENT_STATUS, STAGE } from '../../../../core/workflow.js';
import { navigate, useUrl, withQuery } from '../../lib/router.jsx';
import { act, useApi } from '../../lib/store.js';
import { Avatar, Button, cx, Field, Modal, Pill, Select } from '../../ui/index.jsx';

export const SCREENING_OUTCOMES = { pass: { label: 'Passed screening', tone: 'success' }, hold: { label: 'On hold', tone: 'warning' }, fail: { label: 'Did not meet requirements', tone: 'danger' } };
export const SCAN = { clean: { label: 'Scan clean', tone: 'success' }, infected: { label: 'Blocked — malware', tone: 'danger' }, pending: { label: 'Scanning', tone: 'warning' } };
export const TICKET_STATUS = { open: { label: 'Open', tone: 'info' }, in_progress: { label: 'In progress', tone: 'slate' }, awaiting_requester: { label: 'Awaiting requester', tone: 'warning' }, resolved: { label: 'Resolved', tone: 'success' } };
export const PRIORITY = { high: { label: 'High priority', tone: 'danger' }, normal: { label: 'Normal', tone: 'neutral' }, low: { label: 'Low', tone: 'muted' } };
export const EXPORT_STATUS = { running: { label: 'Running', tone: 'info' }, completed: { label: 'Delivered', tone: 'success' }, failed: { label: 'Delivery failed', tone: 'danger' }, delivered_manually: { label: 'Delivered manually', tone: 'success' } };
export const GRANT_KIND = { candidate_role: 'Candidate → company & full role', client_dossier: 'Client → consented dossier', break_glass: 'Break-glass (super admin)' };
export const CONSENT_METHODS = { phone: 'Phone call', email: 'Email', in_person: 'In person', portal: 'Talent portal' };
export const DESTINATIONS = { zip: 'Workspace download (ZIP)', drive: 'Google Drive (restricted shared drive)' };
export const roleLabel = (role) => ROLES[role]?.label || (role === 'system' ? 'System' : role);

export const fmtBytes = (n) => (n == null ? '—' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);
export const shortHash = (h) => (h ? `${String(h).slice(0, 10)}…` : '—');

export function grantStatus(g, nowIso = new Date().toISOString()) {
  if (g.revokedAt) return { label: 'Revoked', tone: 'muted' };
  if (g.expiresAt && g.expiresAt <= nowIso) return { label: 'Expired', tone: 'muted' };
  return { label: 'Active', tone: 'success' };
}

/** Requirement status pill (+ revision marker). */
export function ReqStatus({ r }) {
  const st = REQUIREMENT_STATUS[r.status] || {};
  return <span class="row-sm">
    <Pill tone={r.statusTone || st.tone} title={r.statusDescription || st.description}>{r.statusLabel || st.short}</Pill>
    {r.revisionPending && <Pill tone="warning" size="sm" title="The client revised a confirmed brief">Revised</Pill>}
  </span>;
}

export function StageText({ stage }) {
  const s = STAGE[stage];
  return <Pill tone={s?.tone || 'neutral'} size="sm" title={s?.description}>{s?.label || stage}</Pill>;
}

export function PersonCell({ name, sub, tone = 'plum', locked }) {
  return <span class="person-cell">
    <Avatar name={name} size={32} tone={tone} locked={locked} />
    <span class="hr-cell-text"><span class="cell-title">{name}</span>{sub && <span class="cell-sub">{sub}</span>}</span>
  </span>;
}

export function When({ at, withTime }) {
  if (!at) return <span class="muted">—</span>;
  return <time dateTime={at} title={formatDateTime(at)}>{withTime ? formatDateTime(at) : relativeTime(at)}</time>;
}

export function DateCell({ at }) {
  if (!at) return <span class="muted">—</span>;
  return <span class="hr-date"><span>{formatDate(at)}</span><span class="cell-sub">{relativeTime(at)}</span></span>;
}

/** Horizontal filter bar. */
export function FilterBar({ children, onReset, active }) {
  return <div class="hr-filters" role="search">
    {children}
    {active && onReset && <Button variant="ghost" size="sm" icon={X} onClick={onReset}>Clear filters</Button>}
  </div>;
}

export function SearchBox({ value, onInput, placeholder = 'Search…', label = 'Search' }) {
  return <label class="hr-search">
    <Search size={16} aria-hidden="true" />
    <span class="sr-only">{label}</span>
    <input type="search" class="input" value={value} placeholder={placeholder} onInput={(e) => onInput(e.currentTarget.value)} />
  </label>;
}

export function FilterSelect({ label, value, options, onChange, all = 'All' }) {
  return <label class="hr-filter">
    <span class="hr-filter-label">{label}</span>
    <Select value={value} options={[['', all], ...options]} onChange={(e) => onChange(e.currentTarget.value)} />
  </label>;
}

/** Filter state stored in the URL query (shareable, survives reloads). */
export function useQueryFilters(query, keys) {
  const { path } = useUrl();
  const values = Object.fromEntries(keys.map((k) => [k, query[k] || '']));
  const set = (k, v) => navigate(withQuery(path, { ...query, [k]: v || undefined }), { replace: true, keepScroll: true });
  const reset = () => navigate(path, { replace: true, keepScroll: true });
  return { values, set, reset, active: keys.some((k) => query[k]) };
}

/** Debounced text value for search boxes. */
export function useDebounced(value, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export function Count({ n, label }) { return <span class="hr-count"><strong>{n}</strong> {label}</span>; }

export function Section({ title, count, actions, children, tone, description, id }) {
  return <section class={cx('card', 'hr-section', tone && `hr-section-${tone}`)} id={id}>
    <div class="hr-section-head">
      <div><h2 class="card-title">{title}{count !== undefined && <span class="hr-section-count">{count}</span>}</h2>{description && <p class="card-subtitle">{description}</p>}</div>
      {actions && <div class="card-actions">{actions}</div>}
    </div>
    {children}
  </section>;
}

/** Modal to add a talent-pool person to a confirmed requirement. Provide either `personId` or `requirementId`. */
export function AddToRequirementModal({ open, onClose, personId, personName, requirementId, requirementTitle }) {
  const reqs = useApi(open && !requirementId ? 'requirements.list' : null, { status: 'active' });
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const people = useApi(open && !personId ? 'hr.talentSearch' : null, { q: dq });
  const [sel, setSel] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setSel(''); setQ(''); } }, [open]);
  const eligible = (reqs.data || []).filter((r) => ['confirmed', 'on_hold'].includes(r.status));
  const submit = async () => {
    setBusy(true);
    const r = await act('hr.addToRequirement', { personId: personId || sel, requirementId: requirementId || sel }, { success: (row) => `${row.name || 'Candidate'} added as ${row.ref}. Next: record consent.` });
    setBusy(false);
    if (r) { onClose(); navigate(`/hr/applications/${r.applicationId}`); }
  };
  return <Modal open={open} onClose={onClose} title={personId ? `Add ${personName || 'candidate'} to a requirement` : `Add a candidate to ${requirementTitle || 'this requirement'}`} size="md"
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy} disabled={!sel}>Add to requirement</Button></>}>
    <div class="stack">
      {personId ? <>
        <Field label="Requirement" hint="Only confirmed (or on-hold) briefs you can access are listed.">
          <Select value={sel} placeholder="Choose a requirement" options={eligible.map((r) => [r.id, `${r.title} · ${r.companyName} (${r.ref})`])} onChange={(e) => setSel(e.currentTarget.value)} />
        </Field>
        {reqs.data && !eligible.length && <p class="muted small">No confirmed requirements available to you.</p>}
      </> : <>
        <SearchBox value={q} onInput={setQ} placeholder="Search talent by name, skill, city…" />
        <div class="hr-pick-list" role="radiogroup" aria-label="Talent">
          {(people.data || []).slice(0, 30).map((p) => <label key={p.personId} class={cx('hr-pick', sel === p.personId && 'is-selected')}>
            <input type="radio" name="hr-pick" checked={sel === p.personId} onChange={() => setSel(p.personId)} />
            <PersonCell name={p.fullName} sub={`${p.headline || '—'} · ${p.experienceYears ?? '?'} yrs · ${p.city || '—'}`} tone="slate" />
            <span class="muted small">{p.openApplications ? `${p.openApplications} open` : ''}</span>
          </label>)}
          {people.data && !people.data.length && <p class="muted small">No matches.</p>}
        </div>
      </>}
      <p class="hint small">The candidate's blocked-companies list is checked on the server. They are notified (if they have an account) and asked to review consent. Company details stay hidden from them until shortlist.</p>
    </div>
  </Modal>;
}

/** Company filter options: from hr.companies for HR managers / super admins, otherwise derived from the rows shown. */
export function useCompanyOptions(me, rows = [], idKey = 'companyId', nameKey = 'companyName') {
  const canList = ['talhex_hr', 'super_admin'].includes(me?.active?.role);
  const q = useApi(canList ? 'hr.companies' : null);
  return useMemo(() => {
    if (canList) return (q.data || []).filter((c) => c.accessible).map((c) => [c.id, c.name]);
    const m = new Map();
    for (const r of rows || []) if (r?.[idKey]) m.set(r[idKey], r[nameKey] || r[idKey]);
    return [...m.entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  }, [canList, q.data, rows]);
}
