// Employee portal — documents: my employment documents, company policies, and uploads for onboarding.
import { useState } from 'preact/hooks';
import { FileText, FolderOpen, Lock, ScrollText, Upload } from 'lucide-preact';
import { formatDate } from '../../../../core/format.js';
import { Link } from '../../lib/router.jsx';
import { act, useApi } from '../../lib/store.js';
import { Button, Card, DocActions, EmptyState, Field, FileDrop, FileIcon, Input, Modal, PageHeader, Pill, Query, Select } from '../../ui/index.jsx';

const UPLOAD_TYPES = {
  identity: { label: 'Identity proof (e.g. PAN, Aadhaar, passport)', title: 'Identity proof', category: 'identity' },
  bank: { label: 'Bank details for payroll (e.g. cancelled cheque)', title: 'Bank details', category: 'bank' },
  education: { label: 'Education certificate', title: 'Education certificate', category: 'education' },
  experience: { label: 'Previous employment letter', title: 'Previous employment letter', category: 'experience' },
  other: { label: 'Other', title: '', category: 'other' },
};

function UploadModal({ initialType, onClose }) {
  const [type, setType] = useState(UPLOAD_TYPES[initialType] ? initialType : 'identity');
  const [title, setTitle] = useState(UPLOAD_TYPES[initialType]?.title || 'Identity proof');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const restricted = ['identity', 'bank'].includes(UPLOAD_TYPES[type].category);
  const submit = async (e) => {
    e.preventDefault();
    if (!file || !title.trim()) return;
    setBusy(true);
    const r = await act('documents.upload', { scope: 'employment', kind: type, category: UPLOAD_TYPES[type].category, title: title.trim(), filename: file.filename, mime: file.mime, base64: file.base64 },
      { success: (d) => (d.scanStatus === 'infected' ? 'The file failed the malware scan and was blocked' : `${d.title} uploaded`) });
    setBusy(false);
    if (r) onClose();
  };
  return <Modal open onClose={onClose} title="Upload a document" description="Files are virus-scanned before anyone can open them.">
    <form class="stack" onSubmit={submit}>
      <Field label="Document type"><Select value={type} options={Object.entries(UPLOAD_TYPES).map(([k, t]) => [k, t.label])} onChange={(e) => { const k = e.currentTarget.value; setType(k); setTitle(UPLOAD_TYPES[k].title); }} /></Field>
      <Field label="Title" required><Input value={title} onInput={(e) => setTitle(e.currentTarget.value)} maxLength={80} /></Field>
      {file ? <div class="file-row"><FileIcon name={file.filename} /><div class="grow"><div class="strong">{file.filename}</div><div class="small muted">{Math.max(1, Math.round(file.size / 1024))} KB</div></div><Button variant="ghost" size="sm" onClick={() => setFile(null)}>Change</Button></div>
        : <FileDrop onFile={setFile} />}
      {restricted && <p class="em-restricted"><Lock size={14} aria-hidden="true" />Marked restricted: used by TALHEX HR for verification{UPLOAD_TYPES[type].category === 'bank' ? ' and payroll set-up' : ''}.</p>}
      <div class="modal-foot inline"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" icon={Upload} loading={busy} disabled={!file || !title.trim()}>Upload</Button></div>
    </form>
  </Modal>;
}

function DocRow({ d }) {
  return <li class="file-row">
    <FileIcon name={d.filename} />
    <div class="grow">
      <div class="strong">{d.title}</div>
      <div class="small muted">{d.filename} · v{d.version} · {formatDate(d.updatedAt)}{d.restricted ? ' · restricted' : ''}</div>
    </div>
    {d.scanStatus === 'clean' ? <DocActions doc={d} /> : <Pill tone={d.scanStatus === 'infected' ? 'danger' : 'warning'} size="sm">{d.scanStatus === 'infected' ? 'Blocked — failed scan' : 'Scanning'}</Pill>}
  </li>;
}

export function EmployeeDocuments({ me, query }) {
  const q = useApi('documents.list', { scope: 'mine' });
  const [upload, setUpload] = useState(query.upload || null);
  const release = me.flags?.releasePreview || 4;
  return <>
    <PageHeader eyebrow="Employee portal" title="Documents" subtitle="Your letters and records, and the company policies that apply to you."
      actions={<Button icon={Upload} onClick={() => setUpload('identity')}>Upload a document</Button>} />
    <Query q={q}>{(docs) => {
      const mine = docs.filter((d) => d.ownerType === 'employment' && (d.category !== 'payroll' || release >= 3));
      const policies = docs.filter((d) => d.ownerType === 'company');
      return <div class="grid cols-2 gap-lg em-docs">
        <Card title="My documents" icon={FileText} subtitle="Letters, payslips and files you’ve shared with HR.">
          {mine.length ? <ul class="list-plain">{mine.map((d) => <DocRow key={d.id} d={d} />)}</ul>
            : <EmptyState icon={FolderOpen} title="No documents yet">Your appointment letter and other records appear here.</EmptyState>}
        </Card>
        <Card title="Company policies" icon={ScrollText} subtitle={`Published by ${me.active.companyName || 'your company'} for all employees.`}>
          {policies.length ? <ul class="list-plain">{policies.map((d) => <DocRow key={d.id} d={d} />)}</ul>
            : <EmptyState icon={ScrollText} title="No policies published yet" />}
        </Card>
      </div>;
    }}</Query>
    <p class="small muted mt-16">Need a letter (salary certificate, employment verification)? <Link to="/employee/requests?letter=1">Request one from HR</Link>.</p>
    {upload && <UploadModal initialType={upload} onClose={() => setUpload(null)} />}
  </>;
}
