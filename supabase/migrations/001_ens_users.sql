-- 정비원 이력 관리 시스템 — 사용자 계정
CREATE TABLE IF NOT EXISTS ens_users (
  id text PRIMARY KEY,
  name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'manager')),
  department text NOT NULL DEFAULT '',
  office text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ens_users DISABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS ens_users_role_idx ON ens_users (role);
CREATE INDEX IF NOT EXISTS ens_users_office_idx ON ens_users (office);
