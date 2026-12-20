// Classic / Hybrid delivery: organised client folders (ZIP or restricted Google Drive), retries and manual delivery.
import { useState } from 'preact/hooks';
import { CloudOff, Download, FolderArchive, HardDrive, PackageCheck, RefreshCw, Send } from 'lucide-preact';
import { formatDateTime } from '../../../../core/format.js';
import { DELIVERY } from '../../../../core/workflow.js';
import { navigate } from '../../lib/router.jsx';
import { act, ask, downloadExport, toast, useApi } from '../../lib/store.js';
import {
  Banner, Button, Card, EmptyState, Field, KV, Modal, Note, PageHeader, Pill, Query, RadioCards, Select, Table, Timeline,
} from '../../ui/index.jsx';
import { Count, DESTINATIONS, EXPORT_STATUS, FilterBar, FilterSelect, fmtBytes, shortHash, useCompanyOptions, useQueryFilters, When } from './shared.jsx';

const LOG_EVENT = {
  package_ready: { title: 'ZIP package ready', tone: 'success' },
  delivered_to_drive: { title: 'Delivered to Google Drive', tone: 'success' },
  drive_upload_failed: { title: 'Drive upload failed', tone: 'danger' },
  retry_requested: { title: 'Retry requested', tone: undefined },
  manual_delivery: { title: 'Marked as delivered manually', tone: 'success' },
};

export function ExportStatus({ j }) {
  const s = EXPORT_STATUS[j.status] || { label: j.status, tone: 'neutral' };
  return <Pill size="sm" tone={s.tone}>{s.label}{j.attempts > 1 ? ` · ${j.attempts} attempts` : ''}</Pill>;
}

/** Request a Classic/Hybrid export. Pass `companyId` to fix the client. Calls onDone(job) after a successful request. */
export function RequestExportModal({ open, onClose, me, companyId: fixedCompany, onDone }) {
  const companies = useCompanyOptions(me);
  const [companyId, setCompanyId] = useState(fixedCompany || '');
  const [kind, setKind] = useState('company');
  const [requirementId, setRequirementId] = useState('');
  const [destination, setDestination] = useState('drive');
  const [busy, setBusy] = useState(false);
  const cid = fixedCompany || companyId;
  const reqs = useApi(open && cid && kind === 'requirement' ? 'requirements.list' : null, { companyId: cid });
  const company = useApi(open && cid ? 'hr.company' : null, { id: cid });
  const outage = me.flags?.simulateDriveOutage;
  const submit = async () => {
    setBusy(true);
    const r = await act('exports.request', { companyId: cid, destination, scope: kind === 'requirement' ? { kind, requirementId } : { kind: 'company' } }, {
      success: (res) => (res.deduplicated ? res.message : res.job.status === 'failed' ? null : `${res.job.ref} delivered — ${res.job.fileCount} files.`),
    });
    setBusy(false);
    if (!r) return;
    if (!r.deduplicated && r.job.status === 'failed') toast(`${r.job.ref}: ${r.job.error} Retry or deliver manually.`, 'warning');
    onClose();
    onDone?.(r.job, r);
  };
  const ok = cid && (kind === 'company' || requirementId);
  return <Modal open={open} onClose={onClose} title="Request a client export" description="Builds an organised folder from approved master records (consented dossiers only)." size="md"
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button icon={Send} onClick={submit} loading={busy} disabled={!ok}>Request export</Button></>}>
    <div class="stack">
      {!fixedCompany && <Field label="Client"><Select value={companyId} placeholder="Choose a client" options={companies} onChange={(e) => { setCompanyId(e.currentTarget.value); setRequirementId(''); }} /></Field>}
      {company.data && <p class="small muted">Delivery preference: <strong>{DELIVERY[company.data.deliveryPreference]?.label}</strong> — {DELIVERY[company.data.deliveryPreference]?.text}</p>}
      <Field label="Scope">
        <RadioCards name="hr-exp-scope" columns={2} value={kind} onChange={setKind} options={[
          { value: 'company', label: 'Full client folder', description: 'Recruitment dossiers, policies, reports (and employee files on Managed/Complete from R2).' },
          { value: 'requirement', label: 'One requirement', description: 'Only the shortlisted, consented dossiers for one role.' },
        ]} />
      </Field>
      {kind === 'requirement' && <Field label="Requirement">
        <Select value={requirementId} placeholder={cid ? 'Choose a requirement' : 'Choose a client first'} disabled={!cid}
          options={(reqs.data || []).filter((r) => r.status !== 'draft').map((r) => [r.id, `${r.title} (${r.ref})`])} onChange={(e) => setRequirementId(e.currentTarget.value)} />
      </Field>}
      <Field label="Destination">
        <RadioCards name="hr-exp-dest" columns={2} value={destination} onChange={setDestination} options={[
          { value: 'drive', label: 'Google Drive', icon: HardDrive, description: 'Restricted shared drive; company admins only, public links disabled.' },
          { value: 'zip', label: 'ZIP download', icon: FolderArchive, description: 'Signed, permission-checked download from the workspace.' },
        ]} />
      </Field>
      {outage && destination === 'drive' && <Banner tone="warning" title="Drive outage simulation is on">This delivery will fail. You can then retry or record a manual delivery.</Banner>}
      <p class="hint small">If nothing has changed since the last delivery, the existing export is reused instead of creating a duplicate.</p>
    </div>
  </Modal>;
}

function ExportDetail({ j, me, onClose }) {
  const [busy, setBusy] = useState(null);
  const isHr = me.active.role === 'talhex_hr';
  const retry = async () => {
    setBusy('retry');
    const r = await act('exports.retry', { jobId: j.id }, { success: (x) => (x.status === 'failed' ? null : `${x.ref} delivered on retry.`) });
    setBusy(null);
    if (r?.status === 'failed') toast(`Retry failed (attempt ${r.attempts}): ${r.error}`, 'warning');
  };
  const manual = async () => {
    const v = await ask({ title: `Record manual delivery — ${j.ref}`, confirmLabel: 'Mark as delivered',
      message: 'Use this only when the files reached the client another way (for example, a ZIP shared over a restricted channel). The note is written to the delivery log and the audit log.',
      fields: [{ name: 'note', label: 'How were the files delivered?', type: 'textarea', required: true, minLength: 10, placeholder: 'e.g. ZIP downloaded and shared via the client’s secure SFTP; confirmed by their HR manager.' }] });
    if (v) act('exports.markDelivered', { jobId: j.id, note: v.note.trim() }, { success: `${j.ref} marked as delivered manually.` });
  };
  const canDownload = ['completed', 'delivered_manually', 'failed'].includes(j.status);
  return <Modal open onClose={onClose} title={`${j.ref} · ${j.scopeLabel}`} description={j.companyName} size="xl"
    footer={<>
      {canDownload && <Button variant="secondary" icon={Download} onClick={() => downloadExport(j.id)}>Download ZIP</Button>}
      {isHr && j.status === 'failed' && <><Button variant="secondary" onClick={manual}>Mark delivered manually</Button><Button icon={RefreshCw} loading={busy === 'retry'} onClick={retry}>Retry delivery</Button></>}
      <Button variant="ghost" onClick={onClose}>Close</Button>
    </>}>
    <div class="stack">
      {j.status === 'failed' && <Banner tone="danger" title="Delivery failed" icon={CloudOff}>{j.error} Attempts so far: {j.attempts}. Retry, or deliver manually and record how.</Banner>}
      {j.warnings?.length > 0 && <Banner tone="warning" title="Generated with warnings"><ul class="bullets">{j.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></Banner>}
      <KV cols={3} items={[
        ['Status', <ExportStatus j={j} />], ['Destination', DESTINATIONS[j.destination] || j.destination], ['Location', j.location || '—'],
        ['Files', j.fileCount ?? '—'], ['Size', fmtBytes(j.size)], ['Requested', `${j.requestedByName} · ${formatDateTime(j.requestedAt)}`],
        ['Delivered', j.deliveredAt ? formatDateTime(j.deliveredAt) : '—'], ['Fingerprint', <span class="mono xsmall" title={j.fingerprint}>{shortHash(j.fingerprint)}</span>], ['Manifest generated', j.manifest ? formatDateTime(j.manifest.generatedAt) : '—'],
      ]} />
      <div class="hr-exp-grid">
        <div>
          <h3 class="hr-h3">Delivery log</h3>
          <Timeline items={j.deliveryLog.slice().reverse().map((l) => ({ at: l.at, title: `${LOG_EVENT[l.event]?.title || l.event}${l.attempt ? ` (attempt ${l.attempt})` : ''}`, body: l.detail, tone: LOG_EVENT[l.event]?.tone }))} />
        </div>
        <div>
          <h3 class="hr-h3">Manifest <span class="muted small">— every file traces back to a master record</span></h3>
          {j.manifest?.files?.length ? <div class="hr-manifest"><Table dense rowKey="path" rows={j.manifest.files} columns={[
            { key: 'path', label: 'Path', render: (f) => <span class="mono xsmall hr-path">{f.path}</span> },
            { key: 'size', label: 'Size', align: 'right', render: (f) => <span class="xsmall">{fmtBytes(f.size)}</span> },
            { key: 'sha', label: 'SHA-256', render: (f) => <span class="mono xsmall" title={f.sha256}>{shortHash(f.sha256)}</span> },
            { key: 'src', label: 'Source', render: (f) => (f.source ? <span class="xsmall">{f.source.type}{f.source.version ? ` v${f.source.version}` : ''}</span> : '—') },
          ]} /></div> : <p class="small muted">No files.</p>}
        </div>
      </div>
    </div>
  </Modal>;
}

export function ExportsPage({ me, query }) {
  const f = useQueryFilters(query, ['company', 'status', 'job']);
  const q = useApi('exports.list', {});
  const companies = useCompanyOptions(me, q.data);
  const [req, setReq] = useState(false);
  const outage = me.flags?.simulateDriveOutage;
  const open = (id) => navigate(`/hr/exports?${new URLSearchParams({ ...(f.values.company && { company: f.values.company }), ...(f.values.status && { status: f.values.status }), job: id })}`, { replace: true, keepScroll: true });
  return <div class="stack">
    <PageHeader title="Exports & delivery" subtitle="Classic and Hybrid clients receive organised folders generated from master records. Every export has a manifest, a fingerprint and a delivery log."
      actions={<Button icon={PackageCheck} onClick={() => setReq(true)}>Request export</Button>} />
    {outage && <Banner tone="warning" title="Google Drive outage simulation is on" icon={CloudOff}>Drive deliveries will fail with a simulated HTTP 503 until it is switched off (Admin → Settings, or the Prototype panel). ZIP downloads are unaffected.</Banner>}
    <Query q={q}>{(rows) => {
      const shown = rows.filter((j) => (!f.values.company || j.companyId === f.values.company) && (!f.values.status || j.status === f.values.status));
      const sel = f.values.job && rows.find((j) => j.id === f.values.job);
      const failed = rows.filter((j) => j.status === 'failed').length;
      return <>
        {failed > 0 && <Banner tone="danger" title={`${failed} delivery failure${failed > 1 ? 's' : ''} need attention`} actions={<Button size="sm" variant="secondary" onClick={() => f.set('status', 'failed')}>Show failed</Button>}>Retry once the destination is available, or deliver manually and record how.</Banner>}
        <FilterBar active={!!(f.values.company || f.values.status)} onReset={f.reset}>
          <FilterSelect label="Client" value={f.values.company} options={companies} onChange={(v) => f.set('company', v)} />
          <FilterSelect label="Status" value={f.values.status} options={Object.entries(EXPORT_STATUS).map(([k, v]) => [k, v.label])} onChange={(v) => f.set('status', v)} />
          <Count n={shown.length} label={shown.length === 1 ? 'export' : 'exports'} />
        </FilterBar>
        <Card pad={false}>
          <Table rowKey="id" rows={shown} onRowClick={(j) => open(j.id)} initialSort={{ key: 'requested', dir: 'desc' }} rowClass={(j) => (j.status === 'failed' ? 'hr-row-danger' : undefined)}
            empty={<EmptyState icon={FolderArchive} title="No exports">Request one for a Classic or Hybrid client.</EmptyState>}
            columns={[
              { key: 'ref', label: 'Export', sort: (j) => j.ref, render: (j) => <span class="hr-cell-text"><span class="cell-title">{j.ref}</span><span class="cell-sub">{j.scopeLabel}</span></span> },
              { key: 'client', label: 'Client', sort: (j) => j.companyName, render: (j) => j.companyName },
              { key: 'dest', label: 'Destination', render: (j) => <span class="row-sm small">{j.destination === 'drive' ? <HardDrive size={15} aria-hidden="true" /> : <FolderArchive size={15} aria-hidden="true" />}{j.destination === 'drive' ? 'Google Drive' : 'ZIP'}</span> },
              { key: 'status', label: 'Status', sort: (j) => j.status, render: (j) => <ExportStatus j={j} /> },
              { key: 'files', label: 'Files', align: 'right', render: (j) => <span class="small">{j.fileCount ?? '—'} · {fmtBytes(j.size)}</span> },
              { key: 'requested', label: 'Requested', sort: (j) => j.requestedAt, render: (j) => <span class="hr-cell-text"><When at={j.requestedAt} /><span class="cell-sub">{j.requestedByName}</span></span> },
              { key: 'open', label: '', render: (j) => <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); open(j.id); }}>View</Button> },
            ]} />
        </Card>
        {sel && <ExportDetail j={sel} me={me} onClose={() => f.set('job', '')} />}
        {f.values.job && !sel && <Banner tone="info" title="Export not found">It may belong to a client you cannot access.</Banner>}
      </>;
    }}</Query>
    <Note>Exports include only consented dossier fields of shortlisted candidates (with active client grants), approved policies and generated reports — never pre-shortlist data. Drive deliveries go to a restricted shared drive with public links disabled.</Note>
    <RequestExportModal open={req} onClose={() => setReq(false)} me={me} onDone={(job) => open(job.id)} />
  </div>;
}
