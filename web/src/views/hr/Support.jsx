// Support inbox: tickets from clients, employees and talent (incl. Tali escalations). Humans answer; Tali never decides.
import { useEffect, useState } from 'preact/hooks';
import { Bot, Lock, MessageSquare, Send, StickyNote, UserCheck } from 'lucide-preact';
import { formatDateTime } from '../../../../core/format.js';
import { TICKET_CATEGORIES } from '../../../../core/workflow.js';
import { act, useApi } from '../../lib/store.js';
import {
  Banner, Button, Card, cx, EmptyState, Field, KV, Note, PageHeader, Pill, Query, Select, Table, Tabs, Textarea, Toggle,
} from '../../ui/index.jsx';
import { Count, FilterBar, FilterSelect, PRIORITY, roleLabel, SearchBox, TICKET_STATUS, useQueryFilters, When } from './shared.jsx';

const StatusPill = ({ s }) => <Pill size="sm" tone={TICKET_STATUS[s]?.tone}>{TICKET_STATUS[s]?.label || s}</Pill>;
const PriorityPill = ({ p }) => <Pill size="sm" tone={PRIORITY[p]?.tone} icon={false}>{PRIORITY[p]?.label || p}</Pill>;

/** Confidential tickets are handled by TALHEX HR managers (or the assigned owner). */
const canReadConfidential = (t, me) => !t.confidential || me.active.role === 'talhex_hr' || t.ownerUserId === me.user.id;

export function SupportList({ me, query }) {
  const f = useQueryFilters(query, ['status', 'q', 'priority', 'category', 'mine']);
  const tab = f.values.status || 'active';
  const q = useApi('tickets.list', {});
  return <div class="stack">
    <PageHeader title="Support inbox" subtitle="Requests from clients, employees and talent, including escalations from Tali. Tali only helps with routine questions — people answer and decide." />
    <Query q={q}>{(all) => {
      const term = f.values.q.trim().toLowerCase();
      const counts = Object.fromEntries(Object.keys(TICKET_STATUS).map((k) => [k, all.filter((t) => t.status === k).length]));
      const rows = all.filter((t) => (tab === 'all' ? true : tab === 'active' ? t.status !== 'resolved' : t.status === tab)
        && (!f.values.priority || t.priority === f.values.priority) && (!f.values.category || t.category === f.values.category)
        && (!f.values.mine || t.ownerUserId === me.user.id)
        && (!term || `${t.ref} ${t.subject} ${t.requesterName} ${t.companyName || ''}`.toLowerCase().includes(term)));
      return <>
        <Tabs value={tab} onChange={(v) => f.set('status', v === 'active' ? '' : v)} label="Ticket status" tabs={[
          { id: 'active', label: 'Active', count: all.length - counts.resolved },
          { id: 'open', label: 'New', count: counts.open },
          { id: 'in_progress', label: 'In progress', count: counts.in_progress },
          { id: 'awaiting_requester', label: 'Awaiting requester', count: counts.awaiting_requester },
          { id: 'resolved', label: 'Resolved', count: counts.resolved },
          { id: 'all', label: 'All' },
        ]} />
        <FilterBar active={!!(f.values.q || f.values.priority || f.values.category || f.values.mine)} onReset={() => { f.reset(); }}>
          <SearchBox value={f.values.q} onInput={(v) => f.set('q', v)} placeholder="Ref, subject, requester or client" label="Search tickets" />
          <FilterSelect label="Priority" value={f.values.priority} options={Object.entries(PRIORITY).map(([k, v]) => [k, v.label])} onChange={(v) => f.set('priority', v)} />
          <FilterSelect label="Category" value={f.values.category} options={Object.entries(TICKET_CATEGORIES)} onChange={(v) => f.set('category', v)} />
          <Toggle label="Assigned to me" checked={!!f.values.mine} onChange={(e) => f.set('mine', e.currentTarget.checked ? '1' : '')} />
          <Count n={rows.length} label={rows.length === 1 ? 'ticket' : 'tickets'} />
        </FilterBar>
        <Card pad={false}>
          <Table rowKey="id" rows={rows} rowHref={(t) => `/hr/support/${t.id}`} initialSort={{ key: 'updated', dir: 'desc' }}
            empty={<EmptyState icon={MessageSquare} title="Inbox zero">No tickets match these filters.</EmptyState>}
            columns={[
              { key: 'subject', label: 'Request', sort: (t) => t.ref, render: (t) => { const ok = canReadConfidential(t, me); return <span class="hr-cell-text">
                <span class="cell-title hr-ticket-title">{t.confidential && <Lock size={14} aria-label="Confidential" />}{ok ? t.subject : 'Confidential request'}</span>
                <span class="cell-sub">{t.ref} · {t.categoryLabel}{t.escalatedFromTali ? ' · via Tali' : ''}</span></span>; } },
              { key: 'requester', label: 'Requester', sort: (t) => t.requesterName, render: (t) => <span class="hr-cell-text"><span>{t.requesterName}</span><span class="cell-sub">{roleLabel(t.requesterRole)}{t.companyName ? ` · ${t.companyName}` : ''}</span></span> },
              { key: 'priority', label: 'Priority', sort: (t) => ({ high: 0, normal: 1, low: 2 }[t.priority] ?? 3), render: (t) => <PriorityPill p={t.priority} /> },
              { key: 'status', label: 'Status', sort: (t) => t.status, render: (t) => <StatusPill s={t.status} /> },
              { key: 'owner', label: 'Owner', sort: (t) => t.ownerName, render: (t) => <span class={cx('small', t.ownerUserId === me.user.id && 'strong')}>{t.ownerUserId === me.user.id ? 'You' : t.ownerName}</span> },
              { key: 'updated', label: 'Updated', sort: (t) => t.updatedAt, render: (t) => <When at={t.updatedAt} withTime /> },
            ]} />
        </Card>
      </>;
    }}</Query>
    <Note>Escalations from Tali arrive with the context the person chose to share (page and/or transcript). Confidential categories (grievances, personal-data requests) are shown only to TALHEX HR managers and the assigned owner.</Note>
  </div>;
}

export function SupportDetail({ params, me }) {
  const q = useApi('tickets.get', { id: params.id });
  const staff = useApi(me.active.role === 'talhex_hr' ? 'hr.recruiters' : null);
  const [text, setText] = useState('');
  const [internal, setInternal] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setText(''); setInternal(false); }, [params.id]);
  return <Query q={q}>{(t) => {
    if (!canReadConfidential(t, me)) {
      return <div class="stack"><PageHeader back={{ to: '/hr/support', label: 'Support inbox' }} title="Confidential request" meta={<span class="mono small">{t.ref}</span>} />
        <Banner tone="info" title="Handled by TALHEX HR" icon={Lock}>This {t.categoryLabel.toLowerCase()} is visible only to TALHEX HR managers and the assigned owner ({t.ownerName}).</Banner></div>;
    }
    const update = (patch, msg) => act('tickets.update', { id: t.id, ...patch }, { success: msg });
    const send = async () => {
      setBusy(true);
      const r = await act('tickets.reply', { id: t.id, message: text.trim(), internal }, { success: internal ? 'Internal note added.' : `Reply sent to ${t.requesterName}.` });
      setBusy(false);
      if (r) { setText(''); setInternal(false); }
    };
    const owners = [[me.user.id, `${me.user.name} (you)`], ...((staff.data || []).filter((s) => s.userId !== me.user.id).map((s) => [s.userId, `${s.name} · recruiter`]))];
    if (t.ownerUserId && !owners.some(([id]) => id === t.ownerUserId)) owners.push([t.ownerUserId, t.ownerName]);
    return <div class="stack">
      <PageHeader back={{ to: '/hr/support', label: 'Support inbox' }} title={t.subject} eyebrow={t.categoryLabel}
        meta={<><span class="mono small">{t.ref}</span><StatusPill s={t.status} /><PriorityPill p={t.priority} />{t.escalatedFromTali && <Pill size="sm" tone="slate" icon={Bot}>Escalated from Tali</Pill>}</>}
        actions={<>
          {t.ownerUserId !== me.user.id && <Button variant="secondary" icon={UserCheck} onClick={() => update({ ownerUserId: me.user.id }, 'Assigned to you.')}>Assign to me</Button>}
          {t.status !== 'resolved' ? <Button onClick={() => update({ status: 'resolved' }, `${t.ref} resolved. The requester was notified.`)}>Resolve</Button>
            : <Button variant="secondary" onClick={() => update({ status: 'open' }, `${t.ref} reopened.`)}>Reopen</Button>}
        </>} />
      {t.confidential && <Banner tone="warning" title="Confidential" icon={Lock}>Visible only to TALHEX HR managers, the assigned owner and the requester. Keep internal notes factual and minimal.</Banner>}
      <div class="split wide-side hr-split">
        <div class="stack">
          {t.sharedContext && <Card title="Context shared from Tali" icon={Bot} subtitle={t.sharedContext.sharedWithConsent ? 'The requester chose to share this conversation.' : 'The requester did not share the Tali transcript.'}>
            <KV cols={2} items={[['Page', t.sharedContext.page ? <span class="mono small">{t.sharedContext.page}</span> : 'Not shared'], ['Shared', formatDateTime(t.sharedContext.at)]]} />
            {t.sharedContext.transcript?.length > 0 && <ol class="hr-transcript">{t.sharedContext.transcript.map((m, i) => <li key={i} class={m.from === 'tali' ? 'is-tali' : 'is-user'}><strong>{m.from === 'tali' ? 'Tali' : t.requesterName}</strong><span>{m.text}</span></li>)}</ol>}
          </Card>}
          <Card title="Conversation" icon={MessageSquare}>
            <ol class="hr-thread">{t.messages.map((m) => <li key={m.id} class={cx('hr-msg', m.from === 'talhex' ? 'is-staff' : 'is-requester', m.internal && 'is-internal')}>
              <div class="hr-msg-head"><strong>{m.byName}</strong>{m.internal && <Pill size="sm" tone="warning" icon={StickyNote}>Internal note</Pill>}<span class="muted xsmall">{formatDateTime(m.at)}</span></div>
              <p class="hr-msg-body">{m.text}</p>
            </li>)}</ol>
            <div class="hr-reply">
              <Field label={internal ? 'Internal note (TALHEX only)' : `Reply to ${t.requesterName}`}>
                <Textarea rows={4} value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder={internal ? 'Visible only to TALHEX staff.' : 'Write a clear, human reply. The requester is notified.'} />
              </Field>
              <div class="row-between">
                <Toggle label="Internal note" hint="Not visible to the requester" checked={internal} onChange={(e) => setInternal(e.currentTarget.checked)} />
                <Button icon={internal ? StickyNote : Send} onClick={send} loading={busy} disabled={!text.trim()}>{internal ? 'Add note' : 'Send reply'}</Button>
              </div>
            </div>
          </Card>
        </div>
        <div class="stack">
          <Card title="Details">
            <KV cols={1} items={[
              ['Requester', `${t.requesterName} · ${roleLabel(t.requesterRole)}`], ['Client', t.companyName || 'Talent (no client)'], ['Category', t.categoryLabel],
              ['Created', formatDateTime(t.createdAt)], ['Last update', formatDateTime(t.updatedAt)],
            ]} />
          </Card>
          <Card title="Triage">
            <div class="stack-sm">
              <Field label="Status"><Select value={t.status} options={Object.entries(TICKET_STATUS).map(([k, v]) => [k, v.label])} onChange={(e) => update({ status: e.currentTarget.value }, 'Status updated.')} /></Field>
              <Field label="Priority"><Select value={t.priority} options={Object.entries(PRIORITY).map(([k, v]) => [k, v.label])} onChange={(e) => update({ priority: e.currentTarget.value }, 'Priority updated.')} /></Field>
              <Field label="Owner"><Select value={t.ownerUserId || ''} placeholder="Unassigned" options={owners} onChange={(e) => update({ ownerUserId: e.currentTarget.value }, 'Owner updated.')} /></Field>
            </div>
          </Card>
          <Note>Replying publicly moves a new ticket to “In progress”. Status, priority and owner changes are written to the audit log.</Note>
        </div>
      </div>
    </div>;
  }}</Query>;
}
