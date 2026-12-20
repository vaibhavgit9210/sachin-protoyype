// Talent portal — open roles. Listings are anonymised (no company) and opt-in per role by TALHEX.
import { useState } from 'preact/hooks';
import { ArrowRight, Briefcase, CheckCircle2, EyeOff, Hand } from 'lucide-preact';
import { formatDate } from '../../../../core/format.js';
import { navigate } from '../../lib/router.jsx';
import { act, ask, useApi } from '../../lib/store.js';
import { Button, ChevronLink, EmptyState, Hint, PageHeader, Pill, Query } from '../../ui/index.jsx';
import { RoleFacts } from './shared.jsx';

export function TalentRoles() {
  const roles = useApi('public.openRoles');
  const mine = useApi('talent.applications');
  const [busy, setBusy] = useState(null);
  const interested = async (r) => {
    const ok = await ask({ title: `Express interest in “${r.title}”?`, message: 'Your TALHEX recruiter will review your profile against this role. The company name stays confidential until you are shortlisted, and nothing about you is shared without your consent.', confirmLabel: 'Express interest' });
    if (!ok) return;
    setBusy(r.id);
    const app = await act('talent.expressInterest', { requirementId: r.id }, { success: 'Interest recorded — next, confirm what you’re happy to share' });
    setBusy(null);
    if (app) navigate(`/talent-portal/applications/${app.id}`);
  };
  return <>
    <PageHeader eyebrow="Talent portal" title="Open roles" subtitle="Roles TALHEX is recruiting for that clients have agreed to list. Company names are confidential until shortlist." />
    <Query q={roles}>{(list) => {
      const applied = new Map((mine.data || []).filter((a) => a.listedRoleId && !a.terminal).map((a) => [a.listedRoleId, a]));
      if (!list.length) return <div class="card"><EmptyState icon={Briefcase} title="No open roles right now">Recruiters also match profiles to unlisted roles — keep your profile up to date.</EmptyState></div>;
      return <div class="tl-roles">
        {list.map((r) => {
          const a = applied.get(r.id);
          return <article key={r.id} class="tl-role">
            <div class="tl-role-head">
              <div><h2 class="tl-role-name">{r.title}</h2><p class="muted small"><EyeOff size={13} aria-hidden="true" class="tl-inline-icon" /> {r.industry} · company confidential</p></div>
              {a && <Pill tone="success" size="sm" icon={CheckCircle2}>You’re in process</Pill>}
            </div>
            <RoleFacts summary={r} />
            <div class="tl-role-foot">
              <span class="small muted">Listed {formatDate(r.postedAt)}</span>
              {a ? <ChevronLink to={`/talent-portal/applications/${a.id}`}>View your application</ChevronLink>
                : <Button size="sm" icon={Hand} iconRight={ArrowRight} loading={busy === r.id} onClick={() => interested(r)}>I’m interested</Button>}
            </div>
          </article>;
        })}
      </div>;
    }}</Query>
    <div class="mt-16"><Hint>Blocked a company in Privacy &amp; consent? TALHEX will never put you forward to it — roles at that company won’t accept your interest.</Hint></div>
  </>;
}
