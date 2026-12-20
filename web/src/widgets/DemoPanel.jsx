// Prototype controls: switch persona, preview a release phase, toggle annotations, simulate a Drive
// outage, move the clock forward (to watch SLAs change) and reset the sample data.
import { useState } from 'preact/hooks';
import { BookOpen, CalendarClock, ChevronRight, CloudOff, ExternalLink, FlaskConical, MessageSquareText, RotateCcw, X } from 'lucide-preact';
import { formatDate } from '../../../core/format.js';
import { RELEASES } from '../../../core/features.js';
import { loginAs } from '../lib/session.js';
import { act, api, ask, invalidate, refreshMe, setState, toast, useApi, useStore } from '../lib/store.js';
import { navigate } from '../lib/router.jsx';
import { Avatar, Button, cx, IconButton, Select, Toggle } from '../ui/index.jsx';

const GROUP_ORDER = ['Acme Technologies', 'Meridian Healthcare', 'Brightline Logistics', 'TALHEX team', 'Talent & employees', 'More candidates'];
// Absolute so the link also works from the single file opened locally and from server mode.
const GUIDE_URL = 'https://vaibhavgit9210.github.io/sachin-protoyype/guide/';

export function DemoPanel() {
  const me = useStore((s) => s.me);
  const [open, setOpen] = useState(false);
  if (!me?.flags?.demo) return null;
  return <>
    <button type="button" class={cx('demo-fab', open && 'is-open')} onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="demo-panel" aria-label="Prototype controls" title="Prototype controls">
      <FlaskConical size={16} aria-hidden="true" /><span>Prototype</span>
    </button>
    {open && <DemoBody me={me} onClose={() => setOpen(false)} />}
  </>;
}

function DemoBody({ me, onClose }) {
  const personas = useApi('demo.personas');
  const flags = me.flags;
  const setFlag = async (patch) => { const r = await act('demo.setFlags', patch, { invalidate: false }); if (r) { await refreshMe(); invalidate(); } };
  const advance = async (days) => {
    const r = await act('demo.advanceClock', { days }, { invalidate: false });
    if (r) { await refreshMe(); invalidate(); toast(`Clock moved forward ${days} day${days === 1 ? '' : 's'} — today is now ${formatDate(r.now)}.`); }
  };
  const reset = async () => {
    const ok = await ask({ title: 'Reset prototype data?', message: 'All changes made in this prototype (by any persona) will be discarded and the sample data re-created.', confirmLabel: 'Reset data', tone: 'danger' });
    if (!ok) return;
    try { await api.call('demo.reset', {}); } catch (e) { toast(e.message, 'error'); return; }
    await refreshMe(); invalidate(); setState({ supportOpen: false }); navigate('/'); toast('Prototype data reset.', 'success'); onClose();
  };
  const groups = {};
  for (const p of personas.data || []) (groups[p.group] ||= []).push(p);
  const order = Object.keys(groups).sort((a, b) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b));

  return <aside id="demo-panel" class="demo-panel" aria-label="Prototype controls">
    <div class="demo-head">
      <div><strong>Prototype controls</strong><small>{api.mode === 'local' ? 'Running entirely in your browser · fictional sample data' : 'Connected to the prototype server · fictional sample data'}</small></div>
      <IconButton label="Close prototype controls" icon={X} onClick={onClose} />
    </div>
    <div class="demo-scroll">
      <section class="demo-section">
        <a class="demo-guide" href={GUIDE_URL} target="_blank" rel="noopener">
          <BookOpen size={18} aria-hidden="true" />
          <span><strong>How to use this prototype</strong><small>Step-by-step guide, also as a PDF</small></span>
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      </section>
      <section class="demo-section">
        <h3>Sign in as</h3>
        <p class="small muted">Every view is permission-checked by the service layer, so each persona sees only what its role allows.</p>
        {personas.loading && <p class="small muted">Loading personas…</p>}
        {order.map((g) => <div key={g} class="persona-group">
          <div class="persona-group-title">{g}</div>
          {groups[g].map((p) => p.memberships.map((m) => {
            const active = me.user?.id === p.userId && me.active?.id === m.id;
            return <button key={`${p.userId}-${m.id}`} type="button" class={cx('persona', active && 'is-active')} onClick={async () => { await loginAs(p.userId, m.id); onClose(); }}>
              <Avatar name={p.name} size={32} tone={m.portal === 'hr' ? 'slate' : m.portal === 'talent' ? 'gold' : 'plum'} />
              <span class="persona-text"><strong>{p.name}</strong><small>{m.roleLabel}{m.companyName && m.portal !== 'hr' ? ` · ${m.companyName}` : ''}</small>{p.persona && <small class="persona-note">{p.persona}</small>}</span>
              {active ? <span class="persona-current">Current</span> : <ChevronRight size={16} aria-hidden="true" />}
            </button>;
          }))}
        </div>)}
      </section>
      <section class="demo-section">
        <h3>Release preview</h3>
        <Select value={String(flags.releasePreview)} options={Object.entries(RELEASES).map(([k, r]) => [k, r.name])} onChange={(e) => setFlag({ releasePreview: Number(e.currentTarget.value) })} />
        <p class="small muted">Navigation and features follow the selected release phase (e.g. Tali arrives in Release 4, payroll in Release 3).</p>
      </section>
      <section class="demo-section stack-sm">
        <h3>Options</h3>
        <Toggle label="Show prototype annotations" hint="Notes explaining rules, open questions and improvements" checked={flags.annotations} onChange={(e) => setFlag({ annotations: e.currentTarget.checked })} />
        <Toggle label="Simulate Google Drive outage" hint="Classic exports fail and must be retried or delivered manually" checked={flags.simulateDriveOutage} onChange={(e) => setFlag({ simulateDriveOutage: e.currentTarget.checked })} />
      </section>
      <section class="demo-section">
        <h3>Time travel</h3>
        <p class="small muted"><CalendarClock size={14} aria-hidden="true" /> Today in the prototype: <strong>{formatDate(flags.now)}</strong>{flags.clockOffsetDays ? ` (+${flags.clockOffsetDays} days)` : ''}</p>
        <div class="row-sm mt-8">
          <Button size="sm" variant="secondary" onClick={() => advance(1)}>+1 day</Button>
          <Button size="sm" variant="secondary" onClick={() => advance(3)}>+3 days</Button>
          <Button size="sm" variant="secondary" onClick={() => advance(7)}>+1 week</Button>
        </div>
        <p class="small muted mt-8">Watch shortlist SLAs move from on track → at risk → missed. Weekends and listed holidays are skipped.</p>
      </section>
      <section class="demo-section">
        <Button variant="danger" size="sm" icon={RotateCcw} onClick={reset}>Reset sample data</Button>
        <p class="xsmall muted mt-8"><CloudOff size={12} aria-hidden="true" /> No real emails, Drive uploads or payments happen in this prototype. <MessageSquareText size={12} aria-hidden="true" /> Demo password for all accounts: <code>Demo@1234</code></p>
      </section>
    </div>
  </aside>;
}
