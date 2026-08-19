-- 정비원 이력 관리 (ensmanagement) — 사용자
-- 접두사 ensmgmt_ : 동일 Supabase의 ens_* / bid_* / manage_* 등과 충돌 방지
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
