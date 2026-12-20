import { useMemo, useState } from 'preact/hooks';
import { ChevronDown, ChevronRight, Cloud, Download, FileText, Folder, FolderOpen, History, PackageCheck, RefreshCw, Search, Upload } from 'lucide-preact';
import { formatDate, formatDateTime, relativeTime } from '../../../../core/format.js';
import { DELIVERY } from '../../../../core/workflow.js';
import { navigate } from '../../lib/router.jsx';
import { act, downloadExport, useApi } from '../../lib/store.js';
import { Banner, Button, Card, DocActions, EmptyState, Field, FileDrop, FileIcon, Input, Modal, Note, PageHeader, Pill, Query, RadioCards, Select, Table, Tabs } from '../../ui/index.jsx';
import { DOC_CATEGORIES, isAdmin, VISIBILITY } from './shared.jsx';

const EXPORT_STATUS = {
  running: { label: 'Preparing', tone: 'info' },
  completed: { label: 'Delivered', tone: 'success' },
  failed: { label: 'Delivery failed', tone: 'danger' },
  delivered_manually: { label: 'Delivered manually', tone: 'success' },
};
const kb = (n) => (n == null ? '—' : n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function Documents({ me, query }) {
  const admin = isAdmin(me);
  const tab = admin && query.tab === 'exports' ? 'exports' : 'shared';
  return <div class="stack-lg">
    <PageHeader title="Documents" subtitle="Policies, agreements and HR documents shared between your company and TALHEX — plus organised file deliveries." />
    {admin && <Tabs value={tab} onChange={(t) => navigate(`/company/documents${t === 'exports' ? '?tab=exports' : ''}`, { replace: true, keepScroll: true })}
      tabs={[{ id: 'shared', label: 'Shared documents' }, { id: 'exports', label: 'Organised files (Classic / Hybrid)' }]} />}
    {tab === 'shared' ? <SharedDocuments me={me} /> : <Exports me={me} />}
  </div>;
}

function SharedDocuments({ me }) {
  const [text, setText] = useState('');
  const [category, setCategory] = useState('');
  const q = useApi('documents.list', { scope: 'company' });
  const [upload, setUpload] = useState(null); // {} for new, doc for new version
  const [versions, setVersions] = useState(null);
  const admin = isAdmin(me);
  return <>
    <Query q={q}>{(docs) => {
      const t = text.trim().toLowerCase();
      const shown = docs.filter((d) => (!category || d.category === category) && (!t || `${d.title} ${d.filename}`.toLowerCase().includes(t)));
      const groups = {};
      for (const d of shown) (groups[d.category] ||= []).push(d);
      const cats = [...new Set(docs.map((d) => d.category))];
      return <Card pad={false}>
        <div class="co-toolbar">
          <label class="co-search"><Search size={16} aria-hidden="true" /><span class="sr-only">Search documents</span><Input value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Search documents" /></label>
          <Select value={category} onChange={(e) => setCategory(e.currentTarget.value)} options={cats.map((c) => [c, DOC_CATEGORIES[c] || c])} placeholder="All categories" aria-label="Category" class="co-filter" />
          {admin && <Button icon={Upload} onClick={() => setUpload({})}>Upload document</Button>}
        </div>
        {!shown.length ? <EmptyState icon={FolderOpen} title={docs.length ? 'No matching documents' : 'No documents yet'}>{docs.length ? 'Try a different search.' : 'Documents shared with you by TALHEX appear here.'}</EmptyState>
          : Object.entries(groups).map(([cat, list]) => <div key={cat} class="co-doc-group">
            <div class="co-doc-group-title">{DOC_CATEGORIES[cat] || cat}<span class="tab-count">{list.length}</span></div>
            {list.map((d) => <div key={d.id} class="co-doc">
              <FileIcon name={d.filename} />
              <div class="grow">
                <div class="cell-title">{d.title}</div>
                <div class="cell-sub">{d.filename} · v{d.version} · Updated {relativeTime(d.updatedAt)}{d.uploadedByName && d.uploadedByName !== '—' ? ` by ${d.uploadedByName}` : ''}</div>
              </div>
              <Pill tone="neutral" size="sm" icon={false}>{VISIBILITY[d.visibility] || d.visibility}</Pill>
              {d.versions.length > 1 && <Button size="sm" variant="ghost" icon={History} onClick={() => setVersions(d)}>{d.versions.length} versions</Button>}
              {admin && <Button size="sm" variant="ghost" icon={Upload} onClick={() => setUpload(d)}>New version</Button>}
              <DocActions doc={d} />
            </div>)}
          </div>)}
      </Card>;
    }}</Query>
    <Note kind="privacy">Visibility is checked on every download: employees only see documents shared with all employees, finance-only documents are limited to admins and finance, and personal identity or bank files never appear here.</Note>
    <UploadModal doc={upload} onClose={() => setUpload(null)} />
    <VersionsModal doc={versions} onClose={() => setVersions(null)} />
  </>;
}

function UploadModal({ doc, onClose }) {
  const isNew = doc && !doc.id;
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('policy');
  const [visibility, setVisibility] = useState('company');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const reset = () => { setTitle(''); setFile(null); setCategory('policy'); setVisibility('company'); };
  const save = async () => {
    setBusy(true);
    const args = isNew ? { scope: 'company', title: title.trim(), category, kind: category, visibility, ...file } : { scope: 'company', title: doc.title, category: doc.category, kind: doc.kind, visibility: doc.visibility, replaceId: doc.id, ...file };
    const r = await act('documents.upload', args, { success: (d) => d.scanStatus === 'infected' ? 'The file failed the malware scan and was blocked.' : isNew ? 'Document uploaded.' : `Version ${d.version} uploaded.` });
    setBusy(false);
    if (r) { reset(); onClose(); }
  };
  return <Modal open={!!doc} onClose={() => { reset(); onClose(); }} title={isNew ? 'Upload a document' : `New version of “${doc?.title}”`} description="Files are scanned for malware before anyone can download them."
    footer={<><Button variant="ghost" onClick={() => { reset(); onClose(); }}>Cancel</Button><Button loading={busy} disabled={!file || (isNew && !title.trim())} onClick={save}>Upload</Button></>}>
    <div class="stack">
      {isNew && <>
        <Field label="Title" required><Input value={title} onInput={(e) => setTitle(e.currentTarget.value)} placeholder="e.g. Travel & Expense Policy 2027" /></Field>
        <div class="form-grid">
          <Field label="Category"><Select value={category} onChange={(e) => setCategory(e.currentTarget.value)} options={Object.entries(DOC_CATEGORIES)} /></Field>
          <Field label="Who can see it"><Select value={visibility} onChange={(e) => setVisibility(e.currentTarget.value)} options={[['company', 'Company team — admins, hiring managers, finance'], ['employees', 'All employees'], ['finance', 'Admins & finance only']]} /></Field>
        </div>
      </>}
      <FileDrop onFile={setFile} label={file ? file.filename : 'Choose a file'} />
    </div>
  </Modal>;
}

function VersionsModal({ doc, onClose }) {
  return <Modal open={!!doc} onClose={onClose} title={`Version history — ${doc?.title}`} size="md">
    {doc && <Table rows={doc.versions} rowKey="v" dense columns={[
      { key: 'v', label: 'Version', render: (v) => <strong>v{v.v}</strong> },
      { key: 'uploadedAt', label: 'Uploaded', render: (v) => <span class="small">{formatDate(v.uploadedAt)}{v.uploadedByName && v.uploadedByName !== '—' ? ` · ${v.uploadedByName}` : ''}</span> },
      { key: 'sha256', label: 'Checksum', render: (v) => <span class="mono" title={v.sha256 || ''}>{v.sha256 ? `${v.sha256.slice(0, 10)}…` : '—'}</span> },
      { key: 'scan', label: 'Scan', render: (v) => <Pill tone={v.scanStatus === 'clean' ? 'success' : 'danger'} size="sm">{v.scanStatus}</Pill> },
      { key: 'dl', label: '', render: (v) => v.scanStatus === 'clean' && <DocActions doc={{ id: doc.id, version: v.v, mime: doc.mime, filename: doc.filename, title: doc.title }} /> },
    ]} />}
  </Modal>;
}

// ------------------------------------------------------------------ Classic / Hybrid exports
function Exports({ me }) {
  const q = useApi('exports.list');
  const [open, setOpen] = useState(false);
  const delivery = me.active.delivery;
  return <div class="stack-lg">
    <Card>
      <div class="co-delivery">
        <div class="grow">
          <div class="co-label">Your delivery preference</div>
          <div class="co-delivery-name">{DELIVERY[delivery]?.label || delivery}</div>
          <p class="small muted">{DELIVERY[delivery]?.text} {delivery === 'digital' ? 'You can still export organised files at any time.' : ''}</p>
        </div>
        <div class="row-sm">
          <Button variant="secondary" to="/company/settings?tab=delivery">Change preference</Button>
          <Button icon={PackageCheck} onClick={() => setOpen(true)}>Prepare organised files</Button>
        </div>
      </div>
    </Card>
    <Query q={q}>{(jobs) => jobs.length ? <div class="stack">{jobs.map((j) => <ExportJob key={j.id} j={j} />)}</div>
      : <EmptyState icon={FolderOpen} title="No file deliveries yet">Prepare a Classic folder to receive shortlisted candidate files, employee records, policies and reports in the standard TALHEX folder structure.</EmptyState>}</Query>
    <Note>Exports are generated from the same approved master records as your workspace. Re-requesting an unchanged export reuses the previous delivery instead of creating duplicates; changed records produce a new versioned package with a checksum manifest.</Note>
    <ExportModal open={open} onClose={() => setOpen(false)} me={me} />
  </div>;
}

function ExportJob({ j }) {
  const [tree, setTree] = useState(false);
  const st = EXPORT_STATUS[j.status] || { label: j.status, tone: 'neutral' };
  const ready = ['completed', 'delivered_manually'].includes(j.status);
  return <Card>
    <div class="co-export">
      <FileIcon name="x.zip" />
      <div class="grow">
        <div class="row-sm"><span class="cell-title">{j.ref} · {j.scopeLabel}</span><Pill tone={st.tone} size="sm">{st.label}</Pill></div>
        <div class="cell-sub">{j.destination === 'drive' ? 'Google Drive (restricted shared drive)' : 'Workspace download (ZIP)'} · {j.fileCount} files · {kb(j.size)} · Requested by {j.requestedByName} {relativeTime(j.requestedAt)}</div>
        {j.location && ready && j.destination === 'drive' && <div class="cell-sub">Location: {j.location}</div>}
      </div>
      <div class="row-sm">
        {j.manifest && <Button size="sm" variant="ghost" icon={tree ? ChevronDown : ChevronRight} onClick={() => setTree(!tree)}>Folder structure</Button>}
        {j.status === 'failed' && <Button size="sm" variant="secondary" icon={RefreshCw} onClick={() => act('exports.retry', { jobId: j.id }, { success: (x) => x.status === 'failed' ? 'Retry failed again — TALHEX HR has been notified.' : 'Delivered on retry.' })}>Retry delivery</Button>}
        {ready && <Button size="sm" variant="secondary" icon={Download} onClick={() => downloadExport(j.id)}>Download ZIP</Button>}
      </div>
    </div>
    {j.status === 'failed' && <div class="mt-16"><Banner tone="danger" title="Automated delivery failed">{j.error} TALHEX HR has been notified and will retry or deliver the files manually through a restricted channel.</Banner></div>}
    {j.warnings?.length > 0 && <details class="co-warnings mt-16"><summary class="small">{j.warnings.length} item{j.warnings.length === 1 ? '' : 's'} withheld or not yet available</summary><ul class="bullets small mt-8">{j.warnings.map((w) => <li key={w}>{w}</li>)}</ul></details>}
    {tree && j.manifest && <FolderTree files={j.manifest.files} />}
    {j.deliveryLog?.length > 0 && <details class="co-warnings mt-8"><summary class="small">Delivery log</summary><ul class="co-log">{j.deliveryLog.map((l, i) => <li key={i}><span class="xsmall muted">{formatDateTime(l.at)}</span><span class="small">{l.detail}</span></li>)}</ul></details>}
  </Card>;
}

function FolderTree({ files }) {
  const root = useMemo(() => {
    const r = { name: '', dirs: {}, files: [] };
    for (const f of files) {
      const parts = f.path.split('/');
      let node = r;
      for (const p of parts.slice(0, -1)) node = node.dirs[p] ||= { name: p, dirs: {}, files: [] };
      node.files.push({ name: parts[parts.length - 1], ...f });
    }
    return r;
  }, [files]);
  return <div class="co-tree mt-16" role="tree" aria-label="Exported folder structure"><TreeNode node={root} depth={0} /></div>;
}

function TreeNode({ node, depth }) {
  return <ul class="co-tree-list" role="group">
    {Object.values(node.dirs).map((d) => <li key={d.name} role="treeitem" aria-expanded="true">
      <span class="co-tree-dir" style={{ paddingLeft: `${depth * 18}px` }}>{depth < 2 ? <FolderOpen size={15} aria-hidden="true" /> : <Folder size={15} aria-hidden="true" />}{d.name}</span>
      <TreeNode node={d} depth={depth + 1} />
    </li>)}
    {node.files.map((f) => <li key={f.path} role="treeitem" class="co-tree-file" style={{ paddingLeft: `${depth * 18}px` }} title={`sha256 ${f.sha256}`}>
      <FileText size={14} aria-hidden="true" />{f.name}<span class="xsmall muted">{kb(f.size)} · v{f.source?.version ?? 1}</span>
    </li>)}
  </ul>;
}

function ExportModal({ open, onClose, me }) {
  const reqs = useApi(open ? 'requirements.list' : null);
  const [scope, setScope] = useState('company');
  const [reqId, setReqId] = useState('');
  const [dest, setDest] = useState(me.active.delivery === 'classic' ? 'drive' : 'zip');
  const [busy, setBusy] = useState(false);
  const withCandidates = (reqs.data || []).filter((r) => r.counts.shortlisted + r.counts.interview + r.counts.offer + r.counts.hired > 0);
  const go = async () => {
    setBusy(true);
    const r = await act('exports.request', { scope: scope === 'company' ? { kind: 'company' } : { kind: 'requirement', requirementId: reqId || withCandidates[0]?.id }, destination: dest },
      { success: (x) => x.deduplicated ? x.message : x.job.status === 'failed' ? `${x.job.ref}: Drive delivery failed — TALHEX HR will retry or deliver manually.` : `${x.job.ref} delivered (${x.job.fileCount} files).` });
    setBusy(false);
    if (r) onClose();
  };
  return <Modal open={open} onClose={onClose} title="Prepare organised files" description="Builds the standard Classic folder structure from approved records."
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button icon={PackageCheck} loading={busy} onClick={go} disabled={scope === 'requirement' && !withCandidates.length}>Prepare files</Button></>}>
    <div class="stack">
      <Field label="What to include">
        <RadioCards name="scope" columns={2} value={scope} onChange={setScope} options={[
          { value: 'company', label: 'Full client folder', description: '01 Recruitment, 02 Employees, 03 Policies, 04 Payroll, 05 HR Reports' },
          { value: 'requirement', label: 'One position', description: 'Shortlisted candidate folders for a single requirement' },
        ]} />
      </Field>
      {scope === 'requirement' && <Field label="Position">{withCandidates.length
        ? <Select value={reqId || withCandidates[0]?.id} onChange={(e) => setReqId(e.currentTarget.value)} options={withCandidates.map((r) => [r.id, `${r.title} (${r.ref})`])} />
        : <p class="small muted">No positions with shared candidates yet.</p>}</Field>}
      <Field label="Delivery">
        <RadioCards name="dest" columns={2} value={dest} onChange={setDest} options={[
          { value: 'zip', label: 'Download (ZIP)', icon: Download, description: 'Restricted download for authorised users in your workspace' },
          { value: 'drive', label: 'Google Drive', icon: Cloud, description: 'Restricted shared drive — public links disabled' },
        ]} />
      </Field>
      <p class="xsmall muted">Only candidate-consented fields are included. Each file is listed with its checksum and source version in “_TALHEX export manifest.json”.</p>
    </div>
  </Modal>;
}
