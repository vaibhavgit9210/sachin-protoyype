// Template-based documents generated from approved master records, and the Classic export
// (Drive-style folder tree) described in the handover. All content comes from policy-projected
// data, so files can never contain more than the viewer/client is entitled to.
import { docx, MIME, pdf } from './files.js';
import { formatDate, formatDateTime, formatLPA, formatSalaryRange } from './format.js';
import { sha256, utf8 } from './util.js';
import { WORK_MODELS } from './workflow.js';

export const safeName = (s) => String(s || 'Untitled').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80);

const withheldNote = (d) => (d.redactions?.length
  ? [{ type: 'h2', text: 'Withheld information' }, { type: 'li', items: d.redactions.map((r) => `${r.label}: ${r.reasonText}`) }]
  : []);

function footer(d) {
  return d.approved
    ? `Approved dossier v${d.approved.version} (${formatDate(d.approved.approvedAt)}). Shared under candidate consent for ${d.requirementTitle}. Do not forward.`
    : 'Draft — not approved for client release.';
}

export const DOSSIER_DOCS = {
  candidate_summary: { title: 'Candidate Summary', filename: 'Candidate Summary.pdf', ext: 'pdf' },
  cv: { title: 'CV', filename: 'CV.pdf', ext: 'pdf' },
  screening_report: { title: 'Screening Report', filename: 'Screening Report.docx', ext: 'docx' },
  assessment_report: { title: 'Assessment', filename: 'Assessment.pdf', ext: 'pdf' },
  interview_notes: { title: 'Interview Notes', filename: 'Interview Notes.docx', ext: 'docx' },
};

export function renderDossierDocument(kind, d) {
  const sub = `${d.requirementTitle} · ${d.companyName} · Ref ${d.ref}`;
  if (kind === 'candidate_summary') {
    const blocks = [{ type: 'h2', text: 'Profile' }];
    if (d.profile) {
      blocks.push({ type: 'kv', key: 'Current role', value: d.profile.headline });
      blocks.push({ type: 'kv', key: 'Experience', value: `${d.profile.experienceYears} years` });
      blocks.push({ type: 'kv', key: 'Location', value: d.profile.city });
    }
    if (d.currentEmployer) blocks.push({ type: 'kv', key: 'Current employer', value: d.currentEmployer });
    if (d.contact) { blocks.push({ type: 'kv', key: 'Email', value: d.contact.email }); blocks.push({ type: 'kv', key: 'Phone', value: d.contact.phone }); }
    if (d.noticePeriodDays != null) blocks.push({ type: 'kv', key: 'Notice period', value: `${d.noticePeriodDays} days` });
    if (d.salary) { blocks.push({ type: 'kv', key: 'Current CTC', value: formatLPA(d.salary.currentCtc) }); blocks.push({ type: 'kv', key: 'Expected CTC', value: formatLPA(d.salary.expectedCtc) }); }
    if (d.profile?.skills?.length) blocks.push({ type: 'h2', text: 'Key skills' }, { type: 'li', items: d.profile.skills });
    if (d.profile?.summary) blocks.push({ type: 'h2', text: 'Experience summary' }, { type: 'p', text: d.profile.summary });
    if (d.screening) blocks.push({ type: 'h2', text: 'Screening' }, { type: 'kv', key: 'Outcome', value: d.screening.outcomeLabel }, { type: 'p', text: d.screening.summary });
    if (d.assessments?.length) blocks.push({ type: 'h2', text: 'Assessments' }, { type: 'li', items: d.assessments.map((a) => `${a.name}: ${a.score}/${a.maxScore} (${a.result}) — source: ${a.source}`) });
    if (d.recommendation) blocks.push({ type: 'h2', text: 'Recruiter recommendation' }, { type: 'p', text: d.recommendation.text }, { type: 'note', text: `${d.recommendation.byName}, TALHEX · ${formatDate(d.recommendation.at)}` });
    blocks.push(...withheldNote(d));
    blocks.push({ type: 'note', text: 'Human-led evaluation by TALHEX. Final hiring decisions are made by the client.' });
    return { filename: 'Candidate Summary.pdf', mime: MIME.pdf, bytes: pdf({ title: `Candidate Summary — ${d.displayName}`, subtitle: sub, blocks, footer: footer(d) }) };
  }
  if (kind === 'screening_report') {
    const s = d.screening || {};
    const blocks = [
      { type: 'kv', key: 'Candidate', value: d.displayName },
      { type: 'kv', key: 'Outcome', value: s.outcomeLabel || 'Not recorded' },
      { type: 'kv', key: 'Screened by', value: s.byName ? `${s.byName} (TALHEX)` : '—' },
      { type: 'kv', key: 'Date', value: formatDate(s.at) },
      { type: 'h2', text: 'Checks' },
      { type: 'li', items: (s.checks || []).map((c) => `${c.name}: ${c.result}`) },
      { type: 'h2', text: 'Screening notes' },
      { type: 'p', text: s.summary || '—' },
      ...withheldNote(d),
    ];
    return { filename: 'Screening Report.docx', mime: MIME.docx, bytes: docx({ title: `Screening Report — ${d.displayName}`, subtitle: sub, blocks, footer: footer(d) }) };
  }
  if (kind === 'assessment_report') {
    const blocks = [];
    if (d.assessmentWaiver) blocks.push({ type: 'kv', key: 'Assessment waived', value: d.assessmentWaiver.reason });
    for (const a of d.assessments || []) {
      blocks.push({ type: 'h2', text: a.name });
      blocks.push({ type: 'kv', key: 'Type', value: a.type }, { type: 'kv', key: 'Score', value: `${a.score} / ${a.maxScore}` }, { type: 'kv', key: 'Result', value: a.result }, { type: 'kv', key: 'Source', value: a.source }, { type: 'kv', key: 'Recorded', value: formatDate(a.at) });
      if (a.notes) blocks.push({ type: 'p', text: a.notes });
    }
    blocks.push({ type: 'note', text: 'Assessments are job-relevant and reviewed by a human recruiter. No automated selection or rejection.' });
    return { filename: 'Assessment.pdf', mime: MIME.pdf, bytes: pdf({ title: `Assessment Results — ${d.displayName}`, subtitle: sub, blocks, footer: footer(d) }) };
  }
  if (kind === 'interview_notes') {
    const blocks = [];
    for (const iv of d.interviews || []) {
      blocks.push({ type: 'h2', text: `${iv.round || 'Client interview'} — ${iv.status}` });
      blocks.push({ type: 'kv', key: 'When', value: iv.scheduledAt ? formatDateTime(iv.scheduledAt) : 'Not yet scheduled' }, { type: 'kv', key: 'Mode', value: iv.mode || '—' }, { type: 'kv', key: 'Panel', value: (iv.panel || []).join(', ') || '—' });
      for (const f of iv.feedback || []) blocks.push({ type: 'kv', key: `${f.byName} (${f.outcome})`, value: f.notes });
    }
    if (!blocks.length) blocks.push({ type: 'p', text: 'No interviews recorded yet.' });
    return { filename: 'Interview Notes.docx', mime: MIME.docx, bytes: docx({ title: `Interview Notes — ${d.displayName}`, subtitle: sub, blocks, footer: footer(d) }) };
  }
  throw new Error(`Unknown dossier document ${kind}`);
}

/** Generated CV used for seeded (fictional) candidates; real uploads are stored as-is. */
export function renderCv(person, profile) {
  const blocks = [
    { type: 'kv', key: 'Email', value: person.email },
    { type: 'kv', key: 'Phone', value: person.phone },
    { type: 'kv', key: 'Location', value: person.city },
    { type: 'h2', text: 'Profile' },
    { type: 'p', text: profile.summary || '' },
    { type: 'h2', text: 'Experience' },
    { type: 'li', items: (profile.experience || []).map((e) => `${e.title}, ${e.company} (${e.period}) — ${e.highlights}`) },
    { type: 'h2', text: 'Skills' },
    { type: 'li', items: profile.skills || [] },
    { type: 'h2', text: 'Education' },
    { type: 'li', items: profile.education ? [profile.education] : [] },
    { type: 'note', text: 'Fictional sample CV generated for the TALHEX prototype.' },
  ];
  return pdf({ title: person.fullName, subtitle: profile.headline, blocks, footer: 'Curriculum vitae — shared only with candidate consent.' });
}

export function renderTextDocument({ title, subtitle, paragraphs = [], bullets = [], footerText }) {
  const blocks = [...paragraphs.map((p) => ({ type: 'p', text: p }))];
  if (bullets.length) blocks.push({ type: 'li', items: bullets });
  return pdf({ title, subtitle, blocks, footer: footerText });
}

export function renderEmploymentSummary(emp, person, company, leave) {
  return pdf({
    title: `Employment Summary — ${person.fullName}`,
    subtitle: `${company.displayName} · Employee ID ${emp.employeeCode}`,
    blocks: [
      { type: 'kv', key: 'Designation', value: emp.title },
      { type: 'kv', key: 'Department', value: emp.department },
      { type: 'kv', key: 'Start date', value: formatDate(emp.startDate) },
      { type: 'kv', key: 'Status', value: emp.status },
      { type: 'kv', key: 'Work model', value: WORK_MODELS[emp.workModel] || emp.workModel || '—' },
      { type: 'kv', key: 'Source', value: emp.applicationId ? 'Hired via TALHEX recruitment' : 'Existing employee (managed HR)' },
      ...(leave?.length ? [{ type: 'h2', text: 'Leave balances' }, { type: 'li', items: leave.map((b) => `${b.label}: ${b.total - b.used} of ${b.total} days remaining`) }] : []),
      { type: 'note', text: 'Identity, bank and payroll documents are not included in standard exports. Request restricted delivery from TALHEX HR.' },
    ],
    footer: 'Generated by TALHEX from the employment record.',
  });
}

/**
 * Classic export: folder tree + manifest with checksums and source record versions.
 * @returns {{ entries: {path:string,data?:Uint8Array,dir?:boolean}[], manifest: object, warnings: string[] }}
 */
export function buildClassicExport({ company, scopeLabel, recruitment = [], employees = [], policies = [], reports = [], meta }) {
  const root = safeName(company.displayName);
  const entries = [];
  const files = [];
  const warnings = [];
  const dirs = new Set();
  const addDir = (p) => { if (!dirs.has(p)) { dirs.add(p); entries.push({ path: `${p}/`, dir: true }); } };
  const addFile = (path, bytes, source) => {
    entries.push({ path, data: bytes });
    files.push({ path, size: bytes.length, sha256: sha256(bytes), source });
  };

  addDir(root);
  const recDir = `${root}/01 Recruitment`;
  addDir(recDir);
  for (const { requirement, dossiers } of recruitment) {
    const roleDir = `${recDir}/${safeName(requirement.title)}`;
    addDir(roleDir);
    addDir(`${roleDir}/Shortlisted Candidates`);
    if (!dossiers.length) warnings.push(`${requirement.title}: no shortlisted candidates to export yet.`);
    for (const { dossier, cv } of dossiers) {
      const cDir = `${roleDir}/Shortlisted Candidates/${safeName(dossier.displayName)}`;
      addDir(cDir);
      const src = { type: 'dossier', id: dossier.applicationId, version: dossier.approved?.version || 0 };
      if (cv) addFile(`${cDir}/CV.pdf`, cv.bytes, { type: 'document', id: cv.id, version: cv.version });
      else warnings.push(`${dossier.displayName} (${requirement.title}): CV not included — ${(dossier.redactions?.find((r) => r.field === 'cv')?.reasonText || 'no CV on file.').replace(/\.$/, '')}.`);
      addFile(`${cDir}/Screening Report.docx`, renderDossierDocument('screening_report', dossier).bytes, src);
      if (dossier.assessments?.length || dossier.assessmentWaiver) addFile(`${cDir}/Assessment.pdf`, renderDossierDocument('assessment_report', dossier).bytes, src);
      else warnings.push(`${dossier.displayName} (${requirement.title}): assessment results not shared (no consent or none recorded).`);
      if (dossier.interviews?.length) addFile(`${cDir}/Interview Notes.docx`, renderDossierDocument('interview_notes', dossier).bytes, src);
      addFile(`${cDir}/Candidate Summary.pdf`, renderDossierDocument('candidate_summary', dossier).bytes, src);
    }
  }

  const empDir = `${root}/02 Employees`;
  addDir(empDir);
  for (const e of employees) {
    const eDir = `${empDir}/${safeName(e.person.fullName)}`;
    addDir(eDir);
    for (const sub of ['01 Employment', '02 Identity & Documents', '03 Payroll', '04 Leave & Attendance', '05 Performance', '06 Policies', '07 Exit']) addDir(`${eDir}/${sub}`);
    const src = { type: 'employment', id: e.employment.id, version: e.employment.version || 1 };
    addFile(`${eDir}/01 Employment/Employment Summary.pdf`, renderEmploymentSummary(e.employment, e.person, company, e.leave), src);
    for (const doc of e.documents || []) addFile(`${eDir}/${doc.folder}/${safeName(doc.filename)}`, doc.bytes, { type: 'document', id: doc.id, version: doc.version });
  }
  for (const sub of ['03 Policies', '04 Payroll', '05 HR Reports']) addDir(`${root}/${sub}`);
  for (const p of policies) addFile(`${root}/03 Policies/${safeName(p.filename)}`, p.bytes, { type: 'document', id: p.id, version: p.version });
  for (const r of reports) addFile(`${root}/05 HR Reports/${safeName(r.filename)}`, r.bytes, { type: 'report', id: r.id, version: 1 });

  const manifest = {
    format: 'talhex-classic-export/1',
    exportRef: meta.ref,
    company: { id: company.id, name: company.displayName },
    scope: scopeLabel,
    generatedAt: meta.generatedAt,
    requestedBy: meta.requestedByName,
    fingerprint: meta.fingerprint,
    files,
    warnings,
    notice: 'Generated from approved TALHEX master records. Only candidate-consented fields are included. Restricted sharing — do not publish via public links.',
  };
  const manifestBytes = utf8(JSON.stringify(manifest, null, 2));
  entries.push({ path: `${root}/_TALHEX export manifest.json`, data: manifestBytes });
  return { entries, manifest, warnings };
}

export { formatSalaryRange };
