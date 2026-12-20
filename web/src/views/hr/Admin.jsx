// Super admin: workflow settings, break-glass (time-limited, logged), grant ledger, users & roles.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { CalendarDays, KeyRound, Plus, Save, ShieldAlert, Trash2, Users } from 'lucide-preact';
import { formatDate, formatDateTime, formatTime } from '../../../../core/format.js';
import { navigate } from '../../lib/router.jsx';
import { act, invalidate, refreshMe, useApi, useStore } from '../../lib/store.js';
import {
  Banner, Button, Card, cx, EmptyState, Field, Input, Note, PageHeader, Pill, Query, Select, Table, Tabs, Textarea, Toggle,
} from '../../ui/index.jsx';
import { Count, FilterBar, FilterSelect, GRANT_KIND, grantStatus, roleLabel, SearchBox, useQueryFilters } from './shared.jsx';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Server clock skew (demo clock may be shifted): serverNow ≈ Date.now() + skew. */
function useServerNow() {
  const flagsNow = useStore((s) => s.me?.flags?.now);
  const skew = useMemo(() => (flagsNow ? Date.parse(flagsNow) - Date.now() : 0), [flagsNow]);
  const [t, setT] = useState(Date.now() + skew);
  useEffect(() => { setT(Date.now() + skew); const id = setInterval(() => setT(Date.now() + skew), 1000); return () => clearInterval(id); }, [skew]);
  return t;
}

const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ------------------------------------------------------------------ settings
function SettingsTab({ me }) {
  const q = useApi('admin.settings');
  return <Query q={q}>{(s) => <SettingsForm key={JSON.stringify(s)} s={s} me={me} />}</Query>;
}

function SettingsForm({ s, me }) {
  const [v, setV] = useState(() => structuredClone(s));
  const [hol, setHol] = useState({ date: '', name: '' });
  const [busy, setBusy] = useState(false);
  const cal = v.slaCalendar;
  const setCal = (patch) => setV({ ...v, slaCalendar: { ...cal, ...patch } });
  const dirty = JSON.stringify(v) !== JSON.stringify(s);
  const minMaxBad = Number(cal.targetMinDays) > Number(cal.targetMaxDays);
  const save = async () => {
    setBusy(true);
    await act('admin.updateSettings', {
      blindShortlist: v.blindShortlist, requireAssessmentOrWaiver: v.requireAssessmentOrWaiver, retentionMonths: Number(v.retentionMonths), pricingApproved: v.pricingApproved,
      slaCalendar: { targetMinDays: Number(cal.targetMinDays), targetMaxDays: Number(cal.targetMaxDays), atRiskWhenRemainingDays: Number(cal.atRiskWhenRemainingDays), revisionRule: cal.revisionRule, holidays: cal.holidays },
    }, { success: 'Settings saved. The change is in the audit log.' });
    setBusy(false);
  };
  const addHoliday = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(hol.date) || hol.name.trim().length < 2) return;
    setCal({ holidays: [...cal.holidays.filter((h) => h.date !== hol.date), { date: hol.date, name: hol.name.trim() }].sort((a, b) => a.date.localeCompare(b.date)) });
    setHol({ date: '', name: '' });
  };
  const setFlag = async (patch) => { const r = await act('demo.setFlags', patch, { invalidate: false }); if (r) { await refreshMe(); invalidate(); } };
  return <div class="stack">
    {dirty && <Banner tone="info" title="Unsaved changes" actions={<><Button size="sm" variant="ghost" onClick={() => setV(structuredClone(s))}>Discard</Button><Button size="sm" icon={Save} loading={busy} disabled={minMaxBad} onClick={save}>Save settings</Button></>}>Workflow changes apply to all clients immediately.</Banner>}
    <div class="grid cols-2 gap-lg">
      <Card title="Shortlist & privacy rules">
        <div class="stack">
          <Toggle label="Blind shortlist" hint="Name, contact, CV and current employer are released to the client only after the candidate confirms interest in that company." checked={v.blindShortlist} onChange={(e) => setV({ ...v, blindShortlist: e.currentTarget.checked })} />
          <Toggle label="Assessment or documented waiver required" hint="The shortlist gate fails until an assessment is recorded or waived with a reason." checked={v.requireAssessmentOrWaiver} onChange={(e) => setV({ ...v, requireAssessmentOrWaiver: e.currentTarget.checked })} />
          <Field label="Retention for closed applications (months)" hint="After this, personal history on closed applications is anonymised. Talent accounts are kept until the person deletes them. Final period to be agreed.">
            <Input type="number" min="1" max="84" value={v.retentionMonths} onInput={(e) => setV({ ...v, retentionMonths: e.currentTarget.value })} />
          </Field>
        </div>
      </Card>
      <Card title="Commercial">
        <div class="stack">
          <Toggle label="Pricing approved for publication" hint="While off, the website and onboarding say “by quote / on consultation” and never show prices." checked={v.pricingApproved} onChange={(e) => setV({ ...v, pricingApproved: e.currentTarget.checked })} />
          {v.pricingApproved && <Banner tone="warning" title="Only switch on after management sign-off">The handover requires that no unapproved prices or claims are published.</Banner>}
        </div>
      </Card>
    </div>
    <Card title="Shortlist SLA calendar" icon={CalendarDays} subtitle="Business days in the client’s calendar; the clock starts when TALHEX confirms the brief.">
      <div class="stack">
        <div class="form-grid hr-form-4">
          <Field label="Target from (business days)"><Input type="number" min="1" max="15" value={cal.targetMinDays} onInput={(e) => setCal({ targetMinDays: e.currentTarget.value })} /></Field>
          <Field label="Target up to (business days)" error={minMaxBad ? 'Must be ≥ the minimum.' : undefined}><Input type="number" min="1" max="20" value={cal.targetMaxDays} onInput={(e) => setCal({ targetMaxDays: e.currentTarget.value })} /></Field>
          <Field label="“At risk” when remaining ≤"><Input type="number" min="0" max="5" value={cal.atRiskWhenRemainingDays} onInput={(e) => setCal({ atRiskWhenRemainingDays: e.currentTarget.value })} /></Field>
          <Field label="When a confirmed brief is revised" hint={cal.revisionRule === 'restart' ? `A new ${cal.targetMinDays}–${cal.targetMaxDays} business-day window starts when TALHEX re-confirms.` : 'Days waiting for re-confirmation are paused, then the clock continues.'}>
            <Select value={cal.revisionRule} options={[['restart', 'Restart on re-confirmation'], ['resume', 'Pause, then resume']]} onChange={(e) => setCal({ revisionRule: e.currentTarget.value })} />
          </Field>
        </div>
        <p class="small muted">Time zone {cal.timezone} · working days {cal.workweek.map((d) => WEEKDAYS[d]).join(', ')}. Holidays below are excluded from the count. Festival dates are agreed per client before launch.</p>
        <div class="hr-holidays">
          <ul>{cal.holidays.map((h) => <li key={h.date}><span class="mono small">{h.date}</span><span>{h.name}</span>
            <button type="button" class="hr-iconbtn" aria-label={`Remove ${h.name} ${h.date}`} onClick={() => setCal({ holidays: cal.holidays.filter((x) => x.date !== h.date) })}><Trash2 size={15} aria-hidden="true" /></button></li>)}</ul>
          <div class="hr-holiday-add">
            <Field label="Date"><Input type="date" value={hol.date} onInput={(e) => setHol({ ...hol, date: e.currentTarget.value })} /></Field>
            <Field label="Holiday"><Input value={hol.name} placeholder="e.g. Diwali (client-agreed)" onInput={(e) => setHol({ ...hol, name: e.currentTarget.value })} /></Field>
            <Button variant="secondary" icon={Plus} onClick={addHoliday} disabled={!hol.date || hol.name.trim().length < 2}>Add</Button>
          </div>
        </div>
      </div>
    </Card>
    <div class="row-between">
      <span class="small muted">{dirty ? 'You have unsaved changes.' : 'All changes saved.'}</span>
      <Button icon={Save} loading={busy} disabled={!dirty || minMaxBad} onClick={save}>Save settings</Button>
    </div>
    {me.flags?.demo && <Card title="Prototype controls" subtitle="Demo-only switches (not part of the product).">
      <div class="stack-sm">
        <Toggle label="Simulate Google Drive outage" hint="Drive exports fail with HTTP 503 so you can test retry and manual delivery." checked={!!me.flags.simulateDriveOutage} onChange={(e) => setFlag({ simulateDriveOutage: e.currentTarget.checked })} />
        <Toggle label="Show prototype notes" checked={me.flags.annotations !== false} onChange={(e) => setFlag({ annotations: e.currentTarget.checked })} />
      </div>
    </Card>}
  </div>;
}

// ------------------------------------------------------------------ break-glass
function ActiveSession({ g, now }) {
  const [busy, setBusy] = useState(false);
  const total = Date.parse(g.expiresAt) - Date.parse(g.grantedAt);
  const left = Date.parse(g.expiresAt) - now;
  const expired = left <= 0;
  useEffect(() => { if (expired) invalidate(); }, [expired]);
  const end = async () => { setBusy(true); await act('admin.endBreakGlass', { grantId: g.id }, { success: `Break-glass for ${g.companyName} ended.` }); setBusy(false); };
  return <div class={cx('hr-bg-session', expired && 'is-expired', left < 120000 && !expired && 'is-ending')}>
    <div class="hr-bg-top">
      <div><strong>{g.companyName}</strong><p class="small muted">Opened {formatDateTime(g.grantedAt)} · expires {formatTime(g.expiresAt)}</p></div>
      <div class="hr-bg-timer" role="timer" aria-live="off" aria-label={`Time remaining ${mmss(left)}`}>{expired ? 'Expired' : mmss(left)}</div>
    </div>
    <div class="hr-bg-bar" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, (left / total) * 100))}%` }} /></div>
    <p class="small">Reason: {g.purpose}</p>
    <div class="row-sm">
      <Button size="sm" variant="secondary" to={`/hr/companies/${g.companyId}`} disabled={expired}>Open client</Button>
      <Button size="sm" variant="danger" loading={busy} onClick={end} disabled={expired}>End now</Button>
    </div>
  </div>;
}

function BreakGlassTab({ me, query }) {
  const companies = useApi('hr.companies');
  const grants = useApi('admin.grants', { kind: 'break_glass' });
  const now = useServerNow();
  const [v, setV] = useState({ companyId: query.company || '', reason: '', minutes: '30' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (query.company) setV((x) => ({ ...x, companyId: query.company })); }, [query.company]);
  const nowIso = new Date(now).toISOString();
  const mine = (grants.data || []).filter((g) => g.userId === me.user.id && grantStatus(g, nowIso).label === 'Active');
  const open = async () => {
    setBusy(true);
    const r = await act('admin.breakGlass', { companyId: v.companyId, reason: v.reason.trim(), minutes: Number(v.minutes) },
      { success: (g) => `Break-glass open for ${(companies.data || []).find((c) => c.id === g.companyId)?.name} until ${formatTime(g.expiresAt)}. TALHEX HR has been notified.` });
    setBusy(false);
    if (r) setV({ companyId: '', reason: '', minutes: '30' });
  };
  const ok = v.companyId && v.reason.trim().length >= 15;
  return <div class="stack">
    <Banner tone="warning" title="No standing access to client data" icon={ShieldAlert}>Super admins administer the platform but cannot see client pipelines, candidates or documents. Break-glass gives temporary read access to one client for 5–60 minutes. The reason is recorded in the audit log and the client’s TALHEX HR manager is notified.</Banner>
    <div class="grid cols-2 gap-lg">
      <Card title="Open a break-glass session" icon={KeyRound}>
        <div class="stack">
          <Field label="Client" required><Select value={v.companyId} placeholder="Choose a client" options={(companies.data || []).map((c) => [c.id, c.name])} onChange={(e) => setV({ ...v, companyId: e.currentTarget.value })} /></Field>
          <Field label="Reason" required hint="Be specific (15+ characters) — e.g. the incident or ticket you are investigating.">
            <Textarea rows={3} value={v.reason} onInput={(e) => setV({ ...v, reason: e.currentTarget.value })} />
          </Field>
          <Field label="Duration"><Select value={v.minutes} options={[['5', '5 minutes'], ['15', '15 minutes'], ['30', '30 minutes'], ['60', '60 minutes (maximum)']]} onChange={(e) => setV({ ...v, minutes: e.currentTarget.value })} /></Field>
          <Button icon={KeyRound} variant="danger" loading={busy} disabled={!ok} onClick={open}>Open break-glass</Button>
        </div>
      </Card>
      <Card title="Your active sessions" subtitle="Access ends automatically at expiry. End it as soon as you are done.">
        {mine.length ? <div class="stack-sm">{mine.map((g) => <ActiveSession key={g.id} g={g} now={now} />)}</div> : <p class="small muted">No active break-glass sessions.</p>}
      </Card>
    </div>
    <Card title="Break-glass history" pad={false}>
      <Query q={grants}>{(rows) => <Table dense rowKey="id" rows={rows} empty="No break-glass sessions yet." columns={[
        { key: 'who', label: 'Opened by', render: (g) => g.subject },
        { key: 'co', label: 'Client', render: (g) => g.companyName },
        { key: 'why', label: 'Reason', render: (g) => <span class="small">{g.purpose}</span> },
        { key: 'at', label: 'Opened', render: (g) => <span class="small">{formatDateTime(g.grantedAt)}</span> },
        { key: 'st', label: 'Status', render: (g) => { const s = grantStatus(g, nowIso); return <span class="hr-cell-text"><Pill size="sm" tone={s.label === 'Active' ? 'danger' : s.tone}>{s.label}</Pill>{g.revokedAt && <span class="cell-sub">ended {formatTime(g.revokedAt)}</span>}</span>; } },
      ]} />}</Query>
    </Card>
  </div>;
}

// ------------------------------------------------------------------ grant ledger
function GrantsTab({ query }) {
  const f = useQueryFilters(query, ['tab', 'kind', 'state', 'company']);
  const companies = useApi('hr.companies');
  const q = useApi('admin.grants', { kind: f.values.kind || undefined, companyId: f.values.company || undefined, active: f.values.state === 'active' || undefined });
  const nowIso = useStore((s) => s.me?.flags?.now) || new Date().toISOString();
  return <div class="stack">
    <FilterBar active={!!(f.values.kind || f.values.state || f.values.company)} onReset={() => navigate('/hr/admin?tab=grants', { replace: true, keepScroll: true })}>
      <FilterSelect label="Grant" value={f.values.kind} options={Object.entries(GRANT_KIND)} onChange={(x) => f.set('kind', x)} />
      <FilterSelect label="Status" value={f.values.state} options={[['active', 'Active'], ['ended', 'Revoked or expired']]} onChange={(x) => f.set('state', x)} />
      <FilterSelect label="Client" value={f.values.company} options={(companies.data || []).map((c) => [c.id, c.name])} onChange={(x) => f.set('company', x)} />
    </FilterBar>
    <Query q={q}>{(all) => {
      const rows = f.values.state === 'ended' ? all.filter((g) => !g.active) : all;
      return <><Count n={rows.length} label={rows.length === 1 ? 'grant' : 'grants'} />
        <Card pad={false}><Table rowKey="id" rows={rows} empty="No grants match." columns={[
          { key: 'kind', label: 'Grant', render: (g) => <span class="hr-cell-text"><span class="cell-title">{GRANT_KIND[g.kind] || g.kind}</span><span class="cell-sub">{g.purpose}</span></span> },
          { key: 'subj', label: 'Subject', render: (g) => <span class="hr-cell-text"><span>{g.subject}</span>{g.applicationRef && <span class="cell-sub mono">{g.applicationRef}</span>}</span> },
          { key: 'co', label: 'Client', render: (g) => g.companyName },
          { key: 'by', label: 'Granted', render: (g) => <span class="hr-cell-text"><span class="small">{g.grantedByName}</span><span class="cell-sub">{formatDate(g.grantedAt)}</span></span> },
          { key: 'exp', label: 'Expires', render: (g) => <span class="small">{g.expiresAt ? formatDateTime(g.expiresAt) : 'With application'}</span> },
          { key: 'st', label: 'Status', render: (g) => { const s = grantStatus(g, nowIso); return <span class="hr-cell-text"><Pill size="sm" tone={s.tone}>{s.label}</Pill>{g.revokedAt && <span class="cell-sub">{g.revokeReason}{g.revokedByName ? ` · ${g.revokedByName}` : ''}</span>}</span>; } },
        ]} /></Card></>;
    }}</Query>
    <Note>Shortlist approval creates two grants per application (candidate → company & role; client → consented dossier). Rejection, withdrawal or closing revokes them; the talent account is kept.</Note>
  </div>;
}

// ------------------------------------------------------------------ users
function UsersTab() {
  const q = useApi('admin.users');
  const [term, setTerm] = useState('');
  return <div class="stack">
    <FilterBar active={!!term} onReset={() => setTerm('')}><SearchBox value={term} onInput={setTerm} placeholder="Name, email, role or client" label="Search users" /></FilterBar>
    <Query q={q}>{(all) => {
      const t = term.trim().toLowerCase();
      const rows = t ? all.filter((u) => `${u.name} ${u.email} ${u.memberships.map((m) => `${m.roleLabel} ${m.companyName}`).join(' ')}`.toLowerCase().includes(t)) : all;
      return <Card pad={false}><Table rowKey="id" rows={rows} initialSort={{ key: 'name', dir: 'asc' }} empty={<EmptyState icon={Users} title="No users match" />} columns={[
        { key: 'name', label: 'User', sort: (u) => u.name, render: (u) => <span class="hr-cell-text"><span class="cell-title">{u.name}</span><span class="cell-sub">{u.email}</span></span> },
        { key: 'roles', label: 'Roles & workspaces', render: (u) => <span class="hr-roles">{u.memberships.map((m) => <span key={m.id} class="hr-role"><strong>{m.roleLabel || roleLabel(m.role)}</strong>{m.companyName ? ` · ${m.companyName}` : ''}</span>)}</span> },
        { key: 'status', label: 'Status', sort: (u) => u.status, render: (u) => <Pill size="sm" tone={u.status === 'active' ? 'success' : 'muted'}>{u.status}</Pill> },
      ]} /></Card>;
    }}</Query>
    <Note>One login can hold several roles (for example, a client admin who is also an employee); each session works in one role at a time. Role changes are made by TALHEX HR or the client admin and are audited.</Note>
  </div>;
}

export function AdminPage({ me, query }) {
  const tab = query.tab || 'settings';
  const go = (t) => navigate(`/hr/admin${t === 'settings' ? '' : `?tab=${t}`}`, { replace: true, keepScroll: true });
  return <div class="stack">
    <PageHeader title="Platform administration" subtitle="Workflow rules, emergency access and the access-grant ledger. Changes are audited." meta={<Pill size="sm" tone="danger" icon={ShieldAlert}>Super admin</Pill>} />
    <Tabs value={tab} onChange={go} label="Administration sections" tabs={[
      { id: 'settings', label: 'Workflow settings' }, { id: 'breakglass', label: 'Break-glass' }, { id: 'grants', label: 'Grant ledger' }, { id: 'users', label: 'Users & roles' },
    ]} />
    {tab === 'settings' && <SettingsTab me={me} />}
    {tab === 'breakglass' && <BreakGlassTab me={me} query={query} />}
    {tab === 'grants' && <GrantsTab query={query} />}
    {tab === 'users' && <UsersTab />}
  </div>;
}
