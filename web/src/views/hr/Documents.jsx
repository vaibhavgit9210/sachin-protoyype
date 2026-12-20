// Document library across clients and talent: versions, malware-scan state, permission-checked downloads, uploads.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { FileText, History, Upload } from 'lucide-preact';
import { formatDateTime } from '../../../../core/format.js';
import { act, toast, useApi } from '../../lib/store.js';
import {
  Banner, Button, Card, DocActions, EmptyState, Field, FileDrop, Input, Modal, Note, PageHeader, Pill, Query, Select, Table,
} from '../../ui/index.jsx';
import { Count, FilterBar, FilterSelect, fmtBytes, SCAN, SearchBox, shortHash, useCompanyOptions, useDebounced, useQueryFilters, When } from './shared.jsx';

const OWNER = { company: 'Client', employment: 'Employee', person: 'Talent' };
const VISIBILITY = { company: 'Client admins & managers', employees: 'All client employees', finance: 'Client finance', talhex_only: 'TALHEX only', employee: 'The employee' };
const UPLOAD_CATEGORIES = [['policy', 'Policy'], ['guideline', 'Guideline'], ['contract', 'Contract / agreement'], ['report', 'Report'], ['general', 'General']];
const catLabel = (c) => (UPLOAD_CATEGORIES.find(([k]) => k === c)?.[1] || String(c || '—').replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase()));

function ScanPill({ status }) {
  const s = SCAN[status] || { label: status, tone: 'neutral' };
  return <Pill size="sm" tone={s.tone}>{s.label}</Pill>;
}

function UploadModal({ me, replace, defaultCompany, onClose }) {
  const companies = useCompanyOptions(me);
  const [v, setV] = useState({ companyId: replace?.companyId || defaultCompany || '', title: replace?.title || '', category: replace?.category || 'policy', visibility: replace?.visibility || 'company' });
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const r = await act('documents.upload', { scope: 'company', id: v.companyId, title: v.title.trim(), category: v.category, visibility: v.visibility, ...file, replaceId: replace?.id });
    setBusy(false);
    if (!r) return;
    if (r.scanStatus === 'infected') toast(`Blocked: “${r.filename}” failed the malware scan. It is quarantined and cannot be downloaded (logged).`, 'error');
    else toast(replace ? `Version ${r.version} of “${r.title}” uploaded.` : `“${r.title}” uploaded and scanned clean.`, 'success');
    onClose();
  };
  const ok = v.companyId && v.title.trim().length >= 3 && file;
  return <Modal open onClose={onClose} title={replace ? `Upload a new version — ${replace.title}` : 'Upload a client document'} size="md"
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button icon={Upload} onClick={submit} loading={busy} disabled={!ok}>{replace ? 'Upload version' : 'Upload'}</Button></>}>
    <div class="stack">
      {!replace && <Field label="Client" required><Select value={v.companyId} placeholder="Choose a client" options={companies} onChange={(e) => setV({ ...v, companyId: e.currentTarget.value })} /></Field>}
      {!replace && <Field label="Title" required><Input value={v.title} onInput={(e) => setV({ ...v, title: e.currentTarget.value })} placeholder="e.g. Leave Policy 2027" /></Field>}
      {!replace && <div class="form-grid">
        <Field label="Category"><Select value={v.category} options={UPLOAD_CATEGORIES} onChange={(e) => setV({ ...v, category: e.currentTarget.value })} /></Field>
        <Field label="Visible to"><Select value={v.visibility} options={['company', 'employees', 'finance', 'talhex_only'].map((k) => [k, VISIBILITY[k]])} onChange={(e) => setV({ ...v, visibility: e.currentTarget.value })} /></Field>
      </div>}
      {replace && <p class="small">Current version v{replace.version} stays in the history. The client sees the new version once it scans clean.</p>}
      <FileDrop onFile={setFile} />
      {file && <p class="small"><FileText size={14} aria-hidden="true" class="hr-inline-icon" /> {file.filename} · {fmtBytes(file.size)}</p>}
      <p class="hint small">Every upload is hashed (SHA-256) and malware-scanned. Prototype: a file containing the EICAR test string is treated as infected and blocked.</p>
    </div>
  </Modal>;
}

function VersionsModal({ doc, onClose }) {
  return <Modal open onClose={onClose} title={`Version history — ${doc.title}`} description={`${doc.filename} · ${doc.companyName || doc.personName || ''}`} size="lg"
    footer={<Button variant="ghost" onClick={onClose}>Close</Button>}>
    <Table dense rowKey="v" rows={doc.versions} columns={[
      { key: 'v', label: 'Version', render: (x) => <strong>v{x.v}{x.v === doc.version && <span class="muted small"> (current)</span>}</strong> },
      { key: 'at', label: 'Uploaded', render: (x) => <span class="small">{formatDateTime(x.uploadedAt)}<br /><span class="muted">{x.uploadedByName}</span></span> },
      { key: 'size', label: 'Size', render: (x) => <span class="small">{fmtBytes(x.size)}</span> },
      { key: 'sha', label: 'SHA-256', render: (x) => <span class="mono xsmall" title={x.sha256}>{shortHash(x.sha256)}</span> },
      { key: 'scan', label: 'Scan', render: (x) => <ScanPill status={x.scanStatus} /> },
      { key: 'dl', label: '', render: (x) => (x.scanStatus === 'clean' ? <DocActions doc={{ id: doc.id, version: x.v, mime: doc.mime, filename: doc.filename }} /> : null) },
    ]} />
  </Modal>;
}

export function DocumentsPage({ me, query }) {
  const f = useQueryFilters(query, ['q', 'company', 'category', 'owner', 'scan']);
  const [q, setQ] = useState(f.values.q);
  const dq = useDebounced(q);
  useEffect(() => { if (dq !== f.values.q) f.set('q', dq); }, [dq]);
  const res = useApi('documents.list', { scope: 'talhex', q: dq || undefined, category: f.values.category || undefined });
  const companies = useCompanyOptions(me, res.data);
  const isHr = me.active.role === 'talhex_hr';
  const [upload, setUpload] = useState(null);
  const [versions, setVersions] = useState(null);
  const categories = useMemo(() => [...new Set((res.data || []).map((d) => d.category))].sort().map((c) => [c, catLabel(c)]), [res.data]);
  return <div class="stack">
    <PageHeader title="Documents" subtitle="Client, employee and talent files you have access to. Downloads use short-lived signed links and are re-authorised and audited."
      actions={isHr && <Button icon={Upload} onClick={() => setUpload({ defaultCompany: f.values.company })}>Upload document</Button>} />
    <FilterBar active={f.active} onReset={() => { setQ(''); f.reset(); }}>
      <SearchBox value={q} onInput={setQ} placeholder="Title or filename" label="Search documents" />
      <FilterSelect label="Client" value={f.values.company} options={companies} onChange={(x) => f.set('company', x)} />
      <FilterSelect label="Category" value={f.values.category} options={categories.length ? categories : f.values.category ? [[f.values.category, catLabel(f.values.category)]] : []} onChange={(x) => f.set('category', x)} />
      <FilterSelect label="Owner" value={f.values.owner} options={Object.entries(OWNER).filter(([k]) => isHr || k !== 'employment')} onChange={(x) => f.set('owner', x)} />
      <FilterSelect label="Scan" value={f.values.scan} options={Object.entries(SCAN).map(([k, s]) => [k, s.label])} onChange={(x) => f.set('scan', x)} />
    </FilterBar>
    <Query q={res}>{(rows) => {
      // Recruiters work on recruitment: employee records (incl. restricted identity/bank files) are left to TALHEX HR.
      const scoped = isHr ? rows : rows.filter((d) => d.ownerType !== 'employment');
      const shown = scoped.filter((d) => (!f.values.company || d.companyId === f.values.company) && (!f.values.owner || d.ownerType === f.values.owner) && (!f.values.scan || d.scanStatus === f.values.scan));
      const blocked = scoped.filter((d) => d.scanStatus === 'infected').length;
      return <>
        {blocked > 0 && <Banner tone="danger" title={`${blocked} file${blocked > 1 ? 's' : ''} blocked by the malware scan`} actions={<Button size="sm" variant="secondary" onClick={() => f.set('scan', 'infected')}>Show</Button>}>Blocked files cannot be previewed or downloaded by anyone. Upload a clean version to replace them.</Banner>}
        <div class="row-between"><Count n={shown.length} label={shown.length === 1 ? 'document' : 'documents'} /></div>
        <Card pad={false}>
          <Table rowKey="id" rows={shown} initialSort={{ key: 'updated', dir: 'desc' }} rowClass={(d) => (d.scanStatus === 'infected' ? 'hr-row-danger' : undefined)}
            empty={<EmptyState icon={FileText} title="No documents match">Adjust the filters or search.</EmptyState>}
            columns={[
              { key: 'title', label: 'Document', sort: (d) => d.title, render: (d) => <span class="hr-cell-text"><span class="cell-title">{d.title}</span><span class="cell-sub">{d.filename}{d.restricted ? ' · restricted' : ''}</span></span> },
              { key: 'owner', label: 'Owner', sort: (d) => d.companyName || d.personName || '', render: (d) => <span class="hr-cell-text"><span>{d.ownerType === 'person' ? d.personName : d.companyName}</span><span class="cell-sub">{OWNER[d.ownerType] || d.ownerType}{d.ownerType === 'employment' && d.personName ? ` · ${d.personName}` : ''}</span></span> },
              { key: 'cat', label: 'Category', sort: (d) => d.category, render: (d) => <span class="small">{catLabel(d.category)}</span> },
              { key: 'vis', label: 'Visible to', render: (d) => <span class="small">{VISIBILITY[d.visibility] || (d.ownerType === 'person' ? 'Talent & TALHEX' : d.visibility || '—')}</span> },
              { key: 'ver', label: 'Version', sort: (d) => d.version, render: (d) => <button type="button" class="hr-linkbtn" onClick={() => setVersions(d)} aria-label={`Version history for ${d.title}`}><History size={14} aria-hidden="true" />v{d.version}</button> },
              { key: 'scan', label: 'Scan', sort: (d) => d.scanStatus, render: (d) => <ScanPill status={d.scanStatus} /> },
              { key: 'updated', label: 'Updated', sort: (d) => d.updatedAt, render: (d) => <span class="hr-cell-text"><When at={d.updatedAt} /><span class="cell-sub">{d.uploadedByName}</span></span> },
              { key: 'act', label: '', render: (d) => <span class="row-sm hr-nowrap">
                {d.scanStatus === 'clean' && <DocActions doc={d} />}
                {isHr && d.ownerType === 'company' && <Button size="sm" variant="ghost" onClick={() => setUpload({ replace: d })}>New version</Button>}
              </span> },
            ]} />
        </Card>
      </>;
    }}</Query>
    <Note kind="privacy">Recruiters see client documents for their assigned clients and talent CVs; employee records are handled by TALHEX HR. Super admins have no standing document access. Identity and bank files are marked restricted.</Note>
    {upload && <UploadModal me={me} replace={upload.replace} defaultCompany={upload.defaultCompany} onClose={() => setUpload(null)} />}
    {versions && <VersionsModal doc={versions} onClose={() => setVersions(null)} />}
  </div>;
}
