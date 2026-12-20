import { useState } from 'preact/hooks';
import { Bot, LifeBuoy, Lock, MessageSquarePlus, Send, ShieldAlert } from 'lucide-preact';
import { formatDateTime, relativeTime } from '../../../../core/format.js';
import { TICKET_CATEGORIES } from '../../../../core/workflow.js';
import { navigate } from '../../lib/router.jsx';
import { act, openSupport, useApi } from '../../lib/store.js';
import { Avatar, Banner, Button, Card, cx, EmptyState, Field, Input, KV, Modal, Note, PageHeader, Pill, Query, Select, Table, Tabs, Textarea } from '../../ui/index.jsx';
import { isAdmin, TICKET_STATUS } from './shared.jsx';

const SENSITIVE = ['grievance', 'data_request'];
const CLIENT_CATEGORIES = Object.entries(TICKET_CATEGORIES).filter(([k]) => k !== 'data_request');

export function Helpdesk({ me, query }) {
  const q = useApi('tickets.list');
  const [open, setOpen] = useState(false);
  const tab = query.tab === 'resolved' ? 'resolved' : 'open';
  return <div class="stack-lg">
    <PageHeader title="HR helpdesk" subtitle="Ask TALHEX HR anything — policies, documents, recruitment or platform help. Real people reply, usually within one business day."
      actions={<><Button variant="secondary" icon={Bot} onClick={() => openSupport('tali')}>Ask Tali</Button><Button icon={MessageSquarePlus} onClick={() => setOpen(true)}>New request</Button></>} />
    <Query q={q}>{(rows) => {
      const active = rows.filter((t) => t.status !== 'resolved');
      const resolved = rows.filter((t) => t.status === 'resolved');
      const waiting = active.filter((t) => t.status === 'awaiting_requester');
      return <>
        {waiting.length > 0 && <Banner tone="warning" title={`${waiting.length} request${waiting.length === 1 ? ' is' : 's are'} waiting for your reply`}>TALHEX HR asked a follow-up question. Open the request to respond.</Banner>}
        <Card pad={false}>
          <div class="co-tabs-pad"><Tabs value={tab} onChange={(t) => navigate(`/company/helpdesk${t === 'resolved' ? '?tab=resolved' : ''}`, { replace: true, keepScroll: true })}
            tabs={[{ id: 'open', label: 'Open', count: active.length }, { id: 'resolved', label: 'Resolved', count: resolved.length }]} /></div>
          <Table rows={tab === 'open' ? active : resolved} rowHref={(t) => `/company/helpdesk/${t.id}`} initialSort={{ key: 'updatedAt', dir: 'desc' }}
            empty={<EmptyState icon={LifeBuoy} title={tab === 'open' ? 'No open requests' : 'Nothing resolved yet'}>{tab === 'open' ? 'Raise a request and TALHEX HR will pick it up.' : ''}</EmptyState>}
            columns={[
              { key: 'subject', label: 'Request', sort: true, render: (t) => <><div class="cell-title">{t.confidential && <Lock size={13} class="co-inline-icon" aria-label="Confidential" />}{t.subject}</div><div class="cell-sub">{t.ref} · {t.categoryLabel}</div></> },
              { key: 'status', label: 'Status', sort: true, render: (t) => <Pill tone={TICKET_STATUS[t.status]?.tone} size="sm">{TICKET_STATUS[t.status]?.label || t.status}</Pill> },
              isAdmin(me) && { key: 'requesterName', label: 'Raised by', sort: true },
              { key: 'ownerName', label: 'TALHEX owner' },
              { key: 'updatedAt', label: 'Last update', sort: true, render: (t) => <span class="small nowrap">{relativeTime(t.updatedAt)}</span> },
            ].filter(Boolean)} />
        </Card>
      </>;
    }}</Query>
    <Note kind="privacy">{isAdmin(me) ? 'You can see requests raised by your company’s admins, hiring managers and finance users. Employee requests are private between the employee and TALHEX HR.' : 'Only you and TALHEX HR can see your requests.'} Sensitive topics are marked confidential and handled by a senior HR manager.</Note>
    <NewTicketModal open={open} onClose={() => setOpen(false)} />
  </div>;
}

function NewTicketModal({ open, onClose }) {
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('general');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const close = () => { setSubject(''); setMessage(''); setCategory('general'); setErr(null); onClose(); };
  const submit = async (e) => {
    e?.preventDefault();
    if (subject.trim().length < 4) return setErr({ subject: 'Add a short subject.' });
    if (message.trim().length < 10) return setErr({ message: 'Describe what you need in a sentence or two.' });
    setBusy(true);
    const t = await act('tickets.create', { subject: subject.trim(), category, message: message.trim() }, { success: (x) => `${x.ref} created — TALHEX HR has been notified.` });
    setBusy(false);
    if (t) { close(); navigate(`/company/helpdesk/${t.id}`); }
  };
  return <Modal open={open} onClose={close} title="New HR request" description="Goes to your TALHEX HR manager."
    footer={<><Button variant="ghost" onClick={close}>Cancel</Button><Button icon={Send} loading={busy} onClick={submit}>Send request</Button></>}>
    <form class="stack" onSubmit={submit}>
      <Field label="Subject" required error={err?.subject}><Input value={subject} maxLength={120} onInput={(e) => setSubject(e.currentTarget.value)} placeholder="e.g. Updated probation clause for new offers" /></Field>
      <Field label="Topic"><Select value={category} onChange={(e) => setCategory(e.currentTarget.value)} options={CLIENT_CATEGORIES} /></Field>
      {SENSITIVE.includes(category) && <Banner tone="info" icon={ShieldAlert} title="Handled confidentially">This request will be marked confidential and high priority. Only you and the assigned senior HR manager can read it.</Banner>}
      <Field label="Message" required error={err?.message}><Textarea rows={5} value={message} onInput={(e) => setMessage(e.currentTarget.value)} placeholder="What do you need help with?" /></Field>
      <p class="xsmall muted">Please don’t include bank details or identity numbers — TALHEX HR will share a restricted upload link if they need documents.</p>
    </form>
  </Modal>;
}

export function TicketDetail({ me, params }) {
  const q = useApi('tickets.get', { id: params.id });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return <Query q={q}>{(t) => {
    const st = TICKET_STATUS[t.status] || { label: t.status, tone: 'neutral' };
    const mine = t.requesterName === me.user.name;
    const send = async (e) => {
      e?.preventDefault();
      if (!text.trim()) return;
      setBusy(true);
      const r = await act('tickets.reply', { id: t.id, message: text.trim() }, { success: t.status === 'resolved' ? 'Reply sent — the request has been reopened.' : 'Reply sent.' });
      setBusy(false);
      if (r) setText('');
    };
    return <div class="stack-lg">
      <PageHeader eyebrow={`${t.ref} · ${t.categoryLabel}`} title={t.subject} back={{ to: '/company/helpdesk', label: 'HR helpdesk' }}
        meta={<div class="row-sm"><Pill tone={st.tone}>{st.label}</Pill>{t.confidential && <Pill tone="plum" icon={Lock}>Confidential</Pill>}{t.priority === 'high' && <Pill tone="warning">High priority</Pill>}</div>} />
      <div class="split wide-side">
        <div class="stack">
          <Card title="Conversation">
            <ol class="co-thread">
              {t.messages.map((m) => <li key={m.id} class={cx('co-msg', m.from === 'talhex' ? 'is-talhex' : 'is-requester')}>
                <Avatar name={m.byName} size={32} tone={m.from === 'talhex' ? 'plum' : 'muted'} />
                <div class="co-msg-body">
                  <div class="co-msg-head"><strong class="small">{m.byName}</strong>{m.from === 'talhex' && <Pill tone="plum" size="sm" icon={false}>TALHEX HR</Pill>}<span class="xsmall muted">{formatDateTime(m.at)}</span></div>
                  <div class="co-msg-text">{m.text}</div>
                </div>
              </li>)}
            </ol>
            <form class="co-reply" onSubmit={send}>
              <Field label={t.status === 'resolved' ? 'Reply to reopen this request' : 'Reply'}><Textarea rows={3} value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Write a reply to TALHEX HR" /></Field>
              <div class="row-between"><span class="xsmall muted">Replies notify {t.ownerName}.</span><Button type="submit" icon={Send} loading={busy} disabled={!text.trim()}>Send reply</Button></div>
            </form>
          </Card>
        </div>
        <div class="stack">
          <Card title="Details">
            <KV cols={1} items={[
              ['Raised by', mine ? `${t.requesterName} (you)` : t.requesterName],
              ['TALHEX owner', t.ownerName],
              ['Opened', formatDateTime(t.createdAt)],
              ['Last update', relativeTime(t.updatedAt)],
              t.escalatedFromTali && ['Source', 'Escalated from Tali'],
            ].filter(Boolean)} />
          </Card>
          <Note>Status changes are made by TALHEX HR. If your question is answered, they will mark it resolved — reply any time to reopen it.</Note>
        </div>
      </div>
    </div>;
  }}</Query>;
}
