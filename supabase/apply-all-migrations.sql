-- ============================================================
-- 정비원 이력 관리 시스템 (GitHub: plzkanu/ensmanagement)
-- 테이블 접두사: ensmgmt_
--   - ens_* (예: ens_admin_change_logs) 와 무관
--   - bid_* / manage_* 등과도 무관
-- Supabase SQL Editor에서 이 파일만 실행하세요.
-- ============================================================

CREATE TABLE IF NOT EXISTS ensmgmt_users (
  id text PRIMARY KEY,
  name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'manager')),
  department text NOT NULL DEFAULT '',
  office text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  password_must_change boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ensmgmt_users DISABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS ensmgmt_users_role_idx ON ensmgmt_users (role);
CREATE INDEX IF NOT EXISTS ensmgmt_users_office_idx ON ensmgmt_users (office);

-- 기존 DB 호환: 컬럼 추가
ALTER TABLE ensmgmt_users
  ADD COLUMN IF NOT EXISTS password_must_change boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS ensmgmt_app_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL DEFAULT 'default',
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ensmgmt_app_snapshots_label_uidx
  ON ensmgmt_app_snapshots (label);

ALTER TABLE ensmgmt_app_snapshots DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_app_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ensmgmt_app_settings DISABLE ROW LEVEL SECURITY;

INSERT INTO ensmgmt_app_settings (key, value)
VALUES ('idle_timeout_minutes', '30')
ON CONFLICT (key) DO NOTHING;

-- ── 도메인 테이블 (003) ─────────────────────────────────────

CREATE TABLE IF NOT EXISTS ensmgmt_workers (
  emp_no text PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  dept text NOT NULL DEFAULT '',
  org text NOT NULL DEFAULT '',
  position text NOT NULL DEFAULT '',
  office text NOT NULL DEFAULT '',
  active text NOT NULL DEFAULT '',
  employee_class text NOT NULL DEFAULT '',
  birth_date text,
  age text,
  hire_date text,
  pq boolean NOT NULL DEFAULT false,
  assignment_grade text,
  assignment_source text,
  assignment_updated_at text,
  exit_pending boolean NOT NULL DEFAULT false,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ensmgmt_workers_office_idx ON ensmgmt_workers (office);
ALTER TABLE ensmgmt_workers DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_worker_educations (
  id text PRIMARY KEY,
  emp_no text NOT NULL,
  degree text,
  school text,
  major text,
  representative boolean NOT NULL DEFAULT false,
  source text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS ensmgmt_worker_educations_emp_idx
  ON ensmgmt_worker_educations (emp_no);
ALTER TABLE ensmgmt_worker_educations DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_qualifications (
  record_id text PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  emp_no text,
  office text NOT NULL DEFAULT '',
  item_type text NOT NULL DEFAULT '',
  acquired text,
  expiry text,
  cert_no text,
  issue_date text,
  issue_category text,
  issuer text,
  request_type text,
  history_status text,
  base_id text,
  roster_linked boolean,
  source_sheet text,
  source_note text,
  note text,
  docs jsonb NOT NULL DEFAULT '[]'::jsonb,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ensmgmt_qualifications_emp_idx ON ensmgmt_qualifications (emp_no);
CREATE INDEX IF NOT EXISTS ensmgmt_qualifications_office_idx ON ensmgmt_qualifications (office);
ALTER TABLE ensmgmt_qualifications DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_qual_requests (
  id bigint PRIMARY KEY,
  no text,
  office text,
  emp_no text,
  name text,
  item text,
  lv int,
  type text,
  date text,
  status text,
  files jsonb NOT NULL DEFAULT '[]'::jsonb,
  memo text,
  applicant_office text,
  applicant_name text,
  acq text,
  exp text,
  cno text,
  issue_date text,
  issued_at text,
  issue_category text,
  issuer text,
  reject_reason text,
  reject_date text,
  review jsonb,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ensmgmt_qual_requests DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_projects (
  id bigint PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  office text NOT NULL DEFAULT '',
  start_date text,
  end_date text,
  region text,
  plant text,
  site text,
  unit text,
  need jsonb,
  secured jsonb,
  status text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ensmgmt_projects DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_works (
  id bigint PRIMARY KEY,
  oh_id bigint,
  name text NOT NULL DEFAULT '',
  applicant text,
  start_date text,
  end_date text,
  need jsonb,
  secured jsonb,
  manager_comment text,
  status text,
  region text,
  site text,
  unit text,
  office text,
  st text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ensmgmt_works DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_work_assignments (
  id bigserial PRIMARY KEY,
  work_id bigint NOT NULL,
  request_id bigint,
  person text,
  emp_no text,
  office text,
  status text,
  start_date text,
  end_date text,
  reason text,
  cancelled_at text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS ensmgmt_work_assignments_work_idx
  ON ensmgmt_work_assignments (work_id);
ALTER TABLE ensmgmt_work_assignments DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_approvals (
  id bigint PRIMARY KEY,
  to_office text,
  from_office text,
  proj text,
  cond text,
  period text,
  status text,
  work_id bigint,
  person text,
  emp_no text,
  start_date text,
  end_date text,
  requested_at text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ensmgmt_approvals DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_matrix_cells (
  office text NOT NULL,
  grade text NOT NULL,
  design int,
  PRIMARY KEY (office, grade)
);
ALTER TABLE ensmgmt_matrix_cells DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_matrix_members (
  office text NOT NULL,
  grade text NOT NULL,
  emp_no text NOT NULL DEFAULT '',
  name text NOT NULL DEFAULT '',
  pq boolean NOT NULL DEFAULT false,
  PRIMARY KEY (office, grade, emp_no, name)
);
CREATE INDEX IF NOT EXISTS ensmgmt_matrix_members_office_idx
  ON ensmgmt_matrix_members (office);
ALTER TABLE ensmgmt_matrix_members DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_employment_history (
  key text PRIMARY KEY,
  person text,
  emp_no text,
  office text,
  reactor text,
  start_date text,
  end_date text,
  source text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS ensmgmt_employment_history_emp_idx
  ON ensmgmt_employment_history (emp_no);
ALTER TABLE ensmgmt_employment_history DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_emp_notes (
  emp_no text PRIMARY KEY,
  note text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ensmgmt_emp_notes DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_emp_na (
  emp_no text PRIMARY KEY,
  flag boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ensmgmt_emp_na DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_languages (
  emp_no text PRIMARY KEY,
  type text,
  value text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE ensmgmt_languages DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_dispatch (
  map_key text PRIMARY KEY,
  emp_no text,
  project text,
  start_date text,
  end_date text,
  work_id bigint,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE ensmgmt_dispatch DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_dispatch_history (
  id bigserial PRIMARY KEY,
  emp_no text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE ensmgmt_dispatch_history DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_transfers (
  id bigserial PRIMARY KEY,
  name text,
  emp_no text,
  old_office text,
  new_office text,
  grade text,
  done boolean NOT NULL DEFAULT false,
  processed_at text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE ensmgmt_transfers DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_exits (
  id bigserial PRIMARY KEY,
  name text,
  emp_no text,
  office text,
  dept text,
  position text,
  assignment_grade text,
  pq boolean,
  status text,
  detected_at text,
  processed_at text,
  previously_rejected_at text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE ensmgmt_exits DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_retired (
  emp_no text PRIMARY KEY,
  name text,
  office text,
  employment_status text,
  retired_at text,
  retired_date text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE ensmgmt_retired DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_activity_log (
  id bigserial PRIMARY KEY,
  t text,
  m text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE ensmgmt_activity_log DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ensmgmt_app_meta (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ensmgmt_app_meta DISABLE ROW LEVEL SECURITY;

-- PostgREST 스키마 캐시 갱신 (테이블 생성 직 API에서 바로 보이게)
NOTIFY pgrst, 'reload schema';
