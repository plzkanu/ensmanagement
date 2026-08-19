-- 정비원 이력 관리 (ensmanagement) — 앱 스냅샷·설정
-- 접두사 ensmgmt_ : 동일 Supabase의 다른 앱 테이블과 충돌 방지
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
