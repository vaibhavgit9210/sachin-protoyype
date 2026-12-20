// "Ask Tali / Chat with a human" panel (handover §8). Tali is clearly labelled as AI, answers routine
// questions only, and escalation shows the user exactly what will be shared before anything is sent.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ArrowRight, Bot, CheckCircle2, FileText, MessageCircle, Send, ShieldCheck, Sparkles, UserRound, X } from 'lucide-preact';
import { firstName } from '../../../core/format.js';
import { TICKET_CATEGORIES } from '../../../core/workflow.js';
import { navigate, useUrl } from '../lib/router.jsx';
import { act, api, closeSupport, openDocument, openSupport, useStore } from '../lib/store.js';
import { Button, Checkbox, cx, Field, IconButton, Select, Textarea } from '../ui/index.jsx';

const SUGGESTIONS = {
  company: ['How many candidates are shortlisted?', 'When is my shortlist due?', 'How do I create a requirement?', 'Show the leave policy'],
  talent: ['Which company is this role with?', 'How do I update my CV?', 'Who can see my profile?', 'How do I withdraw?'],
  employee: ['How much leave do I have?', 'Where are my payslips?', 'Show the leave policy', 'How do I request a letter?'],
};
const TICKETS_PATH = { company: '/company/helpdesk', talent: '/talent-portal/messages', employee: '/employee/requests' };

export function SupportWidget() {
  const me = useStore((s) => s.me);
  const open = useStore((s) => s.supportOpen);
  const mode = useStore((s) => s.supportMode);
  const portal = me?.active?.portal;
  if (!me?.user || !['company', 'talent', 'employee'].includes(portal)) return null;
  return <>
    {!open && <button type="button" class="support-fab" onClick={() => openSupport('tali')} aria-label="Open help: Ask Tali or chat with a human">
      <Sparkles size={18} aria-hidden="true" /><span>Help</span>
    </button>}
    {open && <SupportPanel me={me} mode={mode} portal={portal} />}
  </>;
}

function SupportPanel({ me, mode, portal }) {
  const [messages, setMessages] = useState([]);
  const [handoff, setHandoff] = useState(null); // { category, priority, summary }
  return <div class="support-panel" role="dialog" aria-label="Help">
    <div class="support-head">
      <div class="support-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'tali'} class={cx('support-tab', mode === 'tali' && 'is-active')} onClick={() => openSupport('tali')}><Sparkles size={15} aria-hidden="true" />Ask Tali <span class="ai-tag">AI</span></button>
        <button type="button" role="tab" aria-selected={mode === 'human'} class={cx('support-tab', mode === 'human' && 'is-active')} onClick={() => openSupport('human')}><UserRound size={15} aria-hidden="true" />Chat with a human</button>
      </div>
      <IconButton label="Close help" icon={X} onClick={closeSupport} />
    </div>
    {mode === 'tali'
      ? <TaliChat me={me} portal={portal} messages={messages} setMessages={setMessages} onEscalate={(h) => { setHandoff(h); openSupport('human'); }} />
      : <HumanHandoff me={me} portal={portal} transcript={messages} handoff={handoff} onDone={() => setHandoff(null)} />}
  </div>;
}

function TaliChat({ me, portal, messages, setMessages, onEscalate }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);
  const release = me.flags?.releasePreview || 4;
  useEffect(() => { listRef.current?.scrollTo(0, listRef.current.scrollHeight); }, [messages, busy]);
  const ask = async (q) => {
    const question = (q ?? text).trim();
    if (!question || busy) return;
    setText('');
    setMessages((m) => [...m, { from: 'user', text: question }]);
    setBusy(true);
    try {
      const r = await api.call('tali.ask', { message: question });
      setMessages((m) => [...m, { from: 'tali', text: r.reply, data: r }]);
    } catch (e) {
      setMessages((m) => [...m, { from: 'tali', text: e.message || 'Sorry — something went wrong.', data: { suggestEscalation: true } }]);
    } finally { setBusy(false); }
  };
  const first = firstName(me.user.name);
  return <div class="support-body">
    <div class="tali-list" ref={listRef} aria-live="polite">
      <div class="tali-msg from-tali">
        <span class="tali-avatar" aria-hidden="true"><Bot size={16} /></span>
        <div class="tali-bubble">
          <p>Hi {first}, I’m <strong>Tali</strong>, TALHEX’s AI assistant. I can help with navigation, common questions and approved documents.</p>
          <p class="small muted">I can’t make or advise on hiring, shortlisting, employment or pay decisions — people do that. For anything sensitive, choose “Chat with a human”.</p>
          {release < 4 && <p class="small"><strong>Tali is planned for Release 4.</strong> You are previewing Release {release}; please use “Chat with a human”.</p>}
        </div>
      </div>
      {messages.map((m, i) => m.from === 'user'
        ? <div key={i} class="tali-msg from-user"><div class="tali-bubble">{m.text}</div></div>
        : <div key={i} class="tali-msg from-tali">
          <span class="tali-avatar" aria-hidden="true"><Bot size={16} /></span>
          <div class="tali-bubble">
            <p>{m.text}</p>
            {m.data?.links?.length > 0 && <div class="tali-links">{m.data.links.map((l, j) => l.docId
              ? <button key={j} type="button" class="tali-link" onClick={() => openDocument({ id: l.docId }, { preview: true })}><FileText size={14} aria-hidden="true" />{l.label}</button>
              : <button key={j} type="button" class="tali-link" onClick={() => { closeSupport(); navigate(l.href); }}><ArrowRight size={14} aria-hidden="true" />{l.label}</button>)}</div>}
            {m.data?.sources?.length > 0 && <p class="tali-sources">Source: {m.data.sources.join(', ')}</p>}
            {m.data?.suggestEscalation && <Button size="sm" variant="secondary" icon={UserRound} onClick={() => onEscalate({ category: m.data.category, priority: m.data.priority, summary: messages[i - 1]?.text })}>Talk to a human</Button>}
          </div>
        </div>)}
      {busy && <div class="tali-msg from-tali"><span class="tali-avatar" aria-hidden="true"><Bot size={16} /></span><div class="tali-bubble typing"><span /><span /><span /></div></div>}
    </div>
    {messages.length === 0 && <div class="tali-suggest">{(SUGGESTIONS[portal] || []).map((s) => <button key={s} type="button" class="chip" onClick={() => ask(s)}>{s}</button>)}</div>}
    <form class="tali-input" onSubmit={(e) => { e.preventDefault(); ask(); }}>
      <label class="sr-only" for="tali-q">Message Tali</label>
      <input id="tali-q" class="input" placeholder="Ask a question…" value={text} onInput={(e) => setText(e.currentTarget.value)} autoComplete="off" maxLength={500} />
      <Button type="submit" icon={Send} disabled={!text.trim() || busy} aria-label="Send" />
    </form>
    <p class="tali-disclaimer"><Sparkles size={12} aria-hidden="true" />AI assistant — not a human HR professional. Decisions are always made by people.</p>
  </div>;
}

function HumanHandoff({ me, portal, transcript, handoff, onDone }) {
  const { path } = useUrl();
  const hasTranscript = transcript.length > 0;
  const [category, setCategory] = useState(handoff?.category || 'general');
  const [summary, setSummary] = useState(handoff?.summary || '');
  const [share, setShare] = useState(hasTranscript);
  const [sharePage, setSharePage] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  useEffect(() => { if (handoff) { setCategory(handoff.category || 'general'); setSummary(handoff.summary || ''); } }, [handoff]);
  const cats = Object.entries(TICKET_CATEGORIES).filter(([k]) => portal !== 'talent' || !['leave', 'payroll'].includes(k));

  const submit = async (e) => {
    e.preventDefault();
    if (summary.trim().length < 5) return;
    setBusy(true);
    const r = await act('tali.escalate', { transcript: share ? transcript.map((m) => ({ from: m.from, text: m.text })) : [], shareTranscript: share, page: sharePage ? path : null, summary: summary.trim(), category, priority: handoff?.priority });
    setBusy(false);
    if (r) { setDone(r); onDone(); }
  };

  if (done) return <div class="support-body handoff-done">
    <CheckCircle2 size={32} aria-hidden="true" class="ok-icon" />
    <h3>Request {done.ref} sent to TALHEX HR</h3>
    <p class="muted small">{done.ownerName && done.ownerName !== 'Unassigned' ? `${done.ownerName} will reply` : 'A TALHEX HR professional will reply'} here and by email. Typical first response: within 1 business day.</p>
    <Button variant="secondary" onClick={() => { closeSupport(); navigate(TICKETS_PATH[portal]); }}>View my requests</Button>
  </div>;

  return <form class="support-body handoff" onSubmit={submit}>
    <p class="small">Your request goes to a TALHEX HR professional{me.active.companyName && portal !== 'talent' ? ` supporting ${me.active.companyName}` : ''}. You’ll see their reply in your requests.</p>
    <Field label="Topic"><Select value={category} options={cats} onChange={(e) => setCategory(e.currentTarget.value)} /></Field>
    <Field label="How can we help?" required hint={category === 'grievance' ? 'Sensitive requests are visible only to TALHEX HR — not to your employer’s admins.' : undefined}>
      <Textarea rows={4} value={summary} onInput={(e) => setSummary(e.currentTarget.value)} placeholder="Describe your question or issue" required minLength={5} />
    </Field>
    <fieldset class="share-box">
      <legend><ShieldCheck size={15} aria-hidden="true" />What will be shared</legend>
      <ul class="small">
        <li>Your name, role{portal !== 'talent' ? ' and workspace' : ''} and the message above</li>
        {sharePage && <li>The page you were on: <code>{path}</code></li>}
        {share && hasTranscript && <li>Your last {Math.min(transcript.length, 10)} messages with Tali</li>}
      </ul>
      <Checkbox label="Include the page I was on" checked={sharePage} onChange={(e) => setSharePage(e.currentTarget.checked)} />
      {hasTranscript && <Checkbox label="Include my conversation with Tali" checked={share} onChange={(e) => setShare(e.currentTarget.checked)} />}
    </fieldset>
    <Button type="submit" icon={MessageCircle} loading={busy} disabled={summary.trim().length < 5} block>Send to a human</Button>
  </form>;
}
