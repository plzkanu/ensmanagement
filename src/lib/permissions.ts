import type { SessionUser, Worker } from "./types";

export function isWorkerActive(worker: Worker | null | undefined): boolean {
  if (!worker) return false;
  const v = worker.active as unknown;
  if (v === false || v === 0 || v === "0") return false;
  if (v === true || v === 1 || v === "1") return true;
  const s = String(v ?? "").trim();
  if (!s) return true;
  if (/(퇴사|퇴직|휴직|비활성|inactive|false)/i.test(s)) return false;
  return true;
}

export function canEditOffice(
  session: SessionUser | null,
  office: string,
): boolean {
  if (!session) return false;
  if (session.role === "admin") return true;
  return Boolean(session.office) && session.office === office;
}

export function assertCanEditOffice(
  session: SessionUser,
  office: string,
  message = "해당 사업소 데이터만 수정할 수 있습니다.",
) {
  if (!canEditOffice(session, office)) {
    throw new Error(message);
  }
}

export function canManageApprovals(
  session: SessionUser,
  requestToOffice: string,
): boolean {
  if (session.role === "admin") return true;
  return session.office === requestToOffice;
}
