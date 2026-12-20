import { useEffect, useState } from 'preact/hooks';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Lock, UserCheck } from 'lucide-preact';
import { formatShortDate } from '../../../../core/format.js';
import { Link } from '../../lib/router.jsx';
import { act, useApi } from '../../lib/store.js';
import { Avatar, Card, cx, EmptyState, MetricCard, Note, PageHeader, Pill, Progress, Query, Tabs } from '../../ui/index.jsx';
import { EMPLOYEE_STATUS, isoDate, protoNow } from './shared.jsx';

const OWNERS = [
  ['company', 'Your team', 'You can tick these off here.'],
  ['employee', 'Employee', 'Completed by the new joiner in their portal.'],
  ['talhex', 'TALHEX HR', 'Letters, verification and restricted documents.'],
];

export function Onboarding({ me }) {
  const q = useApi('onboarding.tasks');
  const [tab, setTab] = useState('open');
  const today = isoDate(protoNow(me));
  return <div class="stack-lg">
    <PageHeader title="Onboarding" subtitle="Joining checklists for new employees. Your team completes company tasks here; employees and TALHEX HR complete theirs in their own workspaces." />
    <Query q={q}>{(rows) => {
      const open = rows.filter((r) => r.tasks.some((t) => t.status !== 'done'));
      const done = rows.filter((r) => r.tasks.every((t) => t.status === 'done'));
      const mine = open.flatMap((r) => r.tasks.filter((t) => t.owner === 'company' && t.status !== 'done'));
      const overdue = mine.filter((t) => t.dueDate < today);
      const list = tab === 'open' ? open : done;
      return <>
        <div class="grid cols-3">
          <MetricCard label="Onboarding in progress" value={open.length} icon={UserCheck} hint={`${done.length} completed`} />
          <MetricCard label="Tasks for your team" value={mine.length} icon={ClipboardCheck} tone={mine.length ? 'plum' : undefined} hint="Laptop, access, buddy and induction" />
          <MetricCard label="Overdue" value={overdue.length} icon={AlertTriangle} tone={overdue.length ? 'warning' : undefined} hint={overdue.length ? 'Past their due date' : 'Nothing overdue'} />
        </div>
        <Tabs value={tab} onChange={setTab} tabs={[{ id: 'open', label: 'In progress', count: open.length }, { id: 'done', label: 'Completed', count: done.length }]} />
        {list.length ? list.map((r) => <Joiner key={r.employment.id} r={r} today={today} />)
          : <EmptyState icon={ClipboardCheck} title={tab === 'open' ? 'No one is onboarding right now' : 'No completed onboarding yet'}>Checklists are created automatically when you confirm a hire.</EmptyState>}
      </>;
    }}</Query>
    <Note kind="privacy">Identity and bank documents are collected and verified by TALHEX HR in a restricted area. You can see that the step is complete — not the documents themselves.</Note>
  </div>;
}

function Joiner({ r, today }) {
  const e = r.employment;
  const doneCount = r.tasks.filter((t) => t.status === 'done').length;
  const st = EMPLOYEE_STATUS[e.status] || { label: e.status, tone: 'neutral' };
  return <Card>
    <div class="co-joiner-head">
      <Avatar name={e.name} />
      <div class="grow">
        <Link class="cell-title" to={`/company/employees/${e.id}`}>{e.name}</Link>
        <div class="cell-sub">{e.title}{e.department ? ` · ${e.department}` : ''} · {e.status === 'pending_start' ? 'Joins' : 'Joined'} {formatShortDate(e.startDate)}</div>
      </div>
      <Pill tone={st.tone} size="sm">{st.label}</Pill>
      <div class="co-joiner-progress"><Progress value={doneCount} max={r.tasks.length} label={`${doneCount} of ${r.tasks.length} done`} tone={doneCount === r.tasks.length ? 'success' : 'plum'} /></div>
    </div>
    <div class="co-owner-cols">
      {OWNERS.map(([owner, label, hint]) => {
        const tasks = r.tasks.filter((t) => t.owner === owner);
        if (!tasks.length) return null;
        return <div key={owner} class="co-owner-col">
          <div class="co-label">{label}</div>
          <div class="xsmall muted">{hint}</div>
          <ul class="co-task-list">{tasks.map((t) => <Task key={t.id} t={t} today={today} editable={owner === 'company'} />)}</ul>
        </div>;
      })}
    </div>
  </Card>;
}

function Task({ t, today, editable }) {
  const [optimistic, setOptimistic] = useState(null); // reflect the click immediately; the refetch confirms it
  const done = optimistic ?? t.status === 'done';
  const overdue = !done && t.dueDate < today;
  const toggle = async () => {
    const next = !done;
    setOptimistic(next);
    const r = await act('onboarding.updateTask', { taskId: t.id, status: next ? 'done' : 'pending' }, { success: next ? 'Task completed.' : 'Task reopened.' });
    if (!r) setOptimistic(null);
  };
  useEffect(() => { if (optimistic !== null && (t.status === 'done') === optimistic) setOptimistic(null); }, [t.status, optimistic]);
  const body = <>
    <span class="co-task-title">{t.title.replace(' (restricted)', '')}{t.restricted && <Lock size={12} aria-label="Restricted" class="co-inline-icon co-trail" />}</span>
    <span class={cx('xsmall', overdue ? 'co-overdue' : 'muted')}>{done ? 'Done' : `${overdue ? 'Overdue · ' : 'Due '}${formatShortDate(t.dueDate)}`}</span>
  </>;
  return <li class={cx('co-otask', done && 'is-done')}>
    {editable
      ? <label class="co-check-label"><input type="checkbox" checked={done} disabled={optimistic !== null} onChange={toggle} />{body}</label>
      : <div class="co-check-label">{done ? <CheckCircle2 size={16} class="co-check-icon is-done" aria-label="Done" /> : <span class="co-check-icon" aria-label="Pending" />}{body}</div>}
  </li>;
}
