import type { ApprovalRequest, WorkAssignment, WorkRequest } from "./types";

export function needCount(work: WorkRequest): number {
  const n = work.need;
  if (typeof n === "number") return Math.max(0, n);
  if (n && typeof n === "object") {
    return Object.values(n).reduce((a, b) => a + Number(b || 0), 0);
  }
  return 0;
}

export function activeAssignments(work: WorkRequest): WorkAssignment[] {
  return (work.assignments || []).filter((a) =>
    ["승인", "대기", "재승인대기", "일정변경 승인대기", "공사일정 재입력대기"].includes(
      a.status,
    ),
  );
}

export function recalcWork(work: WorkRequest) {
  work.assignments = work.assignments || [];
  const secured = work.assignments.filter((a) => a.status === "승인").length;
  work.secured = secured;
  const need = needCount(work);
  if (need <= 0) {
    work.status = secured > 0 ? "일부확보" : work.status || "요청";
  } else if (secured >= need) {
    work.status = "충족";
  } else if (secured > 0) {
    work.status = "일부확보";
  } else {
    work.status = work.status === "요청취소" ? "요청취소" : "미충족";
  }
}

export function datesOverlap(
  s1: string,
  e1: string,
  s2: string,
  e2: string,
): boolean {
  if (!s1 || !e1 || !s2 || !e2) return false;
  return !(e1 < s2 || e2 < s1);
}

export function periodLabel(start: string, end: string) {
  if (!start || !end) return "";
  const fmt = (v: string) => {
    const [, m, d] = v.split("-");
    return `${m}.${d}`;
  };
  return `${fmt(start)}~${fmt(end)}`;
}

export function toApprovalFromAssignment(input: {
  id: number;
  to: string;
  from: string;
  proj: string;
  workId: number;
  person: string;
  empNo: string;
  start: string;
  end: string;
  cond?: string;
}): ApprovalRequest {
  return {
    id: input.id,
    to: input.to,
    from: input.from,
    proj: input.proj,
    cond: input.cond || "",
    period: periodLabel(input.start, input.end),
    status: "대기",
    workId: input.workId,
    person: input.person,
    empNo: input.empNo,
    start: input.start,
    end: input.end,
    requestedAt: new Date().toISOString(),
  };
}
