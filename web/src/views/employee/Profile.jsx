// Employee portal — profile: employment details (read-only) and personal contact details (editable).
import { useEffect, useState } from 'preact/hooks';
import { Briefcase, FileSignature, Save, UserRound } from 'lucide-preact';
import { formatDate } from '../../../../core/format.js';
import { WORK_MODELS } from '../../../../core/workflow.js';
import { Link } from '../../lib/router.jsx';
import { act, useApi } from '../../lib/store.js';
import { Button, Card, Field, Input, KV, PageHeader, Query } from '../../ui/index.jsx';
import { LetterModal } from './Requests.jsx';

function ContactForm({ person }) {
  const init = () => ({ phone: person.phone || '', city: person.city || '', emergencyContact: person.emergencyContact || '' });
  const [v, setV] = useState(init);
  const [busy, setBusy] = useState(false);
  useEffect(() => setV(init()), [person.phone, person.city, person.emergencyContact]);
  const bind = (k) => ({ value: v[k], onInput: (e) => setV({ ...v, [k]: e.currentTarget.value }) });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    await act('employee.updateProfile', { phone: v.phone.trim(), city: v.city.trim(), emergencyContact: v.emergencyContact.trim() }, { success: 'Contact details saved' });
    setBusy(false);
  };
  return <form class="stack" onSubmit={submit}>
    <div class="form-grid">
      <Field label="Full name" hint="To change your legal name, raise an HR request."><Input value={person.fullName} disabled /></Field>
      <Field label="Email"><Input value={person.email} disabled /></Field>
      <Field label="Phone"><Input type="tel" autoComplete="tel" {...bind('phone')} /></Field>
      <Field label="City"><Input autoComplete="address-level2" {...bind('city')} /></Field>
      <Field label="Emergency contact" class="span-2" hint="Name, relationship and phone number"><Input {...bind('emergencyContact')} maxLength={160} placeholder="e.g. Ravi Reddy (father) · +91 90000 00000" /></Field>
    </div>
    <div><Button type="submit" icon={Save} loading={busy}>Save contact details</Button></div>
  </form>;
}

export function EmployeeProfile() {
  const q = useApi('employee.profile');
  const [letter, setLetter] = useState(false);
  return <Query q={q}>{(d) => {
    const e = d.employment;
    return <>
      <PageHeader eyebrow="Employee portal" title="My profile" subtitle={`${d.person.fullName} · ${e.companyName}`} />
      <div class="split em-split">
        <div class="stack">
          <Card title="Contact details" icon={UserRound}><ContactForm person={d.person} /></Card>
          <Card title="Employment" icon={Briefcase} subtitle="Maintained by TALHEX HR on your single employment record.">
            <KV cols={3} items={[
              ['Employee code', e.employeeCode], ['Designation', e.title], ['Department', e.department || '—'],
              ['Manager', e.managerName || 'Not assigned'], ['Start date', formatDate(e.startDate)], ['Work model', `${WORK_MODELS[e.workModel] || e.workModel || '—'}${e.location ? `, ${e.location}` : ''}`],
              ['Company', e.companyName], ['Status', e.status === 'active' ? 'Active' : e.status], ['Joined via', e.source === 'talhex_recruitment' ? 'TALHEX recruitment' : 'Existing employee'],
            ]} />
          </Card>
        </div>
        <aside class="stack">
          <Card title="Letters" icon={FileSignature}>
            <div class="stack-sm">
              <p class="small muted">Salary certificates, employment verification and other letters are prepared by TALHEX HR.</p>
              <div><Button variant="secondary" onClick={() => setLetter(true)}>Request a letter</Button></div>
            </div>
          </Card>
          <Card title="Something wrong?">
            <p class="small muted">If your designation, manager or bank details need changing, <Link to="/employee/requests">raise an HR request</Link>. Changes are verified and logged.</p>
          </Card>
        </aside>
      </div>
      {letter && <LetterModal onClose={() => setLetter(false)} />}
    </>;
  }}</Query>;
}
