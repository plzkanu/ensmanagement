import type { AppData, EmploymentHistory, WorkRequest } from "./types";
import { needCount } from "./assignments";

export function projectStatusByDate(
  start: string,
  end: string,
  today = new Date(),
): "진행중" | "예정" | "완료" {
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return "예정";
  if (t0 > e) return "완료";
  if (t0 < s) return "예정";
  return "진행중";
}

export function ganttBarStyle(start: string, end: string, year: number) {
  const yearStart = new Date(year, 0, 1).getTime();
  const yearEnd = new Date(year, 11, 31).getTime();
  const s = Math.max(new Date(`${start}T00:00:00`).getTime(), yearStart);
  const e = Math.min(new Date(`${end}T00:00:00`).getTime(), yearEnd);
  if (e < yearStart || s > yearEnd || e < s) {
    return { left: "0%", width: "0%", visible: false };
  }
  const span = yearEnd - yearStart || 1;
  const left = ((s - yearStart) / span) * 100;
  const width = Math.max(0.8, ((e - s) / span) * 100);
  return { left: `${left}%`, width: `${width}%`, visible: true };
}

export function activeWorksForGantt(works: WorkRequest[], withinDays = 90) {
  const today = new Date();
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const limit = new Date(t0);
  limit.setDate(limit.getDate() + withinDays);

  return works
    .filter((w) => {
      if (!w?.s || !w?.e) return false;
      if (w.status === "요청취소" || w.cancelled) return false;
      const state = projectStatusByDate(w.s, w.e, today);
      (w as WorkRequest & { __dashState?: string }).__dashState = state;
      const start = new Date(`${w.s}T00:00:00`);
      return state === "진행중" || (start >= t0 && start <= limit);
    })
    .sort((a, b) => {
      const ar =
        (a as WorkRequest & { __dashState?: string }).__dashState === "진행중"
          ? 0
          : 1;
      const br =
        (b as WorkRequest & { __dashState?: string }).__dashState === "진행중"
          ? 0
          : 1;
      return ar - br || String(a.s).localeCompare(String(b.s));
    });
}

export function workProgress(work: WorkRequest) {
  const state = projectStatusByDate(work.s, work.e);
  const start = new Date(`${work.s}T00:00:00`);
  const end = new Date(`${work.e}T00:00:00`);
  const today = new Date();
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const total = Math.max(1, end.getTime() - start.getTime());
  const elapsed = Math.max(0, Math.min(total, t0.getTime() - start.getTime()));
  const progress = state === "진행중" ? Math.round((elapsed / total) * 100) : 0;
  const dday =
    state === "진행중"
      ? Math.max(0, Math.ceil((end.getTime() - t0.getTime()) / 86400000))
      : Math.max(0, Math.ceil((start.getTime() - t0.getTime()) / 86400000));
  const need = needCount(work);
  const secured =
    typeof work.secured === "number"
      ? work.secured
      : (work.assignments || []).filter((a) => a.status === "승인").length;
  return { state, progress, dday, need, secured };
}

export function employmentYears(
  history: EmploymentHistory[],
  empNo: string,
  opts?: { office?: string; reactor?: string },
) {
  const rows = history.filter((h) => String(h.empNo) === String(empNo));
  let days = 0;
  for (const h of rows) {
    if (opts?.office && h.office !== opts.office) continue;
    if (opts?.reactor && h.reactor !== opts.reactor) continue;
    if (!h.start) continue;
    const s = new Date(h.start);
    const e = h.end ? new Date(h.end) : new Date();
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) continue;
    days += Math.max(0, (e.getTime() - s.getTime()) / 86400000);
  }
  return Math.round((days / 365.25) * 10) / 10;
}

export function downloadTextFile(
  filename: string,
  content: string,
  mime = "text/plain;charset=utf-8",
) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function toCsv(rows: Array<Record<string, unknown>>, headers: string[]) {
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return [headers.join(",")]
    .concat(rows.map((r) => headers.map((h) => esc(r[h])).join(",")))
    .join("\n");
}

export function buildBackupPayload(data: AppData) {
  return {
    format: "ens-management-backup-v1",
    exportedAt: new Date().toISOString(),
    data,
  };
}
