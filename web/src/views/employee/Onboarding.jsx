// Employee portal — onboarding checklist. Tasks are owned by the employee, the company or TALHEX HR;
// each party can complete only its own tasks (enforced by onboarding.updateTask).
import { useState } from 'preact/hooks';
import { Building2, Check, CheckCircle2, Circle, ShieldCheck, Upload, UserRound } from 'lucide-preact';
import { formatDate } from '../../../../core/format.js';
import { localDate } from '../../../../core/sla.js';
import { navigate } from '../../lib/router.jsx';
import { act, useApi } from '../../lib/store.js';
import { Button, Card, cx, PageHeader, Pill, Progress, Query } from '../../ui/index.jsx';

const LINKS = {
  Profile: { label: 'Open profile', to: '/employee/profile' },
  Documents: { label: 'Upload', to: '/employee/documents?upload=identity', icon: Upload },
  Payroll: { label: 'Upload', to: '/employee/documents?upload=bank', icon: Upload },
  Policies: { label: 'Read policy', to: '/employee/documents' },
};

function TaskRow({ t, mine, today }) {
  const [busy, setBusy] = useState(false);
  const done = t.status === 'done';
  const overdue = !done && t.dueDate < today;
  const set = async (status) => { setBusy(true); await act('onboarding.updateTask', { taskId: t.id, status }, { success: status === 'done' ? `Done: ${t.title}` : 'Marked as not done' }); setBusy(false); };
  const link = mine && !done && LINKS[t.category];
  return <li class={cx('em-task', done && 'is-done')}>
    <span class="em-task-icon" aria-hidden="true">{done ? <CheckCircle2 size={20} /> : <Circle size={20} />}</span>
    <div class="grow">
      <div class="em-task-title">{t.title}</div>
      <div class="small muted">{t.category}{done ? ` · completed ${formatDate(t.completedAt)}` : ` · due ${formatDate(t.dueDate)}`}{t.restricted && ' · restricted'}</div>
    </div>
    {overdue && <Pill tone="warning" size="sm">Overdue</Pill>}
    {!mine && <Pill tone={done ? 'success' : 'neutral'} size="sm">{done ? 'Done' : 'Pending'}</Pill>}
    {mine && <div class="row-sm em-task-actions">
      {link && <Button variant="ghost" size="sm" icon={link.icon} onClick={() => navigate(link.to)}>{link.label}</Button>}
      {done ? <Button variant="ghost" size="sm" loading={busy} onClick={() => set('pending')}>Undo</Button>
        : <Button variant="secondary" size="sm" icon={Check} loading={busy} onClick={() => set('done')}>Mark as done</Button>}
    </div>}
  </li>;
}

export function EmployeeOnboarding({ me }) {
  const q = useApi('onboarding.tasks');
  const today = localDate(me.flags?.now || new Date().toISOString());
  const company = me.active.companyName || 'Your company';
  return <Query q={q}>{(tasks) => {
    const groups = [
      { owner: 'employee', title: 'Your tasks', icon: UserRound, hint: 'Complete these before or on your first day.' },
      { owner: 'company', title: `${company} tasks`, icon: Building2, hint: 'Your employer prepares your equipment, access and induction.' },
      { owner: 'talhex', title: 'TALHEX HR tasks', icon: ShieldCheck, hint: 'Letters and document verification handled by TALHEX.' },
    ];
    const done = tasks.filter((t) => t.status === 'done').length;
    const mine = tasks.filter((t) => t.owner === 'employee');
    return <>
      <PageHeader eyebrow="Employee portal" title="Onboarding" subtitle="Everything that needs to happen for a smooth start — and who is responsible for each step." />
      <div class="card mb-16"><div class="card-body em-ob-summary">
        <Progress value={done} max={tasks.length || 1} label={`${done} of ${tasks.length} tasks complete`} tone={done === tasks.length ? 'success' : 'plum'} />
        <p class="small muted">{mine.filter((t) => t.status !== 'done').length ? `${mine.filter((t) => t.status !== 'done').length} of your tasks still to do.` : 'All of your own tasks are complete.'}</p>
      </div></div>
      <div class="stack">
        {groups.map((g) => {
          const list = tasks.filter((t) => t.owner === g.owner).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
          if (!list.length) return null;
          return <Card key={g.owner} title={g.title} subtitle={g.hint} icon={g.icon} actions={<span class="small muted">{list.filter((t) => t.status === 'done').length}/{list.length} done</span>}>
            <ul class="list-plain em-tasks">{list.map((t) => <TaskRow key={t.id} t={t} mine={g.owner === 'employee'} today={today} />)}</ul>
          </Card>;
        })}
      </div>
      <p class="small muted mt-16"><ShieldCheck size={13} aria-hidden="true" class="tl-inline-icon" /> Identity and bank documents are marked restricted and verified by TALHEX HR.</p>
    </>;
  }}</Query>;
}
