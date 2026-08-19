-- 앱 도메인 스냅샷 (로컬 JSON → Supabase 이전용)
-- 대용량 명부·자격은 JSONB 스냅샷으로 우선 저장하고, 이후 정규화 가능

CREATE TABLE IF NOT EXISTS ens_app_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL DEFAULT 'default',
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ens_app_snapshots_label_uidx
  ON ens_app_snapshots (label);

ALTER TABLE ens_app_snapshots DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS ens_app_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ens_app_settings DISABLE ROW LEVEL SECURITY;

INSERT INTO ens_app_settings (key, value)
VALUES ('idle_timeout_minutes', '30')
ON CONFLICT (key) DO NOTHING;
