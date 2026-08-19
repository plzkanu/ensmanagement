import type {
  AppData,
  EmployeeExitPending,
  OfficeTransferPending,
  Worker,
} from "./types";

export type MatrixPerson = { n: string; empNo?: string; pq?: boolean };

export function ensureMatrixCell(
  data: AppData,
  office: string,
  grade: string,
): { d: number | null; names: MatrixPerson[] } {
  if (!data.dashboardData[office]) data.dashboardData[office] = {};
  const raw = data.dashboardData[office][grade];
  if (!raw || typeof raw !== "object") {
    const cell = { d: null as number | null, names: [] as MatrixPerson[] };
    data.dashboardData[office][grade] = cell;
    return cell;
  }
  const cell = raw as { d?: number | null; names?: MatrixPerson[] };
  if (!Array.isArray(cell.names)) cell.names = [];
  if (cell.d === undefined) cell.d = null;
  data.dashboardData[office][grade] = cell;
  return cell as { d: number | null; names: MatrixPerson[] };
}

export function findDashboardWorker(
  data: AppData,
  name: string,
  empNo: string,
  preferredOffice?: string,
): { o: string; g: string; w: MatrixPerson } | null {
  const offices = preferredOffice
    ? [preferredOffice, ...Object.keys(data.dashboardData || {})]
    : Object.keys(data.dashboardData || {});
  const seen = new Set<string>();
  for (const office of offices) {
    if (!office || seen.has(office)) continue;
    seen.add(office);
    const grades = data.dashboardData[office] || {};
    for (const grade of Object.keys(grades)) {
      const cell = ensureMatrixCell(data, office, grade);
      const w = cell.names.find(
        (p) =>
          (empNo && String(p.empNo || "") === String(empNo)) ||
          (!empNo && p.n === name),
      );
      if (w) return { o: office, g: grade, w };
    }
  }
  return null;
}

export function removeFromDashboard(
  data: AppData,
  empNo: string,
  name?: string,
) {
  for (const office of Object.keys(data.dashboardData || {})) {
    const grades = data.dashboardData[office] || {};
    for (const grade of Object.keys(grades)) {
      const cell = ensureMatrixCell(data, office, grade);
      cell.names = cell.names.filter(
        (p) =>
          !(
            (empNo && String(p.empNo || "") === String(empNo)) ||
            (!empNo && name && p.n === name)
          ),
      );
    }
  }
}

/** 명부(사업소·투입등급) 기준으로 대시보드 매트릭스 위치를 맞춤 */
export function syncWorkerDashboardFromRoster(data: AppData, worker: Worker) {
  const empNo = String(worker.empNo || "");
  const found = findDashboardWorker(data, worker.name, empNo);
  const grade =
    String(worker.assignmentGrade || found?.g || "미등록").trim() || "미등록";
  const pq = !!worker.pq || !!found?.w.pq;
  removeFromDashboard(data, empNo, worker.name);
  if (!worker.office) return;
  const cell = ensureMatrixCell(data, worker.office, grade);
  const dup = cell.names.some(
    (p) =>
      (empNo && String(p.empNo || "") === empNo) || p.n === worker.name,
  );
  if (!dup) {
    cell.names.push({ n: worker.name, empNo: empNo || undefined, pq });
  }
}

export function detectEmployeeExits(
  oldRoster: Worker[],
  newRoster: Worker[],
  previousExits: EmployeeExitPending[],
): EmployeeExitPending[] {
  const newEmp = new Set(
    (newRoster || [])
      .map((r) => String(r.empNo || ""))
      .filter(Boolean),
  );
  const prev = new Map(
    (previousExits || []).map((x) => [String(x.empNo), x] as const),
  );
  const active: EmployeeExitPending[] = [];
  for (const r of oldRoster || []) {
    const empNo = String(r.empNo || "");
    if (!empNo || newEmp.has(empNo)) continue;
    const old = prev.get(empNo);
    active.push({
      name: r.name,
      empNo,
      office: r.office || "",
      dept: r.dept || "",
      position: r.position || "",
      assignmentGrade: String(r.assignmentGrade || ""),
      pq: !!r.pq,
      status: "pending",
      detectedAt: new Date().toISOString(),
      previouslyRejectedAt:
        old && old.status === "rejected"
          ? old.processedAt || old.detectedAt || ""
          : "",
    });
  }
  return active;
}

export function detectOfficeTransfers(
  data: AppData,
  oldRoster: Worker[],
  newRoster: Worker[],
): OfficeTransferPending[] {
  const byEmp = new Map(
    (oldRoster || [])
      .filter((r) => r.empNo)
      .map((r) => [String(r.empNo), r] as const),
  );
  const list: OfficeTransferPending[] = [];
  for (const r of newRoster || []) {
    const old = r.empNo ? byEmp.get(String(r.empNo)) : undefined;
    if (!old || !old.office || old.office === r.office) continue;
    const d = findDashboardWorker(data, r.name, String(r.empNo), old.office);
    if (!d || d.o === r.office) continue;
    list.push({
      name: r.name,
      empNo: String(r.empNo || ""),
      oldOffice: d.o,
      newOffice: r.office,
      grade: d.g,
      done: false,
    });
  }
  return list;
}
