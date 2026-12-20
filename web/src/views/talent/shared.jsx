// Components shared by the talent and employee portals (both owned by this area).
import { useState } from 'preact/hooks';
import { Check, ChevronRight, Lock, MessageSquare, Plus, Send, ShieldCheck } from 'lucide-preact';
import { formatDateTime, relativeTime } from '../../../../core/format.js';
import { fromBase64 } from '../../../../core/util.js';
import { TICKET_CATEGORIES, WORK_MODELS } from '../../../../core/workflow.js';
import { Link, navigate } from '../../lib/router.jsx';
import { act, toast, useApi } from '../../lib/store.js';
import { Avatar, Button, cx, EmptyState, ErrorState, Field, Input, Loading, Modal, PageHeader, Pill, Select, Textarea } from '../../ui/index.jsx';

export const firstName = (name = '') => String(name).replace(/^(Dr|Mr|Ms|Mrs)\.?\s+/i, '').split(' ')[0];

/** Save a `{ filename, mime, base64 }` payload (e.g. talent.exportData) as a browser download. */
export function saveFile(file) {
  const blob = new Blob([fromBase64(file.base64)], { type: file.mime || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = file.filename || 'download';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Save plain text (e.g. an .ics calendar entry) as a download. */
export function saveText(filename, mime, text) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Minimal iCalendar entry for an interview (1 hour). */
export function interviewIcs({ id, start, title, mode }) {
  const fmt = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const end = new Date(Date.parse(start) + 3600000).toISOString();
  const esc = (t) => String(t || '').replace(/([,;\\])/g, '\\$1');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TALHEX//Prototype//EN', 'BEGIN:VEVENT', `UID:${id}@talhex.example`, `DTSTAMP:${fmt(new Date())}`, `DTSTART:${fmt(start)}`, `DTEND:${fmt(end)}`,
    `SUMMARY:${esc(`Interview — ${title}`)}`, `DESCRIPTION:${esc(`${mode}. Arranged via TALHEX.`)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

// ------------------------------------------------------------------ role summary chips
export function RoleFacts({ summary, detail }) {
  const s = summary || {};
  const facts = [
    s.function, s.seniority,
    s.city && `${s.city}${s.workModel ? ` · ${WORK_MODELS[s.workModel] || s.workModel}` : ''}`,
    s.experienceBand,
    detail?.employmentType,
  ].filter(Boolean);
  return <ul class="tl-facts" aria-label="Role facts">{facts.map((f) => <li key={f} class="tag">{f}</li>)}</ul>;
}

/** Horizontal progress through candidate-facing stages. `steps` = candidateView.progress */
export function StageTrack({ steps, compact }) {
  if (!steps?.length) return null;
  const closed = steps.every((s) => s.state === 'closed');
  const at = steps.findIndex((s) => s.state === 'current');
  // Small screens hide the per-step labels (they no longer fit), so a one-line caption carries the position instead.
  const caption = closed ? 'Application closed' : at >= 0 ? `Step ${at + 1} of ${steps.length} · ${steps[at].label}` : null;
  return <>{caption && <p class="tl-track-caption" aria-hidden="true">{caption}</p>}<ol class={cx('tl-track', compact && 'is-compact', closed && 'is-closed')} aria-label="Application progress">
    {steps.map((s) => <li key={s.id} class={cx('tl-track-step', `is-${s.state}`, s.id === 'shortlisted' && 'is-gate')} aria-current={s.state === 'current' ? 'step' : undefined}>
      <span class="tl-track-dot" aria-hidden="true">{s.state === 'done' ? <Check size={12} /> : s.id === 'shortlisted' && s.state === 'upcoming' ? <Lock size={10} /> : null}</span>
      <span class="tl-track-label">{s.label}<span class="sr-only">{s.state === 'done' ? ' (completed)' : s.state === 'current' ? ' (current step)' : s.state === 'closed' ? ' (closed)' : ' (upcoming)'}</span></span>
    </li>)}
  </ol></>;
}

// ------------------------------------------------------------------ HR requests / messages (tickets)
export const TICKET_STATUS = {
  open: { label: 'Open', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'slate' },
  awaiting_requester: { label: 'Waiting for your reply', tone: 'warning' },
  resolved: { label: 'Resolved', tone: 'success' },
};
export function TicketStatus({ status }) {
  const s = TICKET_STATUS[status] || { label: status, tone: 'neutral' };
  return <Pill tone={s.tone} size="sm">{s.label}</Pill>;
}

function NewTicketModal({ open, onClose, categories, base, defaults = {}, intro }) {
  const [category, setCategory] = useState(defaults.category || categories[0]);
  const [subject, setSubject] = useState(defaults.subject || '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    if (subject.trim().length < 3) return setErr('Add a short subject.');
    if (message.trim().length < 5) return setErr('Describe your question so HR can help.');
    setBusy(true); setErr(null);
    const t = await act('tickets.create', { subject: subject.trim(), category, message: message.trim() }, { success: (r) => `Request ${r.ref} sent to TALHEX HR` });
    setBusy(false);
    if (t) { onClose(); navigate(`${base}/${t.id}`); }
  };
  return <Modal open={open} onClose={onClose} title="New request to TALHEX HR" description={intro}>
    <form class="stack" onSubmit={submit}>
      <Field label="Topic">
        <Select value={category} onChange={(e) => setCategory(e.currentTarget.value)} options={categories.map((c) => [c, TICKET_CATEGORIES[c]])} />
      </Field>
      {category === 'grievance' && <p class="tl-note-inline"><ShieldCheck size={15} aria-hidden="true" />Sensitive requests are handled confidentially by a TALHEX HR professional and marked high priority.</p>}
      <Field label="Subject" required><Input value={subject} maxLength={120} onInput={(e) => setSubject(e.currentTarget.value)} placeholder="e.g. Question about my interview" /></Field>
      <Field label="Message" required><Textarea rows={5} value={message} onInput={(e) => setMessage(e.currentTarget.value)} placeholder="Tell us what you need" /></Field>
      {err && <p class="field-error" role="alert">{err}</p>}
      <div class="modal-foot inline">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" icon={Send} loading={busy}>Send request</Button>
      </div>
    </form>
  </Modal>;
}

/** List of the user's own tickets with a "new request" button. */
export function TicketList({ base, categories, title, subtitle, privacyNote, newLabel = 'New request', empty, defaults, extraActions }) {
  const q = useApi('tickets.list');
  const [open, setOpen] = useState(!!defaults?.open);
  const rows = q.data || [];
  const openCount = rows.filter((t) => t.status !== 'resolved').length;
  return <>
    <PageHeader title={title} subtitle={subtitle} actions={<>{extraActions}<Button icon={Plus} onClick={() => setOpen(true)}>{newLabel}</Button></>} />
    {privacyNote && <p class="tl-privacy-line"><ShieldCheck size={16} aria-hidden="true" />{privacyNote}</p>}
    <section class="card">
      <div class="card-head"><div><h2 class="card-title">Your requests</h2><p class="card-subtitle">{q.data ? `${openCount} open · ${rows.length - openCount} resolved` : ' '}</p></div></div>
      <div class="card-body flush">
        {q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : q.loading ? <Loading /> : !rows.length
          ? <EmptyState icon={MessageSquare} title="No requests yet" action={<Button variant="secondary" icon={Plus} onClick={() => setOpen(true)}>{newLabel}</Button>}>{empty}</EmptyState>
          : <div class="list-rows">{rows.map((t) => <Link key={t.id} to={`${base}/${t.id}`} class="list-row tl-ticket-row">
            <span class="tl-ticket-icon" aria-hidden="true"><MessageSquare size={17} /></span>
            <div class="grow">
              <div>{t.subject}</div>
              <div class="cell-sub">{t.ref} · {t.categoryLabel} · updated {relativeTime(t.updatedAt)}{t.confidential ? ' · Confidential' : ''}</div>
            </div>
            <TicketStatus status={t.status} />
            <ChevronRight size={16} aria-hidden="true" class="muted" />
          </Link>)}</div>}
      </div>
    </section>
    {open && <NewTicketModal open onClose={() => setOpen(false)} categories={categories} base={base} defaults={defaults} intro="A TALHEX HR professional will reply here. Typical first response: within 1 business day." />}
  </>;
}

/** Conversation view for one ticket, with a reply box. */
export function TicketThread({ id, base, backLabel = 'All requests', me }) {
  const q = useApi('tickets.get', { id });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  if (q.error) return <ErrorState error={q.error} />;
  if (q.loading) return <Loading />;
  const t = q.data;
  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    const r = await act('tickets.reply', { id, message: text.trim() }, { success: 'Reply sent' });
    setBusy(false);
    if (r) setText('');
  };
  return <>
    <PageHeader back={{ to: base, label: backLabel }} title={t.subject} eyebrow={t.ref}
      meta={<><TicketStatus status={t.status} /><span class="tag">{t.categoryLabel}</span>{t.confidential && <Pill tone="plum" size="sm" icon={ShieldCheck}>Confidential</Pill>}<span class="muted small">Handled by {t.ownerName === 'Unassigned' ? 'the TALHEX HR team' : `${t.ownerName}, TALHEX HR`}</span></>} />
    <div class="split tl-split">
      <section class="card">
        <div class="card-body">
          <ol class="tl-thread" aria-label="Conversation">
            {t.messages.map((m) => {
              const mine = m.from === 'requester';
              return <li key={m.id} class={cx('tl-msg', mine ? 'is-mine' : 'is-hr')}>
                <Avatar name={mine ? me?.user?.name || m.byName : m.byName} size={32} tone={mine ? 'plum' : 'slate'} />
                <div class="tl-msg-body">
                  <div class="tl-msg-meta"><strong>{mine ? 'You' : `${m.byName} · TALHEX HR`}</strong><time title={formatDateTime(m.at)}>{relativeTime(m.at)}</time></div>
                  <p>{m.text}</p>
                </div>
              </li>;
            })}
          </ol>
          {t.escalatedFromTali && <p class="muted small mt-16">Raised from a conversation with Tali{t.sharedContext?.sharedWithConsent ? ' — you chose to share that conversation with HR.' : '.'}</p>}
        </div>
        <form class="card-foot tl-reply" onSubmit={send}>
          <label class="sr-only" for="tl-reply-text">Reply</label>
          <Textarea id="tl-reply-text" rows={3} value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder={t.status === 'resolved' ? 'Replying will reopen this request' : 'Write a reply'} />
          <Button type="submit" icon={Send} loading={busy} disabled={!text.trim()}>Send</Button>
        </form>
      </section>
      <aside class="stack">
        <section class="card"><div class="card-body stack-sm">
          <h2 class="card-title">About this request</h2>
          <dl class="kv cols-1">
            <div class="kv-item"><dt>Opened</dt><dd>{formatDateTime(t.createdAt)}</dd></div>
            <div class="kv-item"><dt>Last update</dt><dd>{formatDateTime(t.updatedAt)}</dd></div>
            <div class="kv-item"><dt>Priority</dt><dd>{t.priority === 'high' ? 'High' : 'Normal'}</dd></div>
          </dl>
          <p class="muted small">Replies from TALHEX HR also arrive as notifications. Internal HR notes are never shown here.</p>
        </div></section>
      </aside>
    </div>
  </>;
}
