// Clients: list (with break-glass gating for super admins) and client detail (service activation, plan, members, requirements, exports, documents).
import { useState } from 'preact/hooks';
import { Building2, FolderOpen, KeyRound, PackageCheck, Pencil, ShieldAlert, Zap } from 'lucide-preact';
import { formatDate } from '../../../../core/format.js';
import { PLANS } from '../../../../core/features.js';
import { ROLES } from '../../../../core/policy.js';
import { DELIVERY, SERVICE_STATUS } from '../../../../core/workflow.js';
import { Link, navigate } from '../../lib/router.jsx';
import { act, ask, useApi } from '../../lib/store.js';
import {
  Banner, Button, Card, DocActions, EmptyState, KV, Note, PageHeader, Pill, Query, SlaBadge, Table,
} from '../../ui/index.jsx';
import { ExportStatus, RequestExportModal } from './Exports.jsx';
import { ReqStatus, SCAN, When } from './shared.jsx';

const ServicePill = ({ status }) => <Pill size="sm" tone={SERVICE_STATUS[status]?.tone || 'neutral'}>{SERVICE_STATUS[status]?.label || status}</Pill>;

export function CompaniesList({ me }) {
  const q = useApi('hr.companies');
  const isSuper = me.active.role === 'super_admin';
  return <div class="stack">
    <PageHeader title="Clients" subtitle={isSuper ? 'Super admins have no standing access to client data. Open a time-limited, logged break-glass session to view a client.' : 'Every client, its service status, plan and delivery format.'} />
    {isSuper && <Banner tone="info" title="Break-glass required" icon={KeyRound} actions={<Button size="sm" variant="secondary" to="/hr/admin?tab=breakglass">Open break-glass</Button>}>Client names and service status are shown for administration. Pipelines, candidates and documents require an active break-glass grant (5–60 minutes, reason required, audited).</Banner>}
    <Query q={q}>{(rows) => <Card pad={false}>
      <Table rowKey="id" rows={rows} rowHref={(c) => (c.accessible ? `/hr/companies/${c.id}` : null)} initialSort={{ key: 'name', dir: 'asc' }}
        empty={<EmptyState icon={Building2} title="No clients yet" />}
        columns={[
          { key: 'name', label: 'Client', sort: (c) => c.name, render: (c) => <span class="hr-cell-text"><span class="cell-title">{c.name}</span><span class="cell-sub">{c.industry} · {c.city}</span></span> },
          { key: 'service', label: 'Service', sort: (c) => c.serviceStatus, render: (c) => <ServicePill status={c.serviceStatus} /> },
          { key: 'plan', label: 'Plan', sort: (c) => c.plan, render: (c) => PLANS[c.plan]?.name || c.plan },
          { key: 'delivery', label: 'Delivery', render: (c) => DELIVERY[c.deliveryPreference]?.label || '—' },
          { key: 'reqs', label: 'Active briefs', align: 'right', sort: (c) => c.activeRequirements ?? -1, render: (c) => (c.accessible ? c.activeRequirements : <span class="redacted">—</span>) },
          { key: 'apps', label: 'Open applications', align: 'right', sort: (c) => c.openApplications ?? -1, render: (c) => (c.accessible ? c.openApplications : <span class="redacted">—</span>) },
          { key: 'emp', label: 'Employees', align: 'right', sort: (c) => c.employees ?? -1, render: (c) => (c.accessible ? c.employees : <span class="redacted">—</span>) },
          { key: 'sla', label: 'SLA at risk', align: 'right', sort: (c) => c.slaAtRisk ?? -1, render: (c) => (!c.accessible ? <Link to={`/hr/admin?tab=breakglass&company=${c.id}`} class="small hr-nowrap" onClick={(e) => e.stopPropagation()}>Break-glass…</Link>
            : c.slaAtRisk ? <Pill size="sm" tone="danger">{c.slaAtRisk}</Pill> : <span class="muted">0</span>) },
        ]} />
    </Card>}</Query>
    <Note>Client accounts are created by the client's own sign-up (4-step onboarding). TALHEX HR activates the service once the quote is accepted — until then the client sees “quote pending” and briefs cannot be confirmed.</Note>
  </div>;
}

export function CompanyDetail({ params, me }) {
  const isHr = me.active.role === 'talhex_hr';
  const q = useApi('hr.company', { id: params.id });
  const exportsQ = useApi(isHr ? 'exports.list' : null, { companyId: params.id });
  const docsQ = useApi(isHr ? 'documents.list' : null, { scope: 'company', id: params.id });
  const [exp, setExp] = useState(false);
  return <Query q={q}>{(c) => {
    const reqs = c.requirements.filter((r) => r.status !== 'draft');
    const drafts = c.requirements.length - reqs.length;
    const activate = async () => {
      const v = await ask({ title: `Activate service — ${c.displayName}`, confirmLabel: 'Activate service',
        message: 'Confirm the client has accepted the quote. Their submitted briefs can then be confirmed, which starts the 3–5 business-day shortlist SLA. The client is notified.',
        fields: [{ name: 'note', label: 'Quote reference / note', type: 'text', required: true, minLength: 3, value: c.billing?.quoteRef ? `Quote ${c.billing.quoteRef} accepted` : '' }] });
      if (v) act('hr.activateCompany', { id: c.id, note: v.note.trim() }, { success: `${c.displayName} is now active.` });
    };
    const edit = async () => {
      const v = await ask({ title: `Plan & delivery — ${c.displayName}`, confirmLabel: 'Save changes', message: 'Changes the client’s modules and delivery format. Recorded in the audit log.',
        fields: [
          { name: 'plan', label: 'Plan', type: 'select', value: c.plan, options: Object.entries(PLANS).map(([k, p]) => [k, `${p.name} — ${p.tagline}`]) },
          { name: 'deliveryPreference', label: 'Delivery format', type: 'select', value: c.deliveryPreference, options: Object.entries(DELIVERY).map(([k, d]) => [k, `${d.label} — ${d.text}`]) },
        ] });
      if (v) act('hr.updateCompany', { id: c.id, plan: v.plan, deliveryPreference: v.deliveryPreference }, { success: 'Plan and delivery updated.' });
    };
    return <div class="stack">
      <PageHeader back={{ to: '/hr/companies', label: 'Clients' }} title={c.displayName} subtitle={c.legalName}
        meta={<><ServicePill status={c.serviceStatus} /><Pill size="sm" tone="plum" icon={false}>{PLANS[c.plan]?.name}</Pill><Pill size="sm" tone="slate" icon={false}>{DELIVERY[c.deliveryPreference]?.label}</Pill></>}
        actions={isHr && <>
          {c.serviceStatus !== 'active' && <Button icon={Zap} onClick={activate}>Activate service</Button>}
          <Button variant="secondary" icon={Pencil} onClick={edit}>Plan & delivery</Button>
          {c.deliveryPreference !== 'digital' && <Button variant="secondary" icon={PackageCheck} onClick={() => setExp(true)}>Request export</Button>}
        </>} />
      {!isHr && <Banner tone="warning" title="Break-glass session" icon={ShieldAlert}>You are viewing this client under a time-limited break-glass grant. Every view is written to the audit log. <Link to="/hr/admin?tab=breakglass">Manage or end the session</Link>.</Banner>}
      {c.serviceStatus === 'quote_pending' && <Banner tone="warning" title="Quote pending — service not yet active">Submitted briefs cannot be confirmed and the shortlist SLA has not started. Activate once the client accepts the quote.</Banner>}

      <div class="split wide-side hr-split">
        <div class="stack">
          <Card title="Requirements" subtitle={drafts ? `${drafts} draft${drafts > 1 ? 's are' : ' is'} private to the client until submitted.` : undefined}>
            {reqs.length ? <Table dense rowKey="id" rows={reqs} rowHref={isHr ? (r) => `/hr/requirements/${r.id}` : undefined} columns={[
              { key: 'title', label: 'Requirement', render: (r) => <span class="hr-cell-text"><span class="cell-title">{r.title}</span><span class="cell-sub">{r.ref} · {r.recruiter?.name || 'Unassigned'}</span></span> },
              { key: 'status', label: 'Status', render: (r) => <ReqStatus r={r} /> },
              { key: 'sla', label: 'Shortlist SLA', render: (r) => <SlaBadge sla={r.sla} /> },
              { key: 'pipe', label: 'Pipeline', render: (r) => <span class="small">{r.counts.total} total · {r.counts.shortlisted + r.counts.interview + r.counts.offer} with client · {r.counts.hired} hired</span> },
            ]} /> : <p class="small muted">No submitted requirements.</p>}
          </Card>
          {isHr && <Card title="Exports" icon={PackageCheck} subtitle="Classic / Hybrid deliveries for this client."
            actions={<Button size="sm" variant="ghost" to={`/hr/exports?company=${c.id}`}>All exports</Button>}>
            <Query q={exportsQ}>{(rows) => (rows.length ? <Table dense rowKey="id" rows={rows.slice(0, 5)} rowHref={(j) => `/hr/exports?company=${c.id}&job=${j.id}`} columns={[
              { key: 'ref', label: 'Export', render: (j) => <span class="hr-cell-text"><span class="cell-title">{j.ref}</span><span class="cell-sub">{j.scopeLabel}</span></span> },
              { key: 'dest', label: 'Destination', render: (j) => (j.destination === 'drive' ? 'Google Drive' : 'ZIP') },
              { key: 'status', label: 'Status', render: (j) => <ExportStatus j={j} /> },
              { key: 'at', label: 'Requested', render: (j) => <When at={j.requestedAt} /> },
            ]} /> : <p class="small muted">No exports yet.</p>)}</Query>
          </Card>}
          {isHr && <Card title="Company documents" icon={FolderOpen} actions={<Button size="sm" variant="ghost" to={`/hr/documents?company=${c.id}`}>Manage</Button>}>
            <Query q={docsQ}>{(docs) => (docs.length ? <ul class="hr-doclist">{docs.slice(0, 8).map((d) => <li key={d.id}>
              <span class="hr-cell-text"><span class="cell-title">{d.title}</span><span class="cell-sub">{d.category} · v{d.version} · visible to {d.visibility} · <When at={d.updatedAt} /></span></span>
              {d.scanStatus === 'clean' ? <DocActions doc={d} /> : <Pill size="sm" tone={SCAN[d.scanStatus]?.tone}>{SCAN[d.scanStatus]?.label}</Pill>}
            </li>)}</ul> : <p class="small muted">No documents.</p>)}</Query>
          </Card>}
        </div>
        <div class="stack">
          <Card title="Profile">
            <KV cols={1} items={[['Legal name', c.legalName], ['Industry', c.industry], ['Size', c.size], ['City', c.city], ['Website', c.website], ['Client since', formatDate(c.createdAt)]]} />
            {c.about && <p class="small mt-8">{c.about}</p>}
            {c.hrNeeds?.length > 0 && <div class="hr-tags mt-8">{c.hrNeeds.map((n) => <span key={n} class="tag">{n}</span>)}</div>}
          </Card>
          <Card title="Service & billing">
            <KV cols={1} items={[
              ['Service', <ServicePill status={c.serviceStatus} />], ['Plan', `${PLANS[c.plan]?.name} — ${PLANS[c.plan]?.tagline}`], ['Delivery', DELIVERY[c.deliveryPreference]?.label],
              ['Billing', c.billing?.mode === 'quote' || !c.billing?.mode ? 'By quote (no published prices)' : c.billing.mode], ['Quote', c.billing?.quoteRef || '—'], ['Quote accepted', c.billing?.quoteAcceptedAt ? formatDate(c.billing.quoteAcceptedAt) : 'Not yet'],
            ]} />
          </Card>
          <Card title="Client users">
            {c.members.length ? <ul class="hr-doclist">{c.members.map((m) => <li key={m.email}><span class="hr-cell-text"><span class="cell-title">{m.name}</span><span class="cell-sub">{m.email}</span></span><Pill size="sm" tone="neutral" icon={false}>{ROLES[m.role]?.label || m.role}</Pill></li>)}</ul> : <p class="small muted">No users.</p>}
          </Card>
        </div>
      </div>
      {isHr && <RequestExportModal open={exp} onClose={() => setExp(false)} me={me} companyId={c.id} onDone={(job) => navigate(`/hr/exports?company=${c.id}&job=${job.id}`)} />}
    </div>;
  }}</Query>;
}
