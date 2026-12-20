// Employee portal — HR requests (private to the employee and TALHEX HR) and letter requests.
import { useState } from 'preact/hooks';
import { FileSignature, Send } from 'lucide-preact';
import { navigate } from '../../lib/router.jsx';
import { act } from '../../lib/store.js';
import { Button, Field, Modal, Select, Textarea } from '../../ui/index.jsx';
import { TicketList, TicketThread } from '../talent/shared.jsx';

const CATEGORIES = ['general', 'policy', 'document_request', 'leave', 'payroll', 'technical', 'data_request', 'grievance'];
export const LETTER_TYPES = ['Salary certificate', 'Employment verification letter', 'Address proof letter', 'Experience letter', 'Visa / travel support letter'];

export function LetterModal({ onClose }) {
  const [type, setType] = useState(LETTER_TYPES[0]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const t = await act('employee.requestDocument', { type, note: note.trim() || undefined }, { success: (r) => `Request ${r.ref} sent to TALHEX HR` });
    setBusy(false);
    if (t) { onClose(); navigate(`/employee/requests/${t.id}`); }
  };
  return <Modal open onClose={onClose} title="Request a letter" description="TALHEX HR prepares the letter and shares it in your documents.">
    <form class="stack" onSubmit={submit}>
      <Field label="Letter"><Select value={type} options={LETTER_TYPES} onChange={(e) => setType(e.currentTarget.value)} /></Field>
      <Field label="Details" optional hint="e.g. addressed to the bank, needed by a date"><Textarea rows={3} value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={500} /></Field>
      <div class="modal-foot inline"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" icon={Send} loading={busy}>Send request</Button></div>
    </form>
  </Modal>;
}

export function EmployeeRequests({ me, query }) {
  const [letter, setLetter] = useState(query.letter === '1');
  const company = me.active.companyName || 'your company';
  return <>
    <TicketList base="/employee/requests" categories={CATEGORIES} title="HR requests"
      subtitle="Questions, documents and anything else for TALHEX HR."
      privacyNote={`Your requests are visible only to you and TALHEX HR — ${company} admins can’t see them.`}
      empty="Ask about a policy, request a document or raise anything you need help with."
      extraActions={<Button variant="secondary" icon={FileSignature} onClick={() => setLetter(true)}>Request a letter</Button>} />
    {letter && <LetterModal onClose={() => setLetter(false)} />}
  </>;
}

export function EmployeeRequest({ params, me }) {
  return <TicketThread id={params.id} base="/employee/requests" backLabel="All requests" me={me} />;
}
