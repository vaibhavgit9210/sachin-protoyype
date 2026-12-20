-- TALHEX — proposed production schema (PostgreSQL 15+).
-- Mirrors the prototype's in-memory tables (core/db.js) and moves the critical invariants into the
-- database so they hold even if application code has a bug:
--   * tenant isolation with row-level security (RLS) keyed on company_id,
--   * one employment per application (idempotent hire),
--   * one active grant per (application, kind),
--   * append-only, hash-chained audit log,
--   * export de-duplication by content fingerprint.
-- Application code sets per-request context with:  SELECT set_config('app.user_id', $1, true), set_config('app.role', $2, true), set_config('app.company_id', $3, true);

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- ------------------------------------------------------------------ enums
CREATE TYPE role_t AS ENUM ('company_admin','hiring_manager','finance','candidate','employee','talhex_recruiter','talhex_hr','super_admin');
CREATE TYPE plan_t AS ENUM ('recruit','managed','complete');
CREATE TYPE delivery_t AS ENUM ('digital','classic','hybrid');
CREATE TYPE service_status_t AS ENUM ('pending_verification','quote_pending','active','suspended');
CREATE TYPE requirement_status_t AS ENUM ('draft','submitted','confirmed','on_hold','filled','closed','cancelled');
CREATE TYPE stage_t AS ENUM ('sourcing','screening','assessment','shortlisted','interview','offer','hired','rejected','withdrawn','closed');
CREATE TYPE grant_kind_t AS ENUM ('candidate_role','client_dossier','break_glass');
CREATE TYPE scan_status_t AS ENUM ('pending','clean','infected');
CREATE TYPE export_status_t AS ENUM ('running','completed','failed','delivered_manually');

-- ------------------------------------------------------------------ identity
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         citext NOT NULL UNIQUE,
  name          text NOT NULL,
  phone         text,
  password_hash text,                       -- scrypt/argon2id; NULL for SSO-only or invited users
  person_id     uuid,                       -- set for talent/employees
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('invited','active','disabled')),
  mfa_enrolled  boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE companies (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_name      text NOT NULL,
  display_name    text NOT NULL,
  industry        text, size text, city text, website text, about text,
  plan            plan_t NOT NULL,
  delivery        delivery_t NOT NULL DEFAULT 'digital',
  service_status  service_status_t NOT NULL DEFAULT 'quote_pending',
  drive_folder_id text,                     -- Classic/Hybrid destination (client-owned shared drive)
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- A user can hold several memberships (e.g. a hired candidate keeps the talent membership and gains an employee one).
CREATE TABLE memberships (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id),
  role          role_t NOT NULL,
  company_id    uuid REFERENCES companies(id),          -- NULL for candidate and TALHEX-wide roles
  employment_id uuid,                                    -- set for role = employee
  talhex_company_scope uuid[],                           -- recruiters/HR: companies they serve (NULL = all, HR managers only)
  title         text,
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK ((role IN ('company_admin','hiring_manager','finance','employee')) = (company_id IS NOT NULL))
);
CREATE UNIQUE INDEX memberships_unique_company_role ON memberships (user_id, company_id, role) WHERE status = 'active';

-- ------------------------------------------------------------------ talent
CREATE TABLE persons (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name   text NOT NULL,
  email       citext,
  phone       text,
  city        text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz                               -- erasure: PII nulled, row kept for legal holds/audit linkage
);
CREATE UNIQUE INDEX persons_email_unique ON persons (email) WHERE email IS NOT NULL AND deleted_at IS NULL;  -- duplicate-person detection
CREATE UNIQUE INDEX persons_phone_unique ON persons (phone) WHERE phone IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE profiles (
  person_id            uuid PRIMARY KEY REFERENCES persons(id),
  headline             text, summary text, current_employer text,
  experience_years     numeric(4,1), skills text[], education text,
  notice_period_days   int, current_ctc numeric(12,2), expected_ctc numeric(12,2),
  blocked_companies    text[] NOT NULL DEFAULT '{}',    -- candidate's "never share with" list
  talent_pool_consent  boolean NOT NULL DEFAULT false,
  privacy_notice_version text, privacy_notice_accepted_at timestamptz,
  updated_at           timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------ recruitment
CREATE TABLE requirements (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      uuid NOT NULL REFERENCES companies(id),
  ref             text NOT NULL UNIQUE,
  title           text NOT NULL,
  status          requirement_status_t NOT NULL DEFAULT 'draft',
  brief           jsonb NOT NULL,                       -- description, responsibilities, skills, salary band, etc.
  public_summary  jsonb,                                -- anonymised summary shown to candidates before shortlist
  listed_publicly boolean NOT NULL DEFAULT false,
  recruiter_user_id uuid REFERENCES users(id),
  hiring_manager_user_ids uuid[] NOT NULL DEFAULT '{}',
  confirmed_at    timestamptz,                          -- SLA clock starts the next business day
  sla_start_at    timestamptz,
  first_shortlist_at timestamptz,
  revision_pending boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sla_pauses (
  requirement_id uuid NOT NULL REFERENCES requirements(id),
  paused_from    timestamptz NOT NULL,
  paused_to      timestamptz,
  reason         text NOT NULL
);
CREATE TABLE sla_calendar_holidays (date date PRIMARY KEY, name text NOT NULL);

CREATE TABLE applications (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref              text NOT NULL UNIQUE,
  company_id       uuid NOT NULL REFERENCES companies(id),   -- denormalised for RLS
  requirement_id   uuid NOT NULL REFERENCES requirements(id),
  person_id        uuid NOT NULL REFERENCES persons(id),
  stage            stage_t NOT NULL DEFAULT 'sourcing',
  recruiter_user_id uuid REFERENCES users(id),
  consent          jsonb,                               -- {fields:{profile,cv,contact,...}, method, recorded_at, recorded_by}
  candidate_decision text CHECK (candidate_decision IN ('pending','proceed','declined')),
  dossier_dirty    boolean NOT NULL DEFAULT false,
  retention_until  date,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (requirement_id, person_id)                     -- a person is in a requirement's pipeline once
);

-- Approved, immutable dossier snapshots. Clients and Classic exports only ever read approved versions.
CREATE TABLE dossier_versions (
  application_id uuid NOT NULL REFERENCES applications(id),
  version        int NOT NULL,
  snapshot       jsonb NOT NULL,
  approved_by    uuid NOT NULL REFERENCES users(id),
  approved_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (application_id, version)
);

CREATE TABLE access_grants (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind           grant_kind_t NOT NULL,
  company_id     uuid NOT NULL REFERENCES companies(id),
  application_id uuid REFERENCES applications(id),
  user_id        uuid REFERENCES users(id),             -- break_glass holder
  purpose        text NOT NULL,
  granted_by     uuid NOT NULL REFERENCES users(id),
  granted_at     timestamptz NOT NULL DEFAULT now(),
  expires_at     timestamptz,
  revoked_at     timestamptz, revoked_by uuid REFERENCES users(id), revoke_reason text,
  CHECK (kind <> 'break_glass' OR (expires_at IS NOT NULL AND expires_at <= granted_at + interval '60 minutes'))
);
CREATE UNIQUE INDEX one_active_grant_per_app_kind ON access_grants (application_id, kind) WHERE revoked_at IS NULL AND application_id IS NOT NULL;

-- ------------------------------------------------------------------ employment
CREATE TABLE employments (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id     uuid NOT NULL REFERENCES companies(id),
  person_id      uuid NOT NULL REFERENCES persons(id),
  user_id        uuid REFERENCES users(id),
  application_id uuid UNIQUE REFERENCES applications(id), -- idempotent hire: one employment per application
  employee_code  text NOT NULL,
  title text, department text, manager_user_id uuid REFERENCES users(id),
  start_date     date NOT NULL,
  status         text NOT NULL CHECK (status IN ('pending_start','active','notice','exited')),
  idempotency_key text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, employee_code)
);
CREATE TABLE onboarding_tasks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), employment_id uuid NOT NULL REFERENCES employments(id), company_id uuid NOT NULL, title text NOT NULL, owner text NOT NULL CHECK (owner IN ('employee','company','talhex')), due_date date, status text NOT NULL DEFAULT 'pending', completed_at timestamptz, completed_by uuid);
CREATE TABLE leave_balances (employment_id uuid NOT NULL REFERENCES employments(id), company_id uuid NOT NULL, type text NOT NULL, total numeric(5,1) NOT NULL, used numeric(5,1) NOT NULL DEFAULT 0, PRIMARY KEY (employment_id, type), CHECK (used <= total));
CREATE TABLE leave_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), employment_id uuid NOT NULL REFERENCES employments(id), company_id uuid NOT NULL, type text NOT NULL, date_from date NOT NULL, date_to date NOT NULL, days numeric(5,1) NOT NULL, status text NOT NULL, decided_by uuid, decided_at timestamptz, CHECK (date_to >= date_from));

-- ------------------------------------------------------------------ documents & exports
CREATE TABLE documents (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid REFERENCES companies(id),
  person_id   uuid REFERENCES persons(id),
  employment_id uuid REFERENCES employments(id),
  kind text NOT NULL, category text NOT NULL, title text NOT NULL,
  visibility  text NOT NULL CHECK (visibility IN ('employees','company','finance','talhex_only','person','employment')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE document_versions (
  document_id uuid NOT NULL REFERENCES documents(id),
  version     int NOT NULL,
  filename    text NOT NULL, mime text NOT NULL, size_bytes int NOT NULL CHECK (size_bytes <= 5 * 1024 * 1024),
  sha256      bytea NOT NULL,
  storage_key text NOT NULL,                             -- object storage key (encrypted at rest); never a public URL
  scan_status scan_status_t NOT NULL DEFAULT 'pending',
  uploaded_by uuid REFERENCES users(id), uploaded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, version)
);
CREATE TABLE export_jobs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref          text NOT NULL UNIQUE,
  company_id   uuid NOT NULL REFERENCES companies(id),
  scope        jsonb NOT NULL,
  destination  text NOT NULL CHECK (destination IN ('zip','drive')),
  fingerprint  bytea NOT NULL,                            -- sha256(scope + approved source versions)
  status       export_status_t NOT NULL,
  attempts     int NOT NULL DEFAULT 0,
  manifest     jsonb,                                     -- files, sha256, source {type,id,version}
  requested_by uuid NOT NULL REFERENCES users(id), requested_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX export_dedup ON export_jobs (company_id, fingerprint) WHERE status IN ('completed','delivered_manually');

-- ------------------------------------------------------------------ support & audit
CREATE TABLE tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ref text NOT NULL UNIQUE, company_id uuid REFERENCES companies(id),
  requester_user_id uuid NOT NULL REFERENCES users(id), requester_role role_t NOT NULL,
  category text NOT NULL, priority text NOT NULL, status text NOT NULL, owner_user_id uuid REFERENCES users(id),
  shared_context jsonb,                                   -- only what the user agreed to share (page, Tali transcript)
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  seq         bigserial PRIMARY KEY,
  at          timestamptz NOT NULL DEFAULT now(),
  actor_user_id uuid, actor_role text, action text NOT NULL,
  resource_type text, resource_id text, company_id uuid,
  details     jsonb NOT NULL DEFAULT '{}',
  prev_hash   bytea, hash bytea NOT NULL                  -- sha256(prev_hash || canonical(entry))
);
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM PUBLIC;  -- append-only; ship hashes to WORM storage daily

-- ------------------------------------------------------------------ row-level security (tenant isolation)
CREATE FUNCTION app_role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_setting('app.role', true) $$;
CREATE FUNCTION app_company() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.company_id', true), '')::uuid $$;
CREATE FUNCTION app_user() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;

-- TALHEX staff: company must be in their scope; super admin only via an active break-glass grant.
CREATE FUNCTION talhex_can_see(c uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT CASE app_role()
    WHEN 'talhex_hr' THEN EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = app_user() AND m.role = 'talhex_hr' AND m.status = 'active' AND (m.talhex_company_scope IS NULL OR c = ANY (m.talhex_company_scope)))
    WHEN 'talhex_recruiter' THEN EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = app_user() AND m.role = 'talhex_recruiter' AND m.status = 'active' AND c = ANY (m.talhex_company_scope))
    WHEN 'super_admin' THEN EXISTS (SELECT 1 FROM access_grants g WHERE g.kind = 'break_glass' AND g.user_id = app_user() AND g.company_id = c AND g.revoked_at IS NULL AND g.expires_at > now())
    ELSE false END $$;

ALTER TABLE requirements ENABLE ROW LEVEL SECURITY;
CREATE POLICY req_company ON requirements USING (
  (app_role() IN ('company_admin') AND company_id = app_company())
  OR (app_role() = 'hiring_manager' AND company_id = app_company() AND app_user() = ANY (hiring_manager_user_ids))
  OR talhex_can_see(company_id));

-- Clients see an application only while an active client_dossier grant exists (i.e. after the shortlist gate).
ALTER TABLE applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_visibility ON applications USING (
  talhex_can_see(company_id)
  OR (app_role() IN ('company_admin','hiring_manager') AND company_id = app_company()
      AND EXISTS (SELECT 1 FROM access_grants g WHERE g.application_id = applications.id AND g.kind = 'client_dossier' AND g.revoked_at IS NULL)
      AND EXISTS (SELECT 1 FROM requirements r WHERE r.id = applications.requirement_id))   -- inherits the HM restriction via req RLS
  OR (app_role() = 'candidate' AND person_id = (SELECT person_id FROM users WHERE id = app_user())));

ALTER TABLE dossier_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY dossier_visibility ON dossier_versions USING (EXISTS (SELECT 1 FROM applications a WHERE a.id = application_id));

ALTER TABLE employments ENABLE ROW LEVEL SECURITY;
CREATE POLICY emp_visibility ON employments USING (
  talhex_can_see(company_id)
  OR (app_role() IN ('company_admin','finance') AND company_id = app_company())
  OR (app_role() = 'hiring_manager' AND company_id = app_company() AND manager_user_id = app_user())
  OR (app_role() = 'employee' AND user_id = app_user()));

ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY doc_visibility ON documents USING (
  talhex_can_see(company_id)
  OR (company_id = app_company() AND (
        (visibility IN ('employees','company') AND app_role() IN ('company_admin','hiring_manager'))
     OR (visibility = 'employees' AND app_role() = 'employee')
     OR (visibility = 'finance' AND app_role() IN ('company_admin','finance'))
     OR (visibility = 'employment' AND app_role() = 'employee' AND employment_id = (SELECT employment_id FROM memberships WHERE user_id = app_user() AND role = 'employee' AND status = 'active' LIMIT 1))))
  OR (visibility = 'person' AND person_id = (SELECT person_id FROM users WHERE id = app_user())));

ALTER TABLE export_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY export_visibility ON export_jobs USING (talhex_can_see(company_id) OR (app_role() = 'company_admin' AND company_id = app_company()));

ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
CREATE POLICY ticket_visibility ON tickets USING (
  talhex_can_see(company_id) OR requester_user_id = app_user()
  OR (app_role() = 'company_admin' AND company_id = app_company() AND requester_role IN ('company_admin','hiring_manager','finance')));  -- employee tickets stay private
