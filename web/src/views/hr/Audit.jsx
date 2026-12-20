// Append-only, hash-chained audit log with filters, expandable details and chain verification.
import { useMemo, useState } from 'preact/hooks';
import { ChevronRight, ScrollText, ShieldCheck, ShieldX } from 'lucide-preact';
import { formatDateTime } from '../../../../core/format.js';
import { act, useApi } from '../../lib/store.js';
import { Banner, Button, Card, EmptyState, Note, PageHeader, Query } from '../../ui/index.jsx';
import { Count, FilterBar, FilterSelect, roleLabel, SearchBox, shortHash, useCompanyOptions, useQueryFilters } from './shared.jsx';

const AREAS = [
  ['application.', 'Applications & shortlist'], ['grant.', 'Access grants'], ['dossier.', 'Dossier views'], ['requirement.', 'Requirements'], ['document.', 'Documents'], ['export.', 'Exports'],
  ['break_glass.', 'Break-glass'], ['company.', 'Clients'], ['member.', 'Client users'], ['employment.', 'Employment'], ['ticket.', 'Support'], ['talent.', 'Talent'], ['settings.', 'Settings'], ['auth.', 'Sign-in'],
];
const TONE = (a) => (a.startsWith('break_glass') || a.endsWith('.blocked') || a.endsWith('.failed') || a === 'auth.login_failed' ? 'danger'
  : a === 'grant.created' || a === 'application.shortlisted' ? 'gold' : a.endsWith('.revoked') || a === 'application.closed' ? 'muted' : 'neutral');

function Details({ e }) {
  const entries = Object.entries(e.details || {});
  return <div class="hr-audit-details">
    {entries.length ? <dl class="hr-audit-kv">{entries.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{typeof v === 'object' && v !== null ? <code>{JSON.stringify(v)}</code> : String(v)}</dd></div>)}</dl> : <p class="small muted">No additional details.</p>}
    <dl class="hr-audit-kv hr-audit-hash">
      <div><dt>Resource</dt><dd class="mono">{e.resourceType}:{e.resourceId}</dd></div>
      <div><dt>Previous hash</dt><dd class="mono">{e.prevHash}</dd></div>
      <div><dt>Entry hash</dt><dd class="mono">{e.hash}</dd></div>
    </dl>
  </div>;
}

export function AuditPage({ me, query }) {
  const f = useQueryFilters(query, ['action', 'company', 'type', 'q', 'limit']);
  const limit = Number(f.values.limit) || 200;
  const res = useApi('audit.list', { action: f.values.action || undefined, companyId: f.values.company || undefined, resourceType: f.values.type || undefined, limit });
  const companies = useCompanyOptions(me, res.data);
  const [verify, setVerify] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); const r = await act('audit.verify', {}, { invalidate: false }); setBusy(false); if (r) setVerify({ ...r, at: new Date().toISOString() }); };
  const types = useMemo(() => [...new Set((res.data || []).map((e) => e.resourceType))].sort().map((t) => [t, t]), [res.data]);
  return <div class="stack">
    <PageHeader title="Audit log" subtitle="Append-only and hash-chained: each entry includes the hash of the previous one, so any edit or deletion breaks the chain."
      actions={<Button icon={ShieldCheck} loading={busy} onClick={run}>Verify chain</Button>} />
    {verify && (verify.ok
      ? <Banner tone="success" title={`Chain intact — ${verify.checked} entries verified`} icon={ShieldCheck}>Head hash <span class="mono">{shortHash(verify.head)}</span> · checked {formatDateTime(verify.at)}.</Banner>
      : <Banner tone="danger" title={`Chain broken at entry #${verify.brokenAt}`} icon={ShieldX}>{verify.checked} of {verify.total} entries verified before the mismatch. Treat entries from #{verify.brokenAt} onwards as untrusted and investigate.</Banner>)}
    <FilterBar active={f.active} onReset={f.reset}>
      <SearchBox value={f.values.q} onInput={(v) => f.set('q', v)} placeholder="Actor, action, resource or detail" label="Search audit log" />
      <FilterSelect label="Area" value={f.values.action} options={AREAS} onChange={(v) => f.set('action', v)} />
      <FilterSelect label="Client" value={f.values.company} options={companies} onChange={(v) => f.set('company', v)} />
      <FilterSelect label="Resource" value={f.values.type} options={types.length ? types : f.values.type ? [[f.values.type, f.values.type]] : []} onChange={(v) => f.set('type', v)} />
      <FilterSelect label="Show" value={f.values.limit} all="Latest 200" options={[['50', 'Latest 50'], ['500', 'Latest 500'], ['2000', 'Latest 2,000']]} onChange={(v) => f.set('limit', v)} />
    </FilterBar>
    <Query q={res}>{(rows) => {
      const term = f.values.q.trim().toLowerCase();
      const shown = term ? rows.filter((e) => `${e.actorName} ${e.action} ${e.label} ${e.resourceType} ${e.resourceId} ${e.companyName || ''} ${JSON.stringify(e.details || {})}`.toLowerCase().includes(term)) : rows;
      return <>
        <Count n={shown.length} label={shown.length === 1 ? 'entry' : 'entries'} />
        <Card pad={false}>
          {shown.length ? <ol class="hr-audit" aria-label="Audit entries">{shown.map((e) => <li key={e.seq}>
            <details class="hr-audit-item">
              <summary>
                <ChevronRight size={16} aria-hidden="true" class="hr-audit-chev" />
                <span class="hr-audit-seq mono">#{e.seq}</span>
                <span class="hr-audit-time">{formatDateTime(e.at)}</span>
                <span class="hr-audit-main"><span class={`hr-audit-action tone-${TONE(e.action)}`}>{e.label}</span><span class="mono xsmall muted">{e.action}</span></span>
                <span class="hr-audit-actor"><strong>{e.actorName || 'System'}</strong><span class="xsmall muted">{roleLabel(e.actorRole)}</span></span>
                <span class="hr-audit-co small">{e.companyName || <span class="muted">—</span>}</span>
              </summary>
              <Details e={e} />
            </details>
          </li>)}</ol> : <EmptyState icon={ScrollText} title="No entries match" />}
        </Card>
      </>;
    }}</Query>
    <Note>The log records grants, approvals, downloads, exports, break-glass sessions and settings changes. HR managers see entries for their clients; super admins see all entries (metadata only) — opening client data still needs break-glass.</Note>
  </div>;
}
