import { LEGAL_ENTITY } from '../../content/site.js';
import { Link } from '../../lib/router.jsx';
import { Banner } from '../../ui/index.jsx';
import { PageHero } from './shared.jsx';

function LegalPage({ title, updated, children }) {
  return <>
    <PageHero eyebrow="Legal" title={title} narrow>
      <p>Last updated: {updated}</p>
    </PageHero>
    <section class="pub-section pub-tone-white">
      <div class="container-narrow pub-legal">
        <Banner tone="warning" title="Draft — pending legal review">This placeholder text describes how the prototype behaves. It is not a legal document and must be replaced with policies approved by TALHEX management and its advisors before launch.</Banner>
        {children}
      </div>
    </section>
  </>;
}

export function Privacy() {
  return <LegalPage title="Privacy notice" updated="December 2026 (draft)">
    <h2>1. Who we are</h2>
    <p>TALHEX – People & HR Solutions is operated by {LEGAL_ENTITY} (“TALHEX”, “we”). We provide recruitment and managed HR services to client companies, and we process personal data of client users, candidates and employees to deliver those services.</p>
    <h2>2. What we collect</h2>
    <ul>
      <li><strong>Client users:</strong> name, work email, phone, role and activity in the workspace.</li>
      <li><strong>Candidates:</strong> profile, CV, experience, skills, assessment results, salary expectations, notice period, consent records and communications.</li>
      <li><strong>Employees:</strong> employment details, documents, leave and HR requests. Identity, bank and payroll information is restricted to authorised people.</li>
      <li><strong>Visitors:</strong> enquiry and consultation details you submit, with your permission to follow up.</li>
    </ul>
    <h2>3. How candidate data is shared</h2>
    <p>Before a shortlist, client companies see only aggregate counts. After an authorised TALHEX recruiter approves a shortlist, the client sees only the profile fields the candidate consented to share. Identity details (name, contact details, CV, current employer) can be withheld until the candidate confirms interest in that specific company. Candidates can block companies from seeing their profile.</p>
    <h2>4. Retention</h2>
    <p>When an application is rejected, withdrawn or closed, job-specific access is revoked immediately. Application history is retained for a configured period (12 months in this prototype) and then reviewed for deletion. A talent profile is never deleted automatically when one application closes.</p>
    <h2>5. Your choices and rights</h2>
    <p>You can access, correct and download your data, withdraw consent for future sharing, and request deletion, subject to legal retention requirements. These rights reflect applicable Indian data protection law, including the Digital Personal Data Protection Act, 2023. Candidates can manage this in the talent portal under <em>Privacy & consent</em>.</p>
    <h2>6. Security</h2>
    <p>Access is checked on every request, including downloads, exports and the AI assistant. Uploaded files are scanned, download links expire, and access to records is logged in a tamper-evident audit log.</p>
    <h2>7. AI assistance</h2>
    <p>Our AI assistant, Tali, only uses information you are already allowed to see. It does not make or recommend hiring, employment or pay decisions. Escalations to a human show you what will be shared before anything is sent.</p>
    <h2>8. Contact and grievances</h2>
    <p>Grievance officer and contact details will be published here before launch. Until then, use the <Link to="/contact">contact form</Link>.</p>
  </LegalPage>;
}

export function Terms() {
  return <LegalPage title="Terms of use" updated="December 2026 (draft)">
    <h2>1. The service</h2>
    <p>{LEGAL_ENTITY} provides recruitment and HR services under the TALHEX brand. The scope, fees and service levels for each client are set out in a written quote and service agreement.</p>
    <h2>2. Shortlist target</h2>
    <p>TALHEX targets a first structured shortlist within 3–5 business days after a role brief is confirmed. This is a target for a shortlist, not a guarantee of a hire or of any other outcome. The working calendar, holidays, pauses and exceptions are agreed with each client.</p>
    <h2>3. Hiring decisions</h2>
    <p>Clients make all hiring decisions. TALHEX recruiters provide assessments and recommendations; the AI assistant does not make or recommend decisions about people.</p>
    <h2>4. Accounts and access</h2>
    <p>Client admins are responsible for inviting users with the right roles and removing access when it is no longer needed. Access to candidate and employee information is limited by role, consent and stage.</p>
    <h2>5. Acceptable use</h2>
    <p>Do not share account credentials, attempt to access data outside your permissions, or upload unlawful or malicious content.</p>
    <h2>6. Changes</h2>
    <p>We will notify clients of material changes to these terms.</p>
  </LegalPage>;
}
