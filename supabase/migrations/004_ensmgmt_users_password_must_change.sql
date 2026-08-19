-- 비밀번호 최초/초기화 후 변경 강제
ALTER TABLE ensmgmt_users
  ADD COLUMN IF NOT EXISTS password_must_change boolean NOT NULL DEFAULT false;

NOTIFY pgrst, 'reload schema';
