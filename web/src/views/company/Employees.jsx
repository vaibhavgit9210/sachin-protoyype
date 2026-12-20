import { useState } from 'preact/hooks';
import { BriefcaseBusiness, Lock, Search, Users } from 'lucide-preact';
import { formatDate } from '../../../../core/format.js';
import { Link } from '../../lib/router.jsx';
import { useApi } from '../../lib/store.js';
import { Avatar, Card, DocActions, EmptyState, FileIcon, Input, KV, Note, PageHeader, Pill, Progress, Query, Select, Table } from '../../ui/index.jsx';
import { EMPLOYEE_STATUS, LEAVE_STATUS } from './shared.jsx';

export function EmployeeList({ me }) {
  const q = useApi('employees.list');
  const [text, setText] = useState('');
  const [dept, setDept] = useState('');
  const finance = me.active.role === 'finance';
  return <div class="stack-lg">
    <PageHeader title="Employees" subtitle={me.active.role === 'hiring_manager' ? 'People who report to you.' : 'Everyone on your managed HR record — imported employees and TALHEX hires on one record.'} />
    <Query q={q}>{(rows) => {
      const depts = [...new Set(rows.map((r) => r.department).filter(Boolean))].sort();
      const t = text.trim().toLowerCase();
      const shown = rows.filter((r) => (!dept || r.department === dept) && (!t || `${r.name} ${r.title} ${r.employeeCode} ${r.email || ''}`.toLowerCase().includes(t)));
      return <Card pad={false}>
        <div class="co-toolbar">
          <label class="co-search"><Search size={16} aria-hidden="true" /><span class="sr-only">Search employees</span><Input value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Search name, title or code" /></label>
          <Select value={dept} onChange={(e) => setDept(e.currentTarget.value)} options={depts} placeholder="All departments" aria-label="Department" class="co-filter" />
          <span class="small muted">{shown.length} of {rows.length}</span>
        </div>
        <Table rows={shown} rowHref={(r) => `/company/employees/${r.id}`} initialSort={{ key: 'name', dir: 'asc' }}
          empty={<EmptyState icon={Users} title="No employees found">{rows.length ? 'Try a different search.' : 'Employees appear here once TALHEX confirms a hire or imports your existing team.'}</EmptyState>}
          columns={[
            { key: 'name', label: 'Employee', sort: true, render: (r) => <span class="person-cell"><Avatar name={r.name} size={32} /><span class="co-person-text"><span class="cell-title">{r.name}</span><span class="cell-sub">{r.employeeCode}</span></span></span> },
            { key: 'title', label: 'Role', sort: true, render: (r) => <span class="co-pos"><span>{r.title}</span><span class="cell-sub">{r.department}</span></span> },
            !finance && { key: 'managerName', label: 'Manager', sort: true, render: (r) => r.managerName || <span class="muted">—</span> },
            !finance && { key: 'location', label: 'Location', render: (r) => <span class="small">{r.location}{r.workModel ? ` · ${r.workModel}` : ''}</span> },
            { key: 'startDate', label: 'Start date', sort: true, render: (r) => <span class="nowrap">{formatDate(r.startDate)}</span> },
            { key: 'status', label: 'Status', sort: true, render: (r) => <Pill tone={EMPLOYEE_STATUS[r.status]?.tone} size="sm">{EMPLOYEE_STATUS[r.status]?.label || r.status}</Pill> },
            !finance && { key: 'onboarding', label: 'Onboarding', render: (r) => r.onboarding ? <span class="co-mini-progress"><Progress value={r.onboarding.done} max={r.onboarding.total} /><span class="xsmall muted">{r.onboarding.done}/{r.onboarding.total}</span></span> : <span class="muted small">—</span> },
          ].filter(Boolean)} />
      </Card>;
    }}</Query>
    {finance && <Note kind="privacy">Finance sees a reduced employee list (no contact details, managers or HR files).</Note>}
  </div>;
}

export function EmployeeDetail({ params, me }) {
  const q = useApi('employees.get', { employmentId: params.id });
  return <Query q={q}>{(e) => {
    const done = e.tasks.filter((t) => t.status === 'done').length;
    return <div class="stack-lg">
      <PageHeader back={{ to: '/company/employees', label: 'Employees' }} eyebrow={e.employeeCode}
        title={<span class="co-dossier-title"><Avatar name={e.name} size={44} />{e.name}</span>}
        meta={<><Pill tone={EMPLOYEE_STATUS[e.status]?.tone}>{EMPLOYEE_STATUS[e.status]?.label || e.status}</Pill><span class="small muted">{e.title} · {e.department}</span></>} />
      <div class="split">
        <div class="stack-lg">
          <Card title="Employment">
            <KV cols={3} items={[
              ['Role', e.title], ['Department', e.department], ['Manager', e.managerName || '—'],
              ['Start date', formatDate(e.startDate)], ['Location', e.location ? `${e.location}${e.workModel ? ` · ${e.workModel}` : ''}` : '—'], ['Record source', e.source || '—'],
              e.email && ['Work email', e.email], e.phone && ['Phone', e.phone],
            ]} />
            {e.recruitment && <p class="small mt-16"><BriefcaseBusiness size={14} aria-hidden="true" class="co-inline-icon" /> Hired through TALHEX recruitment ({e.recruitment.ref}). <Link to={`/company/recruitment/${e.recruitment.requirementId}/candidates/${e.recruitment.applicationId}`}>View hiring dossier</Link></p>}
          </Card>
          {e.tasks.length > 0 && <Card title="Onboarding" subtitle={`${done} of ${e.tasks.length} tasks complete`}>
            <Progress value={done} max={e.tasks.length} />
            <ul class="co-task-list mt-16">{e.tasks.map((t) => <li key={t.id} class={t.status === 'done' ? 'is-done' : ''}>
              <span class="co-check" aria-hidden="true">{t.status === 'done' ? '✓' : ''}</span>
              <span class="grow co-stack-text"><span class="co-etask-title">{t.title.replace(' (restricted)', '')}{t.restricted && <Lock size={12} aria-label="Restricted" class="co-inline-icon co-trail" />}</span><span class="cell-sub">{t.category} · Owner: {t.owner === 'talhex' ? 'TALHEX HR' : t.owner === 'company' ? 'Company' : 'Employee'} · Due {formatDate(t.dueDate)}</span></span>
            </li>)}</ul>
          </Card>}
          {e.leaveRequests.length > 0 && <Card title="Leave requests" pad={false}>
            <Table rows={e.leaveRequests} columns={[
              { key: 'typeLabel', label: 'Type' },
              { key: 'dates', label: 'Dates', render: (l) => `${formatDate(l.from)} → ${formatDate(l.to)}` },
              { key: 'days', label: 'Days', align: 'center' },
              { key: 'status', label: 'Status', render: (l) => <Pill tone={LEAVE_STATUS[l.status]?.tone} size="sm">{LEAVE_STATUS[l.status]?.label}</Pill> },
            ]} />
          </Card>}
        </div>
        <div class="stack-lg">
          {e.leaveBalances.length > 0 && <Card title="Leave balances">
            <div class="stack-sm">{e.leaveBalances.map((b) => <div key={b.id}><Progress label={`${b.label}: ${b.total - b.used} of ${b.total} left`} value={b.total - b.used} max={b.total} tone="slate" /></div>)}</div>
          </Card>}
          <Card title="Documents" pad={false}>
            {e.documents.length ? <div class="list-rows">{e.documents.map((d) => <div key={d.id} class="list-row co-doc-row"><FileIcon name={d.filename} /><span class="co-stack-text"><span class="small strong">{d.title}</span><span class="cell-sub">v{d.version} · {formatDate(d.updatedAt)}</span></span><DocActions doc={d} /></div>)}</div>
              : <div class="card-body"><p class="small muted">No documents you can access.</p></div>}
          </Card>
          <Note kind="privacy">Identity documents and bank details are restricted to TALHEX HR and the employee. {me.active.role === 'hiring_manager' ? 'As a hiring manager you see employment documents only.' : ''}</Note>
        </div>
      </div>
    </div>;
  }}</Query>;
}
