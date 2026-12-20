import { useState } from 'preact/hooks';
import { Lock } from 'lucide-preact';
import { formatLPA, plural } from '../../../../core/format.js';
import { Link } from '../../lib/router.jsx';
import { useApi } from '../../lib/store.js';
import { Avatar, Card, EmptyState, MultiCheck, Note, PageHeader, Pill, Query, StagePill } from '../../ui/index.jsx';
import { DecisionPill, FeedbackPill, NextAction } from './shared.jsx';

export function Compare({ params }) {
  const req = useApi('requirements.get', { id: params.id });
  return <Query q={req}>{(r) => <CompareView r={r} />}</Query>;
}

function CompareView({ r }) {
  const open = r.candidates.filter((c) => ['shortlisted', 'interview', 'offer', 'hired'].includes(c.stage));
  const [sel, setSel] = useState(open.slice(0, 4).map((c) => c.applicationId));
  const ids = sel.slice(0, 4);
  const q = useApi(ids.length >= 2 ? 'dossier.compare' : null, { applicationIds: ids });
  return <div class="stack-lg">
    <PageHeader back={{ to: `/company/recruitment/${r.id}`, label: r.title }} eyebrow={r.ref} title="Compare candidates"
      subtitle="Side-by-side view of approved dossiers. Only information each candidate has consented to share is shown." />
    <Card title="Candidates" subtitle="Choose 2 to 4 candidates.">
      <MultiCheck options={open.map((c) => ({ value: c.applicationId, label: c.displayName }))} value={sel} onChange={(v) => setSel(v.slice(-4))} />
    </Card>
    {ids.length < 2 ? <EmptyState title="Select at least two candidates">Comparison needs two to four shortlisted candidates.</EmptyState>
      : <Query q={q}>{(ds) => <Card pad={false}>
        <div class="table-wrap">
          <table class="table co-compare">
            <thead><tr><th scope="col" class="co-compare-label">Field</th>{ds.map((d) => <th key={d.applicationId} scope="col">
              <Link to={`/company/recruitment/${r.id}/candidates/${d.applicationId}`} class="co-compare-head">
                <Avatar name={d.displayName} size={32} locked={!d.identityReleased} tone={d.identityReleased ? 'gold' : 'muted'} />
                <span class="co-stack-text"><span>{d.displayName}</span><span class="cell-sub">{d.ref}</span></span>
              </Link>
            </th>)}</tr></thead>
            <tbody>
              <Row label="Stage" ds={ds} render={(d) => <span class="stack-sm co-stage-cell"><StagePill stage={d.stage} size="sm" />{d.stage === 'shortlisted' && <DecisionPill decision={d.candidateDecision} />}</span>} />
              <Row label="Headline" ds={ds} render={(d) => d.profile?.headline} field="profile" />
              <Row label="Experience" ds={ds} render={(d) => d.profile && plural(d.profile.experienceYears, 'year')} field="profile" />
              <Row label="Location" ds={ds} render={(d) => d.profile?.city} field="profile" />
              <Row label="Skills" ds={ds} render={(d) => d.profile && <span class="row-sm">{d.profile.skills.map((s) => <span key={s} class="tag">{s}</span>)}</span>} field="profile" />
              <Row label="Screening" ds={ds} render={(d) => d.screening && <Pill tone={d.screening.outcome === 'pass' ? 'success' : 'warning'} size="sm">{d.screening.outcomeLabel}</Pill>} />
              <Row label="Assessments" ds={ds} field="assessments" render={(d) => d.assessments && (d.assessments.length
                ? <ul class="co-compare-list">{d.assessments.map((a) => <li key={a.id}>{a.name}: <span class="score">{a.score}/{a.maxScore}</span></li>)}</ul>
                : d.assessmentWaiver ? <span class="small">Waived — {d.assessmentWaiver.reason}</span> : <span class="muted">None</span>)} />
              <Row label="Notice period" ds={ds} field="noticePeriod" render={(d) => d.noticePeriodDays != null && `${d.noticePeriodDays} days`} />
              <Row label="Expected CTC" ds={ds} field="salary" render={(d) => d.salary && formatLPA(d.salary.expectedCtc)} />
              <Row label="Current employer" ds={ds} field="currentEmployer" render={(d) => d.currentEmployer} />
              <Row label="Recruiter recommendation" ds={ds} render={(d) => d.recommendation && <span class="small">{d.recommendation.text}</span>} />
              <Row label="Your feedback" ds={ds} render={(d) => d.clientFeedback.length > 0 && <FeedbackPill feedback={d.clientFeedback[d.clientFeedback.length - 1]} />} />
              <Row label="Next step" ds={ds} render={(d) => <NextAction action={d.nextAction} compact />} />
            </tbody>
          </table>
        </div>
      </Card>}</Query>}
    <Note kind="info" title="No automated ranking">TALHEX does not score or rank candidates against each other, and Tali (AI) never assesses suitability. Recruiter recommendations are written by people; the hiring decision is yours.</Note>
  </div>;
}

function Row({ label, ds, render, field }) {
  return <tr>
    <th scope="row" class="co-compare-label">{label}</th>
    {ds.map((d) => {
      const v = render(d);
      const red = field && d.redactions.find((x) => x.field === field);
      return <td key={d.applicationId}>{v || v === 0 ? v : red ? <span class="redacted"><Lock size={12} aria-hidden="true" />{red.reasonText}</span> : <span class="muted">—</span>}</td>;
    })}
  </tr>;
}
