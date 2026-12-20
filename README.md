# TALHEX – People & HR Solutions · clickable prototype

A working prototype of the TALHEX website, client onboarding, company portal, talent portal, employee
portal, internal HR workspace and super-admin console, built from the *TALHEX Developer Handover
(December 2026)*. All data is fictional sample data. Nothing is sent anywhere: no emails, no Drive uploads, no payments.

**Live demo:** <https://vaibhavgit9210.github.io/sachin-protoyype/>. It is the single-file build on GitHub Pages: everything runs in your browser,
and sample data resets daily (or via **Prototype → Reset sample data**).

Every screen runs on the same permission-checked service layer that the tests exercise. The shortlist gate, consent,
tenant isolation, idempotent hire and export rules are enforced in code, not just drawn in the UI.

---

## How to use the demo

**Guide with screenshots:** [web page](https://vaibhavgit9210.github.io/sachin-protoyype/guide/) · [PDF (8 pages)](docs/guide/TALHEX-prototype-guide.pdf).
It is also linked from the top of the prototype's **Prototype** menu.

1. Open the [live demo](https://vaibhavgit9210.github.io/sachin-protoyype/). You land on the public TALHEX website.
2. Click the **Prototype** button at the bottom-left of any page.
3. Under **Sign in as**, click a person. You are signed in as them straight away, with no password.
4. Click around. Each person only sees what their role allows, so the same record looks different to a client, a recruiter and a candidate.
   To see one hiring journey end to end, follow the [walkthrough](#five-minute-walkthrough) below (the guide has the same steps with screenshots).

The rest of the **Prototype** menu:

| Control | What it does |
|---|---|
| **Release preview** | Shows what users get in each release, from Release 1 (Foundation & recruiting) to Release 4 (Advanced automation, which adds Tali). Starts on Release 4, which shows everything. |
| **Show prototype annotations** | Notes that explain rules, open questions and improvements. Turn them off for a clean client demo. |
| **Simulate Google Drive outage** | Makes Classic Drive deliveries fail, to show retry and manual delivery. |
| **Time travel** | Moves the date forward 1 day, 3 days or a week, so shortlist deadlines go from on track to at risk to missed. |
| **Reset sample data** | Discards every change and re-creates the sample data. |

Signed-in users also have **Ask Tali** (the AI assistant) and **Chat with a human** at the bottom of the left menu.
Changes are kept in each visitor's own browser for the day, so nobody sees anyone else's clicks.

---

## Run it

| Option | How | Notes |
|---|---|---|
| **Single file (no install)** | Open `dist/talhex-prototype.html` in Chrome, Edge, Firefox or Safari | The whole app, including the service layer, runs in the browser. Changes are kept in `localStorage` for the day. Use **Prototype → Reset sample data** to start again. |
| **Server mode** | Node 20+: `npm install` then `npm start`, then open <http://localhost:3000> | Adds real sessions (HttpOnly cookie), CSRF protection, scrypt password hashing, rate-limited sign-in, a CSP, and signed download links that expire and are re-checked on every download. `PORT`, `SESSION_SECRET`, `COOKIE_SECURE=1` and `DEMO=0` are supported. |
| **Tests** | `npm test` | 24 tests: the handover acceptance tests, least-privilege and notification checks, SLA and HTTP-security checks. |
| **Rebuild** | `npm run build` (server bundle) · `npm run build:demo` (single file) | esbuild + Preact. Fonts and the logo are bundled locally; no CDN. |

**Updating the live demo:** run `npm run build:demo`, then commit `dist/talhex-prototype.html` as `index.html` on the `gh-pages` branch
(keep the empty `.nojekyll` file). GitHub Pages serves that branch. The guide lives in `docs/guide/` and is published as `guide/` on
`gh-pages`. If you edit `docs/guide/index.html`, open it in Chrome and use **Print → Save as PDF** (A4, background graphics on) to
regenerate `TALHEX-prototype-guide.pdf`; the page has print styles for this.

**Signing in:** use the **Prototype** button (bottom-left) to switch persona instantly, or sign in at `/login` with any account below. The password for every account is `Demo@1234`.

| Persona | Email | What to look at |
|---|---|---|
| Priya Menon: client admin, Acme (Complete HR, Hybrid) | priya.menon@acme.example | Overview pipeline, dossiers, compare, offer → hire, exports, settings |
| Vikram Desai: hiring manager, Acme | vikram.desai@acme.example | Sees only the Senior Product Manager role |
| Farah Khan: finance, Acme | farah.khan@acme.example | Billing and payroll only; no recruitment |
| Dr. Suresh Iyer: client admin, Meridian (Recruit, Classic) | suresh.iyer@meridian.example | Classic Drive-folder delivery |
| Neeraj Gupta: new client, Brightline | neeraj.gupta@brightline.example | Quote pending, so the service is not active yet |
| Ananya Sharma: TALHEX HR manager | ananya.sharma@talhex.example | Work queue, confirming briefs, clients, exports, support, audit |
| Rahul Verma: recruiter (Acme) | rahul.verma@talhex.example | Screening, assessment, shortlist checklist and approval |
| Sneha Pillai: recruiter (Meridian) | sneha.pillai@talhex.example | Cannot see Acme |
| Kavya Rao: super admin | kavya.rao@talhex.example | Settings, grant ledger, break-glass access |
| Neha Iyer: candidate before shortlist | neha.iyer@mail.example | Company is locked |
| Rohan Desai: shortlisted, blind | rohan.desai@mail.example | Confirms interest, which releases his identity to the client |
| Sameer Kulkarni: interview requested | sameer.kulkarni@mail.example | Picks one of the interview slots Acme proposed |
| Karan Malhotra: offer accepted | karan.malhotra@mail.example | Waiting for hire confirmation |
| Tanvi Joshi: rejected after shortlist | tanvi.joshi@mail.example | Access revoked; account kept |
| Pooja Shah: consent requested | pooja.shah@mail.example | Field-level consent |
| Divya Reddy: employee at Acme (hired via TALHEX) | divya.reddy@mail.example | Employee portal: onboarding, leave, documents, requests |

### Five-minute walkthrough

1. **Neha** opens *My applications*. She sees a general role summary only, marked "Company revealed after shortlist". Ask Tali "which company is this?"; it will not say.
2. **Rahul** opens Ishita's application (TX-1004) and runs the shortlist checklist (consent, screening, CV scan, assessment, recommendation, approved dossier version, approver).
   He approves the dossier and then the shortlist. Two grants are created and logged.
3. **Priya** opens the overview. The pipeline runs Requirements → Screening → Assessed → **Shortlisted** → Interview → Offer → Hire, and pre-shortlist columns show counts only.
   She opens Rohan's dossier (TX-1009): name, contact and CV are withheld until he confirms interest. Non-consented fields show the reason.
4. **Rohan** chooses *Proceed*. Priya's view now shows his identity and CV.
5. **Sameer** has an interview request from Acme (TX-1010). He picks a slot; Priya and the recruiter are notified.
6. **Priya** confirms Karan's hire (TX-1003). One employment record and employee access are created. Confirming again returns the existing record ("already hired").
7. **Suresh** (Classic delivery) requests an export: `CLIENT/01 Recruitment/<Role>/Shortlisted Candidates/<Name>/…` plus a checksummed manifest.
   Request it again unchanged and the existing delivery is reused. Turn on *Simulate Google Drive outage*, then retry or mark it delivered manually as Ananya.
8. **Kavya** has no standing access to client data. She opens time-boxed break-glass access, which requires a reason; it is audited and HR is notified.
9. In **Prototype → Time travel**, add 1–3 days and watch shortlist SLAs move from on track to at risk to missed. Weekends and listed holidays are skipped.

---

## What's in the prototype

| Area | Routes |
|---|---|
| Public website | `/` · `/solutions` and one page per offering · `/platform` · `/how-it-works` · `/pricing` (no prices until approved) · `/about` · `/contact` (enquiry + consultation booking) · `/talent` · `/privacy` · `/terms` |
| Accounts | `/login` · `/forgot-password` · `/signup`: four-step client onboarding (Account → Service → Workspace → Start), ending in **"Quote pending — service not yet active"** · `/talent/signup` (kept separate from client sales onboarding) |
| Company portal | Overview, Recruitment (requirements, new requirement, position detail, candidate dossier, compare), Employees, Documents and exports, Onboarding, Leave, HR helpdesk, Reports, Settings (profile, users and roles, delivery, billing/quote); Payroll, Performance and Benefits are Release 3 previews |
| Talent portal | Applications (shortlist gate), application detail (consent, confirm interest, interview slots, offer, withdraw), profile and CV, anonymised open roles, messages, privacy (consents, company blocklist, data export, deletion request) |
| Employee portal | Home, onboarding checklist, documents, leave, attendance (preview), payslips and benefits (Release 3), HR requests, profile |
| TALHEX HR workspace | Work queue, requirements (confirm brief, recruiter, hold/resume), application workbench (screening, assessment, shortlist checklist, dossier approval, client preview), talent pool (with duplicate detection), clients, document hub, deliveries and exports, support tickets, audit log (with chain verification) |
| Super admin | Workflow settings (blind shortlist, assessment rule, retention, SLA calendar), users, grant ledger, break-glass |
| Help | **Ask Tali** (AI, labelled) and **Chat with a human**: before anything is sent, the user sees exactly what will be shared |

Navigation is generated from plan × role × release phase (`core/features.js`). Use **Prototype → Release preview** to see what Release 1–4 users get.

---

## Architecture

```
core/                 isomorphic domain layer (runs in Node and in the browser)
  workflow.js         canonical requirement + application state machines, stage labels per audience
  policy.js           access rules: tenant scope, roles, shortlist gate, consent, grants, break-glass
  sla.js              business-day SLA engine (IST, holidays, pauses, revision restart)
  service/            the ONLY data entry point: call(method, ctx, args) with an allow-list of methods
    index.js          auth, signup, company, audit, admin, demo
    recruitment.js    requirements, applications, dossiers, shortlist, hire
    operations.js     documents, exports, employees, onboarding, leave, tickets, Tali, talent self-service
  audit.js            append-only, SHA-256 hash-chained audit log
  documents.js        dossier PDFs/DOCX, CVs, Classic export builder + manifest
  files.js            dependency-free ZIP / PDF / DOCX writers
  tali.js             rules-based assistant: retrieves data only via permission-checked calls
  features.js         plans, releases, module visibility
  seed.js             sample data created by replaying real workflows through the API with a moving clock
server/index.js       zero-dependency Node server: sessions, CSRF, RPC, signed file links, static files
web/src/              Preact UI (ui kit, layouts, views per area); api/http.js (server) or api/local.js (single file)
tests/                node:test suites
docs/schema.sql       proposed PostgreSQL schema with row-level security and the key unique constraints
```

The UI never decides access. Every list, dossier, download, export and Tali answer is produced by `core/service` for the signed-in context.
Downloads in server mode use 5-minute signed links bound to the browser session, and the permission check runs again when the file is fetched.

### Handover acceptance tests → automated tests

| Handover acceptance test | Test (`tests/acceptance.test.mjs`, `tests/http.test.mjs`) |
|---|---|
| No detailed company access before shortlist | *before shortlist the candidate sees only a general role summary* (also checks Tali and public listings) |
| Authorised role only after shortlist | *shortlist approval unlocks the company…*; *shortlist approval is blocked until every check passes, and only for authorised approvers* |
| Rejected access revoked | *rejection revokes job-specific access…*; *file links … die when access is revoked* |
| Hire creates correct employment access | *hire creates exactly one tenant-specific employment record…* |
| Retry does not duplicate | Hire retry and export de-duplication (*hire creates…*, *Classic export… retried without duplicates*) |
| Classic export matches approved data | *Classic export matches approved data, is checksummed…* (approved snapshot, not live edits) |
| No cross-client leakage | *no cross-client leakage…*; *super admin has no standing client-data access…* |

---

## Improvements made beyond the handover

1. **One canonical workflow.** Separate requirement and application state machines drive every pipeline and status label.
   This also fixes the mock-up, which shows *Interview* before *Shortlisted*.
2. **Blind shortlist (default on).** Shortlisting shares the consented dossier anonymously ("Candidate TX-1009"). Name, contact, current employer and CV are released only after the candidate confirms interest in that specific company.
3. **Field-level consent** (profile, assessments, CV, contact, current employer, salary, notice period). The UI, downloads, Classic exports and Tali all apply it. Redacted fields always show *why* they are hidden.
4. **Candidate company blocklist.** A candidate can name companies they must never be shared with. Shortlisting and adding to a pipeline both check it.
5. **Approved dossier versions.** Clients and exports see only the approved snapshot. Profile edits after approval are flagged for re-review instead of leaking through.
6. **Shortlist checklist.** Approval is blocked until the brief is confirmed, the service is active, consent is recorded, the blocklist is clear, screening has passed, the CV has passed its malware scan, an assessment is recorded or waived with a reason, a recommendation is written, the dossier is approved and current, and the approver is authorised.
7. **Configurable SLA engine.** Business days in IST, a holiday calendar, pauses while waiting for the client, restart on material brief revisions, and an at-risk warning.
   Every SLA display says it is a *shortlist target, not a guaranteed hire*.
8. **No SLA before service activation.** Briefs from quote-pending clients can be drafted and submitted, but they cannot be confirmed until the quote is accepted.
9. **Grant ledger.** Candidate-role and client-dossier grants are explicit records: purpose, grantor, revocation and audit. Rejection, withdrawal and closure revoke them automatically.
10. **Idempotent hire and export de-duplication.** A unique employment per application, and an export fingerprint built from the approved source versions.
11. **Classic export manifest.** Per-file SHA-256 checksums and source versions. A Drive failure produces a *failed* state with retry or audited manual delivery, never a silent partial upload.
12. **Tamper-evident audit log** (hash chain) with a "verify chain" action.
13. **Break-glass for the super admin.** No standing access to client data. Access is time-boxed (5–60 min), requires a reason, is audited, and notifies HR.
14. **Hiring-manager scoping** to assigned requirements, and **finance** limited to billing and payroll.
15. **Tali guardrails.** Tali refuses ranking, suitability, hiring, pay and termination questions. Sensitive topics go to a human.
    Escalation shows exactly what will be shared (page, transcript) and the user can opt out. Employee grievances are not visible to the employer's admins.
16. **Plan × role × release feature flags**, so later HR modules slot into navigation without a redesign.
17. **Claims guard.** Prices stay hidden until `pricingApproved` is set. There are no invented credentials, and the payroll copy says "coordination" because the provider integration is unverified.
18. **Duplicate-person detection** (email or phone) when recruiters add talent. Self-registering talent claims an existing recruiter-created profile.
19. **Talent data rights** (India's DPDP Act): consent view, data export, deletion request with retention explanation, and retention dates on closed applications.
20. **Server hardening.** HttpOnly SameSite cookies, CSRF token, session rotation, scrypt, rate-limited sign-in, CSP and security headers, 5 MB upload limit with type allow-list and a simulated malware scan, and signed short-lived file links.
21. **Accessibility.** Status is always shown as text plus colour, with keyboard-navigable tables, menus and dialogs, labelled forms, skip links and reduced-motion support.
22. **India localisation.** ₹ and LPA formatting, IST timestamps, Indian holidays in the SLA calendar.
23. **Prototype annotations.** Notes explain rules and open questions, and can be switched off for clean demos.
24. **Least-privilege defaults.** Identity and bank files are visible only to the employee and TALHEX HR: not client admins, recruiters, or the super admin under break-glass. Confidential tickets (grievances, data requests) go to TALHEX HR only, and a client's draft brief stays private until it is submitted. The sidebar follows each route's module, so detail pages highlight the right section.
25. **Client activity log pseudonymises candidates.** Candidate actions appear as "Candidate", so the log never reveals a blind or declined candidate. Hiring managers are not shown actions only an admin can take, such as confirming a hire, and every notification links into the recipient’s own portal.
26. **Responsive and accessible throughout.** 215 page × persona combinations were checked in a browser at desktop and phone widths: no errors, no sideways scrolling. Not-found and no-access pages keep a page heading, and the closed phone menu is hidden from keyboard focus.

---

## Open questions for TALHEX

- **Logo:** an approved lockup for dark backgrounds. The prototype shows the supplied artwork unchanged on light tiles.
- **Copy and credentials:** final website copy and verified credentials for About. Placeholder hero photography must be replaced with licensed images.
- **Pricing:** package names, inclusions, limits and recruitment fees. The prototype shows "on consultation" only.
- **SLA calendar:** the holiday list (the sample uses national holidays only), whether a brief confirmed after a cut-off time starts the next day, and the revision rule (restart vs continue).
- **Integrations:** payment provider, payroll provider, and Google Drive model (client-owned shared drive vs TALHEX-owned, OAuth scopes).
- **Privacy:** retention periods (12 months is a placeholder), DPDP Act review of the notices and consent text, a grievance officer contact, and the deletion process.
- **Access:** whether hiring managers may see salary fields; whether client admins ever need employee identity/bank files (the prototype restricts them to the employee and TALHEX HR); MFA/SSO requirements for TALHEX staff and client admins.
- **Talent:** whether candidates may apply directly to listed roles (the prototype uses "express interest" on anonymised listings).
- **Attendance (R2):** capture method. **Tali (R4):** LLM provider and data-processing terms (the prototype is rules-based).
- **Ownership:** hosting, security ownership, and estimates.

## Not production-ready (by design)

The data store is in-memory (server) or `localStorage` (single file) and is seeded on start. Emails, Drive, payments and malware scanning are simulated: the EICAR test string is flagged as infected.
The single-file demo hashes passwords with salted SHA-256 for convenience; server mode uses scrypt.
`docs/schema.sql` shows the intended PostgreSQL design with row-level security, so tenant isolation also holds at the database layer.
