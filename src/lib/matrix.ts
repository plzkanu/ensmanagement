import { OFFICE_GROUPS } from "./types";

export type OfficeGroupKey = keyof typeof OFFICE_GROUPS;

export const GROUP_GRADES: Record<OfficeGroupKey, string[]> = {
  원자력: [
    "특급기술자",
    "고급기술자",
    "중급기술자",
    "초급기술자",
    "고급숙련기술자",
    "중급숙련기술자",
    "작업설비정비지원",
    "위탁설비정비지원",
    "TRF설비정비지원",
    "추가투입기술자",
  ],
  화력: [
    "특급기술자",
    "고급기술자",
    "중급기술자",
    "초급기술자",
    "고급숙련기술자",
    "중급숙련기술자",
    "초급숙련기술자",
    "정비보조",
    "추가투입기술자",
  ],
  기타: [
    "특급기술자",
    "고급기술자",
    "중급기술자",
    "초급기술자",
    "고급숙련기술자",
    "중급숙련기술자",
    "초급숙련기술자",
    "정비보조",
    "추가투입기술자",
  ],
  본사: ["설비개선", "PIMS", "전원공급기", "ILRT", "OH공사"],
};

export interface MatrixPerson {
  n: string;
  empNo?: string;
  pq?: boolean;
}

export interface MatrixCell {
  d: number | null;
  names: MatrixPerson[];
}

export function asMatrixCell(raw: unknown): MatrixCell {
  if (!raw || typeof raw !== "object") {
    return { d: null, names: [] };
  }
  const cell = raw as { d?: number | null; names?: MatrixPerson[] };
  return {
    d: cell.d === undefined ? null : cell.d,
    names: Array.isArray(cell.names) ? cell.names : [],
  };
}

export function gradesForGroup(group: string): string[] {
  return GROUP_GRADES[group as OfficeGroupKey] || GROUP_GRADES["원자력"];
}

export function officesForGroup(group: string): string[] {
  return OFFICE_GROUPS[group as OfficeGroupKey] || OFFICE_GROUPS["원자력"];
}

export function officeSums(
  dashboardData: Record<string, Record<string, unknown>>,
  offices: string[],
  grades: string[],
  dispatchedEmpNos: Set<string> = new Set(),
) {
  const sums: Record<
    string,
    { design: number; filled: number; rA: number; rD: number }
  > = {};
  for (const office of offices) {
    let design = 0;
    let filled = 0;
    let rA = 0;
    let rD = 0;
    for (const grade of grades) {
      const cell = asMatrixCell(dashboardData[office]?.[grade]);
      if (grade === "추가투입기술자") {
        for (const person of cell.names) {
          const emp = String(person.empNo || "");
          if (emp && dispatchedEmpNos.has(emp)) rD += 1;
          else rA += 1;
        }
        continue;
      }
      if (cell.d != null) design += cell.d;
      filled += cell.names.length;
    }
    sums[office] = { design, filled, rA, rD };
  }
  return sums;
}

/** 대시보드에 한 번도 배치되지 않은 재직 명부 인원 (사업소별) */
export function rosterMissingByOffice(
  roster: Array<{
    name: string;
    empNo: string;
    office: string;
    dept?: string;
    active?: unknown;
  }>,
  dashboardData: Record<string, Record<string, unknown>>,
  offices: string[],
  isActive: (w: {
    name: string;
    empNo: string;
    office: string;
    dept?: string;
    active?: unknown;
  }) => boolean,
) {
  const linked = new Set<string>();
  for (const office of Object.keys(dashboardData || {})) {
    const grades = dashboardData[office] || {};
    for (const grade of Object.keys(grades)) {
      const cell = asMatrixCell(grades[grade]);
      for (const p of cell.names) {
        if (p.empNo) linked.add(String(p.empNo));
      }
    }
  }
  const out: Record<
    string,
    Array<{ name: string; empNo: string; office: string; dept?: string }>
  > = {};
  for (const o of offices) out[o] = [];
  for (const r of roster) {
    if (!r.empNo || !isActive(r)) continue;
    if (!out[r.office]) continue;
    if (linked.has(String(r.empNo))) continue;
    out[r.office].push({
      name: r.name,
      empNo: String(r.empNo),
      office: r.office,
      dept: r.dept,
    });
  }
  for (const o of offices) {
    out[o].sort(
      (a, b) =>
        a.name.localeCompare(b.name, "ko") ||
        String(a.empNo).localeCompare(String(b.empNo)),
    );
  }
  return out;
}

export function isTechnicalSupportDept(dept?: string) {
  return String(dept || "")
    .replace(/\s+/g, "")
    .includes("기술지원팀");
}
