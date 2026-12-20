// Renders a client-audience dossier (core buildClientDossier) exactly as the client would see it.
import { EyeOff, Lock, ShieldCheck } from 'lucide-preact';
import { formatDate, formatLPA } from '../../../../core/format.js';
import { Avatar, Banner, KV, Pill, Table } from '../../ui/index.jsx';

export function ClientPreview({ d, shortlisted }) {
  if (!d) return <Banner tone="info" title="No approved dossier version yet">The client preview appears once you approve a dossier version. Clients only ever see an approved version — never live, unreviewed edits.</Banner>;
  return <div class="stack hr-preview">
    {!shortlisted && <Banner tone="info" icon={EyeOff} title="Preview only — not visible to the client yet">{d.companyName} sees this dossier only after the shortlist is approved (that creates the client-dossier access grant).</Banner>}
    <div class="hr-preview-head">
      <Avatar name={d.displayName} size={48} tone={d.identityReleased ? 'plum' : 'muted'} locked={!d.identityReleased} />
      <div class="grow">
        <div class="hr-preview-name">{d.displayName}</div>
        <div class="row-sm small">
          <span class="muted">{d.requirementTitle} · {d.companyName}</span>
          {d.approved && <Pill tone="slate" size="sm" icon={ShieldCheck}>Approved dossier v{d.approved.version}</Pill>}
          {d.identityReleased ? <Pill tone="success" size="sm">Identity released</Pill> : <Pill tone="neutral" size="sm" icon={Lock}>Blind until candidate confirms interest</Pill>}
        </div>
      </div>
    </div>

    {d.redactions.length > 0 && <div class="hr-redactions">
      <div class="hr-redactions-title"><EyeOff size={15} aria-hidden="true" />Withheld from the client</div>
      <ul>{d.redactions.map((r) => <li key={r.field}><strong>{r.label}</strong><span>{r.reasonText}</span></li>)}</ul>
    </div>}

    {d.profile ? <div class="stack-sm">
      <h3 class="hr-h3">{d.profile.headline}</h3>
      <KV cols={3} items={[['Experience', d.profile.experienceYears != null ? `${d.profile.experienceYears} years` : '—'], ['City', d.profile.city], ['Education', d.profile.education || '—']]} />
      {d.profile.summary && <p class="small">{d.profile.summary}</p>}
      {d.profile.skills?.length > 0 && <div class="row-sm">{d.profile.skills.map((s) => <span key={s} class="tag">{s}</span>)}</div>}
    </div> : <p class="redacted">Profile summary not shared.</p>}

    <KV cols={3} items={[
      ['Contact', d.contact ? <span>{d.contact.fullName}<br /><span class="small">{d.contact.email} · {d.contact.phone}</span></span> : <span class="redacted"><Lock size={13} />Withheld</span>],
      ['Current employer', d.currentEmployer ?? <span class="redacted"><Lock size={13} />Withheld</span>],
      ['Salary', d.salary ? `${formatLPA(d.salary.currentCtc)} current · ${formatLPA(d.salary.expectedCtc)} expected` : <span class="redacted"><Lock size={13} />Withheld</span>],
      ['Notice period', d.noticePeriodDays != null ? `${d.noticePeriodDays} days` : <span class="redacted"><Lock size={13} />Withheld</span>],
      ['Candidate decision', d.candidateDecision?.label || '—'],
      ['Next step', d.nextAction?.text || '—'],
    ]} />

    {d.screening && <div><h3 class="hr-h3">Screening — {d.screening.outcomeLabel}</h3><p class="small">{d.screening.summary}</p></div>}
    {d.assessments ? (d.assessments.length > 0 && <div><h3 class="hr-h3">Assessments</h3>
      <Table dense rowKey="id" rows={d.assessments} columns={[
        { key: 'name', label: 'Assessment', render: (a) => <span class="hr-cell-text"><span class="cell-title">{a.name}</span><span class="cell-sub">{a.type} · {a.source}</span></span> },
        { key: 'score', label: 'Score', render: (a) => <span class="score">{a.score}/{a.maxScore}</span> },
        { key: 'result', label: 'Result' },
      ]} /></div>) : <p class="redacted"><Lock size={13} />Assessment results withheld — not consented.</p>}
    {d.assessmentWaiver && <p class="small"><strong>Assessment waived:</strong> {d.assessmentWaiver.reason}</p>}
    {d.recommendation && <div><h3 class="hr-h3">TALHEX recommendation</h3><p class="small">{d.recommendation.text}</p><p class="xsmall muted">Written by {d.recommendation.byName} on {formatDate(d.recommendation.at)}</p></div>}

    <div><h3 class="hr-h3">Documents the client can open</h3>
      <ul class="hr-doclist">{d.documents.map((x) => <li key={x.kind}><span>{x.title}</span>{x.available ? <Pill tone="success" size="sm">Available</Pill> : <span class="muted small">{x.reason}</span>}</li>)}</ul>
    </div>
  </div>;
}
