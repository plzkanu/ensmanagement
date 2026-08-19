export type UserRole = "admin" | "manager";

export interface User {
  id: string;
  passwordHash: string;
  name: string;
  department: string;
  /** 관리자 또는 사업소 공무팀장 */
  role: UserRole;
  /** manager일 때 담당 사업소 (예: 월성1) */
  office: string;
  active: boolean;
  /** 임시/초기화 비밀번호 — 로그인 시 변경 강제 */
  passwordMustChange?: boolean;
  createdAt: string;
}

export interface UserPublic {
  id: string;
  name: string;
  department: string;
  role: UserRole;
  office: string;
  active: boolean;
  passwordMustChange: boolean;
  createdAt: string;
}

export interface SessionUser {
  id: string;
  name: string;
  department: string;
  role: UserRole;
  office: string;
}

export function toPublicUser(user: User): UserPublic {
  return {
    id: user.id,
    name: user.name,
    department: user.department ?? "",
    role: user.role,
    office: user.office ?? "",
    active: user.active,
    passwordMustChange: user.passwordMustChange === true,
    createdAt: user.createdAt,
  };
}

export interface Worker {
  name: string;
  empNo: string;
  dept: string;
  org: string;
  position: string;
  office: string;
  /** boolean 또는 "재직자"/"퇴사자" 등 원본 문자열 */
  active: boolean | string;
  employeeClass: string;
  birthDate?: string;
  age?: number | string;
  assignmentGrade?: string;
  hireDate?: string;
  pq?: boolean;
  [key: string]: unknown;
}

export interface ProjectSchedule {
  id: number;
  region?: string;
  plant?: string;
  site?: string;
  unit?: string;
  n: string;
  o: string;
  s: string;
  e: string;
  need?: number | Record<string, number>;
  secured?: number | Record<string, number>;
  st?: string;
  [key: string]: unknown;
}

export interface WorkAssignment {
  requestId?: number;
  person: string;
  empNo: string;
  office: string;
  status: string;
  start?: string;
  end?: string;
  reason?: string;
  cancelledAt?: string;
}

export interface WorkRequest {
  id: number;
  ohId?: number;
  n: string;
  applicant?: string;
  s: string;
  e: string;
  need?: number | Record<string, number>;
  secured?: number | Record<string, number>;
  assignments?: WorkAssignment[];
  managerComment?: string;
  status?: string;
  [key: string]: unknown;
}

export interface ApprovalRequest {
  id: number;
  to: string;
  from: string;
  proj: string;
  cond?: string;
  period?: string;
  status: string;
  [key: string]: unknown;
}

export interface Qualification {
  n: string;
  sn?: string;
  o: string;
  it: string;
  acq?: string;
  e?: string;
  cno?: string;
  issueDate?: string;
  issueCategory?: string;
  issuer?: string;
  _recordId?: string;
  _baseId?: string;
  historyStatus?: string;
  requestType?: string;
  [key: string]: unknown;
}

export interface EmploymentHistory {
  key: string;
  person: string;
  empNo: string;
  office: string;
  reactor?: string;
  start?: string;
  end?: string;
  source?: string;
}

export interface EmployeeExitPending {
  name: string;
  empNo: string;
  office: string;
  dept?: string;
  position?: string;
  assignmentGrade?: string;
  pq?: boolean;
  status: "pending" | "approved" | "rejected";
  detectedAt: string;
  processedAt?: string;
  previouslyRejectedAt?: string;
}

export interface OfficeTransferPending {
  name: string;
  empNo: string;
  oldOffice: string;
  newOffice: string;
  grade: string;
  done: boolean;
  processedAt?: string;
}

export interface RetiredEmployee extends Worker {
  employmentStatus?: string;
  retiredAt?: string;
  retiredDate?: string;
}

export type QualRequestStatus = "검토중" | "발급" | "반려";

export interface QualRequest {
  id: number;
  no: string;
  o: string;
  sn: string;
  n: string;
  item: string;
  lv: number;
  type: string;
  date: string;
  status: QualRequestStatus;
  files?: string[];
  memo?: string;
  applicantOffice?: string;
  applicantName?: string;
  acq?: string;
  exp?: string;
  cno?: string;
  issueDate?: string;
  issuedAt?: string;
  issueCategory?: string;
  issuer?: string;
  rejectReason?: string;
  rejectDate?: string;
  review?: {
    date?: string;
    score?: string;
    exam?: string;
    examDate?: string;
    appr?: string;
    apprDate?: string;
    result?: string;
    note?: string;
  };
}

export interface AppData {
  meta?: Record<string, unknown>;
  roster: Worker[];
  languages: Record<string, { type?: string; value?: string }>;
  transfers: OfficeTransferPending[];
  exits: EmployeeExitPending[];
  retired: RetiredEmployee[];
  dashboardData: Record<string, Record<string, unknown>>;
  projects: ProjectSchedule[];
  works: WorkRequest[];
  requests: ApprovalRequest[];
  dispatch: Record<string, unknown>;
  dispatchHistory: unknown[];
  log: Array<{ t?: string; m?: string }>;
  qualifications: Qualification[];
  qualRequests: QualRequest[];
  empNotes: Record<string, string>;
  empNA: Record<string, unknown>;
  employmentHistory: EmploymentHistory[];
}

export const OFFICE_GROUPS: Record<string, string[]> = {
  원자력: [
    "월성1",
    "월성3",
    "고리1",
    "고리3",
    "한빛1",
    "한울1",
    "신한울1",
    "신한울1발MMIS",
    "새울1MMIS",
  ],
  화력: ["당진", "고성", "하동", "삼천포", "여수"],
  기타: [
    "새울1RMS",
    "월성3RMS",
    "고리3RMS",
    "한울RMS",
    "환경공단계측",
    "환경공단ERMS",
  ],
  본사: ["정비기술센터"],
};

export const NUCLEAR_GRADES = [
  "특급",
  "고급",
  "중급",
  "초급",
  "기사",
  "기능사",
] as const;
