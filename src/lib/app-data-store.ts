import fs from "fs";
import path from "path";
import type {
  AppData,
  ApprovalRequest,
  EmployeeExitPending,
  OfficeTransferPending,
  ProjectSchedule,
  Qualification,
  QualRequest,
  WorkRequest,
  Worker,
} from "./types";
import { isWorkerActive } from "./permissions";
import {
  datesOverlap,
  recalcWork,
  toApprovalFromAssignment,
} from "./assignments";
import { languageToToeic } from "./language";
import {
  detectEmployeeExits,
  detectOfficeTransfers,
  ensureMatrixCell,
  removeFromDashboard,
  syncWorkerDashboardFromRoster,
} from "./roster-detect";
import {
  add3YearsMinus1,
  qDday,
  qIssuerName,
  qItCode,
  qRequestCategory,
  todayYmd,
} from "./qual-workflow";
import {
  buildPortableHtml,
  nextPortableVersion,
} from "./portable-export";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerClient } from "@/lib/supabase/server";
import { formatSupabaseNetworkError } from "@/lib/supabase/fetch";

const SEED_FILE = path.join(process.cwd(), "data", "seed", "app-data.json");
const RUNTIME_FILE = path.join(
  process.cwd(),
  "data",
  "runtime",
  "app-data.json",
);
const SNAPSHOT_LABEL = "default";

/** 요청 간 재사용 — Supabase/파일에서 로드한 스냅샷 */
let memoryCache: AppData | null = null;

function emptyData(): AppData {
  return {
    roster: [],
    languages: {},
    transfers: [],
    exits: [],
    retired: [],
    dashboardData: {},
    projects: [],
    works: [],
    requests: [],
    dispatch: {},
    dispatchHistory: [],
    log: [],
    qualifications: [],
    qualRequests: [],
    empNotes: {},
    empNA: {},
    employmentHistory: [],
  };
}

function ensureRuntimeDir() {
  fs.mkdirSync(path.dirname(RUNTIME_FILE), { recursive: true });
}

function readJson(file: string): AppData | null {
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as AppData;
  } catch {
    return null;
  }
}

function normalizeAppData(raw: AppData | null | undefined): AppData {
  if (!raw || typeof raw !== "object") return emptyData();
  return {
    ...emptyData(),
    ...raw,
    roster: raw.roster || [],
    languages: raw.languages || {},
    transfers: (raw.transfers || []) as OfficeTransferPending[],
    exits: (raw.exits || []) as EmployeeExitPending[],
    retired: raw.retired || [],
    dashboardData: raw.dashboardData || {},
    projects: raw.projects || [],
    works: raw.works || [],
    requests: raw.requests || [],
    dispatch: raw.dispatch || {},
    dispatchHistory: raw.dispatchHistory || [],
    log: raw.log || [],
    qualifications: raw.qualifications || [],
    qualRequests: (raw.qualRequests || []) as QualRequest[],
    empNotes: raw.empNotes || {},
    empNA: raw.empNA || {},
    employmentHistory: raw.employmentHistory || [],
  };
}

function writeLocalRuntime(data: AppData) {
  ensureRuntimeDir();
  fs.writeFileSync(RUNTIME_FILE, JSON.stringify(data), "utf8");
}

async function loadFromSupabase(): Promise<AppData | null> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("ensmgmt_app_snapshots")
    .select("payload")
    .eq("label", SNAPSHOT_LABEL)
    .maybeSingle();
  if (error) {
    throw new Error(formatSupabaseNetworkError(error.message));
  }
  if (!data?.payload) return null;
  return normalizeAppData(data.payload as AppData);
}

async function saveToSupabase(data: AppData) {
  const supabase = createServerClient();
  const { error } = await supabase.from("ensmgmt_app_snapshots").upsert(
    {
      label: SNAPSHOT_LABEL,
      payload: data,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "label" },
  );
  if (error) {
    throw new Error(formatSupabaseNetworkError(error.message));
  }
}

export function invalidateAppDataCache() {
  memoryCache = null;
}

/** 런타임 데이터가 없으면 시드에서 복사. Supabase 설정 시 클라우드가 원본. */
export async function loadAppData(): Promise<AppData> {
  if (memoryCache) return memoryCache;

  if (isSupabaseConfigured()) {
    try {
      const remote = await loadFromSupabase();
      if (remote) {
        memoryCache = remote;
        writeLocalRuntime(remote);
        return memoryCache;
      }
      const seed = normalizeAppData(readJson(SEED_FILE) || emptyData());
      await saveToSupabase(seed);
      writeLocalRuntime(seed);
      memoryCache = seed;
      return memoryCache;
    } catch (error) {
      // 테이블 미생성 등 — 로컬로 폴백하지 않고 원인을 드러냄
      throw error;
    }
  }

  ensureRuntimeDir();
  const runtime = readJson(RUNTIME_FILE);
  if (runtime) {
    memoryCache = normalizeAppData(runtime);
    return memoryCache;
  }

  const seed = readJson(SEED_FILE);
  if (seed) {
    const normalized = normalizeAppData(seed);
    writeLocalRuntime(normalized);
    memoryCache = normalized;
    return memoryCache;
  }
  memoryCache = emptyData();
  return memoryCache;
}

export async function saveAppData(data: AppData) {
  memoryCache = data;
  if (isSupabaseConfigured()) {
    await saveToSupabase(data);
  }
  writeLocalRuntime(data);
}

export async function mutateAppData(
  mutator: (data: AppData) => void,
): Promise<AppData> {
  const data = await loadAppData();
  mutator(data);
  await saveAppData(data);
  return data;
}

export function appendLog(data: AppData, message: string) {
  const stamp = new Date().toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  data.log = data.log || [];
  data.log.push({ t: stamp, m: message });
}

export function getDashboardSummary(data: AppData) {
  const offices = Object.keys(data.dashboardData || {});
  const activeWorkers = data.roster.filter((w) => isWorkerActive(w)).length;
  const pendingApprovals = data.requests.filter((r) =>
    isPendingStatus(r.status),
  ).length;
  const activeProjects = data.projects.filter((p) => {
    const end = p.e ? new Date(p.e) : null;
    return !end || end >= new Date();
  }).length;

  return {
    officeCount: offices.length,
    workerCount: data.roster.length,
    activeWorkers,
    projectCount: data.projects.length,
    activeProjects,
    workCount: data.works.length,
    qualificationCount: data.qualifications.length,
    pendingApprovals,
    logCount: data.log.length,
  };
}

export function isPendingStatus(status: string | undefined) {
  const s = String(status || "").toLowerCase();
  if (!s) return true;
  if (/(승인|approv|반려|거부|reject|취소|cancel)/.test(s)) return false;
  return /(대기|요청|pending|대기중)/.test(s) || s === "대기";
}

export function filterRoster(
  data: AppData,
  opts: { q?: string; office?: string; activeOnly?: boolean },
) {
  const q = (opts.q || "").trim().toLowerCase();
  return data.roster.filter((w) => {
    if (opts.office && w.office !== opts.office) return false;
    if (opts.activeOnly && !isWorkerActive(w)) return false;
    if (!q) return true;
    const hay = [w.name, w.empNo, w.dept, w.office, w.position, w.org]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

function nextNumericId(items: Array<{ id?: number }>, fallback: number) {
  const max = items.reduce(
    (acc, item) => Math.max(acc, Number(item.id) || 0),
    0,
  );
  return Math.max(max + 1, fallback);
}

export async function updateWorker(
  empNo: string,
  patch: Partial<Worker>,
  actorName: string,
): Promise<Worker> {
  let updated: Worker | null = null;
  await mutateAppData((data) => {
    const idx = data.roster.findIndex(
      (w) => String(w.empNo) === String(empNo),
    );
    if (idx < 0) throw new Error("정비원을 찾을 수 없습니다.");
    const prev = data.roster[idx];
    updated = {
      ...prev,
      ...patch,
      empNo: prev.empNo,
      name: patch.name?.trim() || prev.name,
    };
    data.roster[idx] = updated;
    appendLog(
      data,
      `${actorName}: 정비원 ${updated.name}(${updated.empNo}) 정보 수정`,
    );
  });
  return updated!;
}

export async function upsertQualification(
  input: Qualification,
  actorName: string,
  recordId?: string,
): Promise<Qualification> {
  let saved: Qualification | null = null;
  await mutateAppData((data) => {
    const id =
      recordId ||
      input._recordId ||
      `Q|${input.sn || ""}|${input.it}|${input.cno || ""}|${Date.now()}`;
    const payload: Qualification = {
      ...input,
      n: input.n.trim(),
      o: input.o.trim(),
      it: input.it.trim(),
      sn: String(input.sn || "").trim(),
      _recordId: String(id),
      _baseId: String(input._baseId || id),
      historyStatus: input.historyStatus || "현재유효",
    };

    const idx = data.qualifications.findIndex(
      (q) => String(q._recordId) === String(id),
    );
    if (idx >= 0) {
      data.qualifications[idx] = {
        ...data.qualifications[idx],
        ...payload,
      };
      saved = data.qualifications[idx];
      appendLog(
        data,
        `${actorName}: 자격 수정 ${saved.n} · ${saved.it} (${saved.o})`,
      );
    } else {
      data.qualifications.push(payload);
      saved = payload;
      appendLog(
        data,
        `${actorName}: 자격 등록 ${saved.n} · ${saved.it} (${saved.o})`,
      );
    }
  });
  return saved!;
}

export async function deleteQualification(recordId: string, actorName: string) {
  await mutateAppData((data) => {
    const idx = data.qualifications.findIndex(
      (q) => String(q._recordId) === String(recordId),
    );
    if (idx < 0) throw new Error("자격 기록을 찾을 수 없습니다.");
    const [removed] = data.qualifications.splice(idx, 1);
    appendLog(
      data,
      `${actorName}: 자격 삭제 ${removed.n} · ${removed.it} (${removed.o})`,
    );
  });
}

export async function upsertProject(
  input: Partial<ProjectSchedule> & {
    n: string;
    o: string;
    s: string;
    e: string;
  },
  actorName: string,
): Promise<ProjectSchedule> {
  let saved: ProjectSchedule | null = null;
  await mutateAppData((data) => {
    if (input.id) {
      const idx = data.projects.findIndex((p) => p.id === input.id);
      if (idx < 0) throw new Error("프로젝트를 찾을 수 없습니다.");
      data.projects[idx] = { ...data.projects[idx], ...input };
      saved = data.projects[idx];
      appendLog(data, `${actorName}: 프로젝트 수정 ${saved.n}`);
    } else {
      const id = nextNumericId(data.projects, 100);
      saved = {
        id,
        region: input.region || "국내",
        plant: input.plant || "",
        site: input.site || "",
        unit: input.unit || "",
        n: input.n.trim(),
        o: input.o.trim(),
        s: input.s,
        e: input.e,
        need: input.need ?? 0,
        st: input.st || "진행",
      };
      data.projects.push(saved);
      appendLog(data, `${actorName}: 프로젝트 등록 ${saved.n}`);
    }
  });
  return saved!;
}

export async function createWorkRequest(
  input: {
    n: string;
    o?: string;
    ohId?: number;
    applicant?: string;
    s: string;
    e: string;
    need?: number;
    managerComment?: string;
  },
  actorName: string,
): Promise<WorkRequest> {
  let saved: WorkRequest | null = null;
  await mutateAppData((data) => {
    const id = nextNumericId(data.works, 8000);
    saved = {
      id,
      ohId: input.ohId,
      n: input.n.trim(),
      applicant: input.applicant || actorName,
      s: input.s,
      e: input.e,
      need: input.need ?? 1,
      secured: 0,
      assignments: [],
      managerComment: input.managerComment || "",
      status: "요청",
    };
    data.works.push(saved);
    appendLog(data, `${actorName}: 공사 요청 등록 ${saved.n}`);
  });
  return saved!;
}

export async function createApprovalRequest(
  input: {
    to: string;
    from: string;
    proj: string;
    cond?: string;
    period?: string;
  },
  actorName: string,
): Promise<ApprovalRequest> {
  let saved: ApprovalRequest | null = null;
  await mutateAppData((data) => {
    const id = nextNumericId(data.requests, 1);
    saved = {
      id,
      to: input.to.trim(),
      from: input.from.trim(),
      proj: input.proj.trim(),
      cond: input.cond || "",
      period: input.period || "",
      status: "대기",
    };
    data.requests.push(saved);
    appendLog(
      data,
      `${actorName}: 인력지원 요청 ${saved.from} → ${saved.to} (${saved.proj})`,
    );
  });
  return saved!;
}

export async function setApprovalStatus(
  id: number,
  status: "승인" | "반려" | "취소",
  actorName: string,
): Promise<ApprovalRequest> {
  let saved: ApprovalRequest | null = null;
  await mutateAppData((data) => {
    const idx = data.requests.findIndex((r) => r.id === id);
    if (idx < 0) throw new Error("요청을 찾을 수 없습니다.");
    data.requests[idx] = { ...data.requests[idx], status };
    saved = data.requests[idx];

    const workId = Number(saved.workId || 0);
    const empNo = String(saved.empNo || "");
    if (workId) {
      const work = data.works.find((w) => w.id === workId);
      if (work) {
        work.assignments = work.assignments || [];
        const assignment = work.assignments.find(
          (a) =>
            a.requestId === id ||
            (empNo && String(a.empNo) === empNo && a.status === "대기"),
        );
        if (assignment) {
          assignment.status = status === "승인" ? "승인" : status;
        }
        recalcWork(work);
      }
    }

    if (status === "승인" && empNo) {
      data.dispatch[`E:${empNo}`] = {
        p: saved.proj,
        s: saved.start || "",
        e: saved.end || "",
        empNo,
        workId,
      };
    }
    if ((status === "반려" || status === "취소") && empNo) {
      const key = `E:${empNo}`;
      const current = data.dispatch[key] as { workId?: number } | undefined;
      if (current && (!workId || current.workId === workId)) {
        delete data.dispatch[key];
      }
    }

    appendLog(
      data,
      `${actorName}: 인력지원 요청 #${id} ${status} (${saved.proj})`,
    );
  });
  return saved!;
}

export async function assignWorkersToWork(
  workId: number,
  picks: Array<{ empNo: string; person: string; office: string }>,
  actor: { name: string; role: string; office: string },
  cond?: string,
): Promise<{ work: WorkRequest; created: number }> {
  let result: { work: WorkRequest; created: number } | null = null;
  await mutateAppData((data) => {
    const work = data.works.find((w) => w.id === workId);
    if (!work) throw new Error("공사 요청을 찾을 수 없습니다.");
    work.assignments = work.assignments || [];

    const from = actor.role === "admin" ? "본사" : actor.office || "본사";
    let created = 0;

    for (const pick of picks) {
      if (!pick.empNo) {
        throw new Error(`${pick.person} 직원의 사번이 없어 배정할 수 없습니다.`);
      }
      const exists = work.assignments.some(
        (a) =>
          String(a.empNo) === String(pick.empNo) &&
          ["대기", "승인", "재승인대기"].includes(a.status),
      );
      if (exists) continue;

      const dupReq = data.requests.some(
        (r) =>
          Number(r.workId) === workId &&
          String(r.empNo || "") === String(pick.empNo) &&
          ["대기", "승인"].includes(String(r.status)),
      );
      if (dupReq) continue;

      const requestId = nextNumericId(data.requests, 1);
      const approval = toApprovalFromAssignment({
        id: requestId,
        to: pick.office,
        from,
        proj: work.n,
        workId: work.id,
        person: pick.person,
        empNo: pick.empNo,
        start: work.s,
        end: work.e,
        cond,
      });
      data.requests.push(approval);
      work.assignments.push({
        requestId,
        person: pick.person,
        empNo: pick.empNo,
        office: pick.office,
        status: "대기",
        start: work.s,
        end: work.e,
      });
      created += 1;
    }

    recalcWork(work);
    appendLog(
      data,
      `${actor.name}: 공사 "${work.n}"에 인력 ${created}명 배정 요청`,
    );
    result = { work, created };
  });
  return result!;
}

export async function removeWorkAssignment(
  workId: number,
  empNo: string,
  actorName: string,
) {
  await mutateAppData((data) => {
    const work = data.works.find((w) => w.id === workId);
    if (!work) throw new Error("공사 요청을 찾을 수 없습니다.");
    work.assignments = work.assignments || [];
    const idx = work.assignments.findIndex(
      (a) => String(a.empNo) === String(empNo),
    );
    if (idx < 0) throw new Error("배정 인력을 찾을 수 없습니다.");
    const [removed] = work.assignments.splice(idx, 1);
    if (removed.requestId) {
      const req = data.requests.find((r) => r.id === removed.requestId);
      if (req && ["대기", "승인"].includes(String(req.status))) {
        req.status = "취소";
      }
    }
    const key = `E:${empNo}`;
    const dispatch = data.dispatch[key] as { workId?: number } | undefined;
    if (dispatch && dispatch.workId === workId) {
      delete data.dispatch[key];
    }
    recalcWork(work);
    appendLog(
      data,
      `${actorName}: 공사 "${work.n}"에서 ${removed.person}(${empNo}) 배정 해제`,
    );
  });
}

export async function findAssignmentCandidates(
  data: AppData,
  opts: {
    office?: string;
    q?: string;
    start?: string;
    end?: string;
    grade?: string;
    excludeEmpNos?: string[];
    minToeic?: number;
    minYears?: number;
    pq?: "all" | "yes" | "no";
  },
) {
  const q = (opts.q || "").trim().toLowerCase();
  const exclude = new Set((opts.excludeEmpNos || []).map(String));
  return data.roster
    .filter((w) => {
      if (!isWorkerActive(w)) return false;
      if (!w.empNo || exclude.has(String(w.empNo))) return false;
      if (opts.office && w.office !== opts.office) return false;
      if (opts.grade && String(w.assignmentGrade || "") !== opts.grade) {
        return false;
      }
      if (opts.pq === "yes" && !w.pq) return false;
      if (opts.pq === "no" && w.pq) return false;
      if (q) {
        const hay = [w.name, w.empNo, w.office, w.dept, w.assignmentGrade]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (opts.start && opts.end) {
        const key = `E:${w.empNo}`;
        const d = data.dispatch[key] as
          | { s?: string; e?: string }
          | undefined;
        if (d?.s && d?.e && datesOverlap(opts.start, opts.end, d.s, d.e)) {
          return false;
        }
      }
      if (opts.minToeic && opts.minToeic > 0) {
        const lang = data.languages?.[String(w.empNo)];
        const score = languageToToeic(
          String(lang?.type || ""),
          String(lang?.value || ""),
        );
        if (score == null || score < opts.minToeic) return false;
      }
      if (opts.minYears && opts.minYears > 0) {
        const years = employmentYearsLocal(data, String(w.empNo));
        if (years < opts.minYears) return false;
      }
      return true;
    })
    .slice(0, 80);
}

function employmentYearsLocal(data: AppData, empNo: string) {
  let days = 0;
  for (const h of data.employmentHistory || []) {
    if (String(h.empNo) !== empNo || !h.start) continue;
    const s = new Date(h.start);
    const e = h.end ? new Date(h.end) : new Date();
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) continue;
    days += Math.max(0, (e.getTime() - s.getTime()) / 86400000);
  }
  return days / 365.25;
}

export async function importWorkers(
  workers: Worker[],
  actorName: string,
  mode: "merge" | "replace" = "merge",
) {
  let result = {
    inserted: 0,
    updated: 0,
    total: 0,
    exitPending: 0,
    transferPending: 0,
  };
  await mutateAppData((data) => {
    const previous = [...data.roster];
    let nextRoster: Worker[];

    if (mode === "replace") {
      nextRoster = [...workers];
      const exits = detectEmployeeExits(previous, workers, data.exits || []);
      data.exits = exits;
      const nextEmp = new Set(
        nextRoster.map((r) => String(r.empNo || "")).filter(Boolean),
      );
      for (const r of previous) {
        const key = String(r.empNo || "");
        if (!key || nextEmp.has(key)) continue;
        const ex = exits.find((x) => String(x.empNo) === key);
        if (ex && (ex.status === "pending" || ex.status === "rejected")) {
          nextRoster.push({
            ...r,
            _exitPending: ex.status === "pending",
          } as Worker);
        }
      }
      data.transfers = detectOfficeTransfers(data, previous, nextRoster);
      data.roster = nextRoster;
      result = {
        inserted: workers.length,
        updated: 0,
        total: data.roster.length,
        exitPending: data.exits.filter((x) => x.status === "pending").length,
        transferPending: data.transfers.filter((x) => !x.done).length,
      };
    } else {
      const byEmp = new Map(
        data.roster.map((w) => [String(w.empNo), w] as const),
      );
      for (const w of workers) {
        const key = String(w.empNo || "");
        if (!key) continue;
        if (byEmp.has(key)) {
          Object.assign(byEmp.get(key)!, w);
          result.updated += 1;
        } else {
          data.roster.push(w);
          byEmp.set(key, w);
          result.inserted += 1;
        }
      }
      data.transfers = [
        ...(data.transfers || []).filter((t) => t.done),
        ...detectOfficeTransfers(data, previous, data.roster),
      ];
      // dedupe pending by empNo
      const seen = new Set<string>();
      data.transfers = data.transfers.filter((t) => {
        if (t.done) return true;
        const k = String(t.empNo);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      result.total = data.roster.length;
      result.exitPending = (data.exits || []).filter(
        (x) => x.status === "pending",
      ).length;
      result.transferPending = data.transfers.filter((x) => !x.done).length;
    }

    appendLog(
      data,
      `${actorName}: 명부 가져오기 (추가 ${result.inserted}, 갱신 ${result.updated}, 퇴사추정 ${result.exitPending}, 전출 ${result.transferPending})`,
    );
  });
  return result;
}

export async function resetRuntimeFromSeed() {
  const seed = readJson(SEED_FILE);
  if (!seed) throw new Error("시드 데이터가 없습니다. npm run seed:extract 실행");
  const normalized = normalizeAppData(seed);
  invalidateAppDataCache();
  await saveAppData(normalized);
  return getDashboardSummary(normalized);
}

export async function updateMatrixDesign(
  office: string,
  grade: string,
  design: number,
  actorName: string,
) {
  if (!Number.isFinite(design) || design < 0) {
    throw new Error("설계인원은 0 이상이어야 합니다.");
  }
  await mutateAppData((data) => {
    const cell = ensureMatrixCell(data, office, grade);
    const prev = cell.d;
    cell.d = design;
    appendLog(
      data,
      `${actorName}: 설계인원 변경 ${office} ${grade} ${prev ?? "-"} → ${design}`,
    );
  });
}

export async function moveMatrixWorker(
  input: {
    empNo: string;
    name: string;
    fromOffice: string;
    fromGrade: string;
    toOffice: string;
    toGrade: string;
  },
  actor: { name: string; role: string; office: string },
) {
  if (
    input.fromOffice === input.toOffice &&
    input.fromGrade === input.toGrade
  ) {
    return;
  }
  if (input.fromOffice !== input.toOffice && actor.role !== "admin") {
    throw new Error("사업소 간 이동은 관리자만 가능합니다.");
  }
  if (
    actor.role !== "admin" &&
    actor.office &&
    actor.office !== input.fromOffice
  ) {
    throw new Error("본인 사업소 인력만 이동할 수 있습니다.");
  }

  await mutateAppData((data) => {
    if (input.fromGrade === "미등록") {
      if (input.toGrade === "미등록") return;
      const roster = data.roster.find(
        (w) =>
          (input.empNo && String(w.empNo) === String(input.empNo)) ||
          w.name === input.name,
      );
      if (!roster) throw new Error("명부에서 미등록 인력을 찾을 수 없습니다.");
      if (roster.pq) throw new Error("PQ 인력은 투입등급을 변경할 수 없습니다.");
      const to = ensureMatrixCell(data, input.toOffice, input.toGrade);
      const dup = to.names.some(
        (p) =>
          (roster.empNo && String(p.empNo) === String(roster.empNo)) ||
          p.n === roster.name,
      );
      if (!dup) {
        to.names.push({
          n: roster.name,
          empNo: String(roster.empNo || ""),
          pq: !!roster.pq,
        });
      }
      roster.assignmentGrade = input.toGrade;
      roster.office = input.toOffice;
      roster.assignmentUpdatedAt = new Date().toISOString();
      roster.assignmentSource = "대시보드 미등록→배치";
      appendLog(
        data,
        `${actor.name}: 미등록 배치 ${roster.name}(${roster.empNo || "-"}) → ${input.toOffice}/${input.toGrade}`,
      );
      return;
    }

    const from = ensureMatrixCell(data, input.fromOffice, input.fromGrade);
    const to = ensureMatrixCell(data, input.toOffice, input.toGrade);
    const idx = from.names.findIndex(
      (p) =>
        (input.empNo && String(p.empNo) === String(input.empNo)) ||
        (!input.empNo && p.n === input.name),
    );
    if (idx < 0) throw new Error("이동할 인력을 찾을 수 없습니다.");
    const [person] = from.names.splice(idx, 1);
    if (person.pq) {
      from.names.splice(idx, 0, person);
      throw new Error("PQ 인력은 투입등급을 변경할 수 없습니다.");
    }
    const dup = to.names.some(
      (p) =>
        (person.empNo && String(p.empNo) === String(person.empNo)) ||
        p.n === person.n,
    );
    if (!dup) to.names.push(person);

    const roster = data.roster.find(
      (w) =>
        (person.empNo && String(w.empNo) === String(person.empNo)) ||
        w.name === person.n,
    );
    if (roster) {
      roster.assignmentGrade = input.toGrade;
      if (input.fromOffice !== input.toOffice) {
        roster.office = input.toOffice;
      }
      roster.assignmentUpdatedAt = new Date().toISOString();
      roster.assignmentSource = "대시보드 매트릭스 이동";
    }

    appendLog(
      data,
      `${actor.name}: 인력이동 ${person.n}(${person.empNo || "-"}) ${input.fromOffice}/${input.fromGrade} → ${input.toOffice}/${input.toGrade}`,
    );
  });
}

export async function updateWorkerLanguage(
  empNo: string,
  record: { type: string; value: string },
  actorName: string,
) {
  if (!empNo) throw new Error("사번이 필요합니다.");
  await mutateAppData((data) => {
    const worker = data.roster.find((w) => String(w.empNo) === String(empNo));
    if (!worker) throw new Error("정비원을 찾을 수 없습니다.");
    data.languages = data.languages || {};
    data.languages[String(empNo)] = {
      type: record.type,
      value: record.value,
    };
    appendLog(
      data,
      `${actorName}: 어학성적 변경 ${worker.name}(${empNo}) ${record.type} ${record.value}`,
    );
  });
}

export async function setWorkerPq(
  empNo: string,
  pq: boolean,
  actorName: string,
) {
  await mutateAppData((data) => {
    const worker = data.roster.find((w) => String(w.empNo) === String(empNo));
    if (!worker) throw new Error("정비원을 찾을 수 없습니다.");
    worker.pq = pq;

    // sync matrix chips
    for (const office of Object.keys(data.dashboardData || {})) {
      const grades = data.dashboardData[office] || {};
      for (const grade of Object.keys(grades)) {
        const cell = ensureMatrixCell(data, office, grade);
        for (const person of cell.names) {
          if (String(person.empNo) === String(empNo)) {
            person.pq = pq;
          }
        }
      }
    }

    appendLog(
      data,
      `${actorName}: PQ ${pq ? "지정" : "해제"} ${worker.name}(${empNo})`,
    );
  });
}

export async function replaceAppDataFromBackup(
  payload: unknown,
  actorName: string,
): Promise<AppData> {
  const parsed = payload as { data?: AppData; roster?: unknown };
  const next = (parsed?.data || parsed) as AppData;
  if (!next || !Array.isArray(next.roster)) {
    throw new Error("유효한 백업 파일이 아닙니다.");
  }
  const merged: AppData = {
    ...emptyData(),
    ...next,
    roster: next.roster || [],
    languages: next.languages || {},
    dashboardData: next.dashboardData || {},
    projects: next.projects || [],
    works: next.works || [],
    requests: next.requests || [],
    qualifications: next.qualifications || [],
    qualRequests: (next.qualRequests || []) as QualRequest[],
    employmentHistory: next.employmentHistory || [],
    exits: (next.exits || []) as EmployeeExitPending[],
    transfers: (next.transfers || []) as OfficeTransferPending[],
    retired: next.retired || [],
    log: next.log || [],
    dispatch: next.dispatch || {},
  };
  appendLog(merged, `${actorName}: 백업 데이터 복원`);
  await saveAppData(merged);
  return merged;
}

export async function getWorkerDetail(empNo: string) {
  const data = await loadAppData();
  const worker = data.roster.find((w) => String(w.empNo) === String(empNo));
  if (!worker) throw new Error("정비원을 찾을 수 없습니다.");
  const language = data.languages?.[String(empNo)] || null;
  const employment = data.employmentHistory.filter(
    (h) => String(h.empNo) === String(empNo),
  );
  const dispatchHistory = (data.dispatchHistory || []).filter((h) => {
    const row = h as { empNo?: string };
    return String(row.empNo || "") === String(empNo);
  });
  const currentDispatch = data.dispatch[`E:${empNo}`] || null;
  const quals = data.qualifications.filter(
    (q) => String(q.sn) === String(empNo),
  );

  const { fetchEtisWorkerDetail } = await import(
    "@/lib/etis/fetch-worker-specialties"
  );
  const etis = await fetchEtisWorkerDetail(empNo);

  return {
    worker,
    language,
    employment,
    dispatchHistory,
    currentDispatch,
    qualifications: quals,
    etis,
  };
}

export async function getPendingRosterChanges() {
  const data = await loadAppData();
  return {
    exits: (data.exits || []).filter((x) => x.status === "pending"),
    transfers: (data.transfers || []).filter((x) => !x.done),
    retiredCount: (data.retired || []).length,
  };
}

export async function approveEmployeeExit(empNo: string, actorName: string) {
  await mutateAppData((data) => {
    const x = (data.exits || []).find(
      (v) => v.status === "pending" && String(v.empNo) === String(empNo),
    );
    if (!x) throw new Error("대기 중인 퇴사 추정을 찾을 수 없습니다.");
    const retiring =
      data.roster.find((r) => String(r.empNo) === String(empNo)) || x;
    const retiredRecord = {
      ...retiring,
      name: retiring.name,
      empNo: String(empNo),
      office: ("office" in retiring ? retiring.office : x.office) || "",
      employmentStatus: "퇴사",
      retiredAt: new Date().toISOString(),
      retiredDate: todayYmd(),
      active: "퇴사자",
    };
    data.retired = (data.retired || []).filter(
      (r) => String(r.empNo) !== String(empNo),
    );
    data.retired.push(retiredRecord as Worker & {
      employmentStatus?: string;
      retiredAt?: string;
      retiredDate?: string;
    });
    data.roster = data.roster.filter((r) => String(r.empNo) !== String(empNo));
    data.transfers = (data.transfers || []).filter(
      (t) => String(t.empNo) !== String(empNo),
    );
    removeFromDashboard(data, String(empNo), x.name);
    x.status = "approved";
    x.processedAt = new Date().toISOString();
    // 자격은 보존하되 이력 상태 표기
    for (const q of data.qualifications) {
      if (String(q.sn) === String(empNo) && q.historyStatus === "현재유효") {
        q.historyStatus = "퇴사보존";
      }
    }
    appendLog(
      data,
      `${actorName}: 퇴사 처리 승인 ${x.name}[${x.empNo}] · 자격 이력 보존`,
    );
  });
}

export async function rejectEmployeeExit(empNo: string, actorName: string) {
  await mutateAppData((data) => {
    const x = (data.exits || []).find(
      (v) => v.status === "pending" && String(v.empNo) === String(empNo),
    );
    if (!x) throw new Error("대기 중인 퇴사 추정을 찾을 수 없습니다.");
    x.status = "rejected";
    x.processedAt = new Date().toISOString();
    const r = data.roster.find((v) => String(v.empNo) === String(empNo));
    if (r) delete (r as { _exitPending?: boolean })._exitPending;
    appendLog(
      data,
      `${actorName}: 퇴사 추정 반려 ${x.name}[${x.empNo}] · 재직 유지`,
    );
  });
}

export async function executeOfficeTransfer(empNo: string, actorName: string) {
  await mutateAppData((data) => {
    const x = (data.transfers || []).find(
      (v) => !v.done && String(v.empNo) === String(empNo),
    );
    if (!x) throw new Error("대기 중인 사업소 이동을 찾을 수 없습니다.");
    const r = data.roster.find((v) => String(v.empNo) === String(empNo));
    if (!r) throw new Error("정비원 명부에서 해당 직원을 찾을 수 없습니다.");
    r.office = x.newOffice || r.office;
    syncWorkerDashboardFromRoster(data, r);
    x.done = true;
    x.grade = String(r.assignmentGrade || x.grade || "미등록");
    x.processedAt = new Date().toISOString();
    appendLog(
      data,
      `${actorName}: 사업소 이동 승인 ${r.name}[${r.empNo}] · ${x.oldOffice} → ${r.office} · 투입등급 ${x.grade}`,
    );
  });
}

export async function executeAllOfficeTransfers(actorName: string) {
  const data = await loadAppData();
  const keys = (data.transfers || [])
    .filter((x) => !x.done)
    .map((x) => String(x.empNo));
  for (const empNo of keys) {
    await executeOfficeTransfer(empNo, actorName);
  }
  return keys.length;
}

export async function submitQualRequest(
  input: {
    empNo: string;
    item: string;
    lv: number;
    type: string;
    date?: string;
    memo?: string;
    files?: string[];
  },
  actor: { name: string; role: string; office: string },
): Promise<QualRequest> {
  let saved: QualRequest | null = null;
  await mutateAppData((data) => {
    const emp = data.roster.find(
      (w) => String(w.empNo) === String(input.empNo),
    );
    if (!emp) throw new Error("대상 직원을 명부에서 찾을 수 없습니다.");
    const code = qItCode(input.item, Number(input.lv));
    if (!code) throw new Error("자격종목과 LEVEL 조합이 올바르지 않습니다.");
    const dup = (data.qualRequests || []).some(
      (r) =>
        r.status === "검토중" &&
        String(r.sn) === String(emp.empNo) &&
        r.item === input.item &&
        Number(r.lv) === Number(input.lv),
    );
    if (dup) {
      throw new Error("동일 자격의 심사 대기 신청이 이미 있습니다.");
    }
    const year = new Date().getFullYear();
    const seq =
      (data.qualRequests || []).filter((r) =>
        String(r.no || "").startsWith(`Q-${year}-`),
      ).length + 1;
    const req: QualRequest = {
      id: Date.now(),
      no: `Q-${year}-${String(seq).padStart(3, "0")}`,
      o: emp.office,
      sn: String(emp.empNo),
      n: emp.name,
      item: input.item,
      lv: Number(input.lv),
      type: input.type,
      date: input.date || todayYmd(),
      status: "검토중",
      files: input.files || [],
      memo: input.memo || "",
      applicantOffice:
        actor.role === "admin" ? "본사 공무팀" : `${actor.office}사업소`,
      applicantName:
        actor.role === "admin" ? actor.name || "본사 자격담당자" : actor.name,
    };
    data.qualRequests = [req, ...(data.qualRequests || [])];
    saved = req;
    appendLog(
      data,
      `${actor.name}: 자격신청 ${req.no} ${req.n} · ${req.item} L${req.lv}`,
    );
  });
  return saved!;
}

export async function rejectQualRequest(
  id: number,
  reason: string,
  actorName: string,
) {
  await mutateAppData((data) => {
    const r = (data.qualRequests || []).find((x) => Number(x.id) === Number(id));
    if (!r) throw new Error("신청을 찾을 수 없습니다.");
    if (r.status !== "검토중") throw new Error("검토중 신청만 반려할 수 있습니다.");
    r.status = "반려";
    r.rejectReason = reason || "반려";
    r.rejectDate = todayYmd();
    appendLog(data, `${actorName}: 자격신청 반려 ${r.no} · ${r.rejectReason}`);
  });
}

export async function finalizeQualIssue(
  id: number,
  review: {
    acq: string;
    exp: string;
    result: string;
    date?: string;
    score?: string;
    exam?: string;
    examDate?: string;
    appr?: string;
    apprDate?: string;
    note?: string;
  },
  actorName: string,
): Promise<QualRequest> {
  let saved: QualRequest | null = null;
  await mutateAppData((data) => {
    const r = (data.qualRequests || []).find((x) => Number(x.id) === Number(id));
    if (!r) throw new Error("신청을 찾을 수 없습니다.");
    if (r.status === "발급") throw new Error("이미 발급 처리된 신청입니다.");
    if (r.status !== "검토중") throw new Error("검토중 신청만 발급할 수 있습니다.");

    r.review = {
      date: review.date || todayYmd(),
      score: review.score || "",
      exam: review.exam || actorName,
      examDate: review.examDate || todayYmd(),
      appr: review.appr || actorName,
      apprDate: review.apprDate || todayYmd(),
      result: review.result,
      note: review.note || "",
    };
    r.acq = review.acq;
    r.exp = review.exp || add3YearsMinus1(review.acq);

    if (review.result !== "합격") {
      r.status = "반려";
      r.rejectDate = todayYmd();
      r.rejectReason = "심사결과 불합격";
      saved = r;
      appendLog(data, `${actorName}: 자격심사 불합격 ${r.no}`);
      return;
    }

    if (!r.acq || !r.exp || r.exp < r.acq) {
      throw new Error("자격취득일과 만료일을 올바르게 입력하세요.");
    }

    const code = qItCode(r.item, r.lv);
    if (!code) throw new Error("자격종목과 LEVEL 조합이 올바르지 않습니다.");

    const emp = data.roster.find(
      (w) =>
        String(w.empNo) === String(r.sn) ||
        (w.name === r.n && w.office === r.o),
    );
    if (!emp) {
      throw new Error("명부에서 대상자를 찾을 수 없습니다.");
    }
    r.sn = String(emp.empNo);
    r.n = emp.name;
    r.o = emp.office;

    const same = data.qualifications.filter(
      (q) => String(q.sn) === String(r.sn) && q.it === code,
    );
    if (r.type === "최초자격" && same.some((q) => qDday(String(q.e || "")) >= 0)) {
      throw new Error("동일 종목의 유효 자격이 있어 최초자격으로 중복 발급할 수 없습니다.");
    }

    const latestExisting = same.length
      ? [...same].sort((a, b) =>
          String(b.e || "").localeCompare(String(a.e || "")),
        )[0]
      : null;
    const issueCategory = qRequestCategory(
      r.item,
      r.type,
      latestExisting?.issueCategory as string | undefined,
    );
    const issuer = qIssuerName(issueCategory);
    const prefix = issueCategory === "integrated" ? "통합" : "자체";
    let nextSeq = 1;
    const yy = String(new Date().getFullYear()).slice(2);
    let cno = "";
    do {
      cno = `${yy}-${prefix}-${String(nextSeq++).padStart(3, "0")}`;
    } while (
      data.qualifications.some((q) => q.cno === cno) ||
      (data.qualRequests || []).some((x) => x.cno === cno)
    );

    if (r.type === "사업소이전" && latestExisting) {
      latestExisting.o = r.o;
      latestExisting.n = r.n;
      latestExisting.sn = r.sn;
      latestExisting.cno = cno;
      latestExisting.issueCategory = issueCategory;
      latestExisting.issuer = issuer;
      latestExisting.requestType = r.type;
      r.acq = r.acq || latestExisting.acq;
      r.exp = r.exp || latestExisting.e;
    } else {
      const currentEmpQuals = data.qualifications.filter(
        (q) =>
          String(q.sn) === String(r.sn) &&
          (q.historyStatus === "현재유효" || !q.historyStatus),
      );
      for (const q of currentEmpQuals) {
        if (q.it === code) q.historyStatus = "갱신종료";
      }
      data.qualifications.push({
        n: r.n,
        sn: r.sn,
        o: r.o,
        it: code,
        acq: r.acq,
        e: r.exp,
        cno,
        issueDate: todayYmd(),
        issueCategory,
        issuer,
        requestType: r.type,
        historyStatus: "현재유효",
        _recordId: `Q|${r.sn}|${code}|${cno}|${Date.now()}`,
      });
    }

    r.status = "발급";
    r.issueDate = todayYmd();
    r.issuedAt = new Date().toISOString();
    r.cno = cno;
    r.issueCategory = issueCategory;
    r.issuer = issuer;
    saved = r;
    appendLog(
      data,
      `${actorName}: 자격 최종발급 ${r.n} · ${r.item} L${r.lv} · ${cno}`,
    );
  });
  return saved!;
}

export async function exportPortableBundle(actorName: string, note: string) {
  const data = await loadAppData();
  const v = nextPortableVersion(data);
  const meta = {
    company: "수산이앤에스",
    systemVersion: "5.0",
    version: v.version,
    versionNumber: v.versionNumber,
    dateCode: v.dateCode,
    savedAt: new Date().toLocaleString("ko-KR"),
    author: actorName,
    note: note.trim() || "변경사항 미입력",
  };
  await mutateAppData((d) => {
    d.meta = {
      ...(d.meta || {}),
      metadata: meta,
      version: meta.version,
      versionNumber: meta.versionNumber,
      dateCode: meta.dateCode,
    };
    appendLog(d, `${actorName}: 포터블 내보내기 ${meta.version} · ${meta.note}`);
  });
  const fresh = await loadAppData();
  const html = buildPortableHtml(fresh, meta);
  const backup = {
    format: "ens-management-backup-v1",
    exportedAt: new Date().toISOString(),
    meta,
    data: fresh,
  };
  const stem = `정비이력관리시스템_${meta.dateCode}_${meta.version}`;
  return {
    html,
    backup,
    htmlName: `${stem}.html`,
    backupName: `정비이력관리시스템_BACKUP_${meta.dateCode}_${meta.version}.json`,
    meta,
  };
}
