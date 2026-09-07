import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseTlsInsecure } from "@/lib/supabase/config";
import { applySupabaseTlsBypassIfConfigured } from "@/lib/supabase/fetch";

/**
 * 엔지니어링협회(ETIS) 테이블 — 동일 Supabase 프로젝트의 ens_etis_* 테이블.
 * ETIS_* 미설정 시 기본 SUPABASE_* 를 사용합니다.
 */
export function isEtisConfigured() {
  const url =
    process.env.ETIS_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.ETIS_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(url?.trim() && key?.trim());
}

export function createEtisClient(): SupabaseClient | null {
  const url = (
    process.env.ETIS_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  ).trim();
  const key = (
    process.env.ETIS_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();

  if (!url || !key) return null;

  applySupabaseTlsBypassIfConfigured();
  if (isSupabaseTlsInsecure()) {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
