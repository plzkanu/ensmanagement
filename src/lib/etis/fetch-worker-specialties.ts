import { createEtisClient, isEtisConfigured } from "./client";
import type { EtisSpecialtyRow, EtisWorkerDetail, EtisWorkerInfo } from "./types";

type SpecialtyJoin = { id: number; name: string } | null;
type GradeJoin = { id: number; name: string } | null;

function asNamedJoin(
  value: { id?: number; name?: string } | { id?: number; name?: string }[] | null | undefined,
): { id: number; name: string } | null {
  if (!value) return null;
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || row.name == null) return null;
  return { id: Number(row.id), name: String(row.name) };
}

/** 사번 정규화: 공백 제거, 숫자만이면 6자리 zero-pad (000410 등) */
export function normalizeEmpId(empNo: string): string {
  const raw = String(empNo || "").trim();
  if (!raw) return "";
  if (/^\d+$/.test(raw) && raw.length < 6) {
    return raw.padStart(6, "0");
  }
  return raw;
}

function empIdCandidates(empNo: string): string[] {
  const raw = String(empNo || "").trim();
  if (!raw) return [];
  const padded = normalizeEmpId(raw);
  const stripped = raw.replace(/^0+/, "") || "0";
  return [...new Set([raw, padded, stripped.padStart(6, "0")])];
}

/**
 * 사번(emp_id) FK로 엔지니어링협회(ETIS) 전문분야·등급을 조회합니다.
 * is_active 여부와 무관하게 emp_id에 연결된 행을 모두 반환합니다.
 */
export async function fetchEtisWorkerDetail(
  empNo: string,
): Promise<EtisWorkerDetail> {
  const candidates = empIdCandidates(empNo);
  if (!candidates.length) {
    return { profile: null };
  }

  if (!isEtisConfigured()) {
    return {
      profile: null,
      warning:
        "엔지니어링협회(ETIS) DB 설정이 없습니다. ETIS_SUPABASE_SERVICE_ROLE_KEY 또는 SUPABASE_SERVICE_ROLE_KEY를 확인하세요.",
    };
  }

  const supabase = createEtisClient();
  if (!supabase) {
    return {
      profile: null,
      warning: "엔지니어링협회(ETIS) 클라이언트 생성에 실패했습니다.",
    };
  }

  try {
    const { data: users, error: userErr } = await supabase
      .from("ens_etis_users")
      .select("emp_id,name,birth_number_front,hire_date,is_active")
      .in("emp_id", candidates)
      .limit(1);

    if (userErr) {
      return {
        profile: null,
        warning: `ETIS 사용자 조회 실패: ${userErr.message}`,
      };
    }

    const user = users?.[0];
    if (!user) {
      return { profile: null };
    }

    const empId = String(user.emp_id);

    // FK(emp_id) 기준 전체 조회 — is_active 필터하지 않음
    const { data: rows, error: specErr } = await supabase
      .from("ens_etis_user_specialties")
      .select(
        "id,is_active,specialty:ens_etis_specialties(id,name),grade:ens_etis_grades(id,name)",
      )
      .eq("emp_id", empId)
      .order("id", { ascending: true });

    if (specErr) {
      return {
        profile: null,
        warning: `ETIS 전문분야 조회 실패: ${specErr.message}`,
      };
    }

    const specialties: EtisSpecialtyRow[] = (rows || []).map((row) => {
      const specialty = asNamedJoin(row.specialty as unknown as SpecialtyJoin);
      const grade = asNamedJoin(row.grade as unknown as GradeJoin);
      return {
        id: Number(row.id),
        specialtyName: specialty?.name || "-",
        gradeName: grade?.name || "-",
        isActive: row.is_active === true,
      };
    });

    const profile: EtisWorkerInfo = {
      empId,
      name: String(user.name || ""),
      birthNumberFront: String(user.birth_number_front || ""),
      hireDate: user.hire_date ? String(user.hire_date) : null,
      isActive: user.is_active === true,
      specialties,
    };

    return { profile };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e ?? "unknown");
    return {
      profile: null,
      warning: `ETIS 조회 오류: ${message}`,
    };
  }
}

