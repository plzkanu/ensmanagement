import { NextResponse } from "next/server";
import { requireApiAdmin, requireApiSession } from "@/lib/api-auth";
import {
  approveEmployeeExit,
  assignWorkersToWork,
  createApprovalRequest,
  createWorkRequest,
  deleteQualification,
  executeAllOfficeTransfers,
  executeOfficeTransfer,
  exportPortableBundle,
  filterRoster,
  finalizeQualIssue,
  findAssignmentCandidates,
  getDashboardSummary,
  getPendingRosterChanges,
  getWorkerDetail,
  importWorkers,
  isPendingStatus,
  loadAppData,
  moveMatrixWorker,
  rejectEmployeeExit,
  rejectQualRequest,
  removeWorkAssignment,
  replaceAppDataFromBackup,
  resetRuntimeFromSeed,
  setApprovalStatus,
  setWorkerPq,
  submitQualRequest,
  updateMatrixDesign,
  updateWorker,
  updateWorkerLanguage,
  upsertProject,
  upsertQualification,
} from "@/lib/app-data-store";
import { needCount } from "@/lib/assignments";
import { parseRosterWorkbook } from "@/lib/roster-xlsx";
import {
  assertCanEditOffice,
  canManageApprovals,
  isWorkerActive,
} from "@/lib/permissions";
import type { Qualification, Worker } from "@/lib/types";
import { OFFICE_GROUPS } from "@/lib/types";
import {
  gradesForGroup,
  officesForGroup,
  officeSums,
  rosterMissingByOffice,
} from "@/lib/matrix";

export async function GET(request: Request) {
  const sessionOrResponse = await requireApiSession();
  if (sessionOrResponse instanceof NextResponse) return sessionOrResponse;
  const session = sessionOrResponse;

  try {
    const { searchParams } = new URL(request.url);
    const section = searchParams.get("section") || "summary";
    const data = await loadAppData();

    if (section === "summary") {
      const group = searchParams.get("group") || "원자력";
      const offices = officesForGroup(group).filter(
        (o) => data.dashboardData[o],
      );
      const grades = gradesForGroup(group);
      const dispatchedEmpNos = new Set(
        Object.keys(data.dispatch || {})
          .filter((k) => k.startsWith("E:"))
          .map((k) => k.slice(2)),
      );
      const deptByEmp: Record<string, string> = {};
      for (const w of data.roster) {
        if (w.empNo) deptByEmp[String(w.empNo)] = String(w.dept || "");
      }
      return NextResponse.json({
        summary: getDashboardSummary(data),
        offices: Object.keys(data.dashboardData || {}),
        groupOffices: offices,
        grades,
        group,
        groups: Object.keys(OFFICE_GROUPS),
        officeSums: officeSums(
          data.dashboardData,
          offices,
          grades,
          dispatchedEmpNos,
        ),
        dashboardData: data.dashboardData,
        unregistered: rosterMissingByOffice(
          data.roster,
          data.dashboardData,
          offices,
          (w) => isWorkerActive(w as Worker),
        ),
        dispatchedEmpNos: [...dispatchedEmpNos],
        deptByEmp,
        recentLogs: (data.log || []).slice(-30).reverse(),
        projects: data.projects.slice(0, 12),
        me: session,
      });
    }

    if (section === "workers") {
      const q = searchParams.get("q") || undefined;
      const office = searchParams.get("office") || undefined;
      const workers = filterRoster(data, { q, office, activeOnly: false });
      const pending = await getPendingRosterChanges();
      return NextResponse.json({
        workers,
        total: workers.length,
        offices: [...new Set(data.roster.map((w) => w.office).filter(Boolean))],
        exits: pending.exits,
        transfers: pending.transfers,
        me: session,
      });
    }

    if (section === "projects") {
      return NextResponse.json({
        projects: data.projects,
        works: data.works.map((w) => ({
          ...w,
          needCount: needCount(w),
          assignmentCount: (w.assignments || []).length,
        })),
        offices: Object.keys(data.dashboardData || {}),
        me: session,
      });
    }

    if (section === "candidates") {
      const workId = Number(searchParams.get("workId") || 0);
      const work = data.works.find((w) => w.id === workId);
      const candidates = await findAssignmentCandidates(data, {
        office: searchParams.get("office") || undefined,
        q: searchParams.get("q") || undefined,
        grade: searchParams.get("grade") || undefined,
        start: work?.s,
        end: work?.e,
        minToeic: Number(searchParams.get("minToeic") || 0) || undefined,
        minYears: Number(searchParams.get("minYears") || 0) || undefined,
        pq: (searchParams.get("pq") as "all" | "yes" | "no") || "all",
        excludeEmpNos: (work?.assignments || [])
          .filter((a) => ["대기", "승인"].includes(a.status))
          .map((a) => a.empNo),
      });
      return NextResponse.json({
        candidates,
        work: work || null,
        me: session,
      });
    }

    if (section === "workerDetail") {
      const empNo = searchParams.get("empNo") || "";
      if (!empNo) {
        return NextResponse.json(
          { error: "사번이 필요합니다." },
          { status: 400 },
        );
      }
      const detail = await getWorkerDetail(empNo);
      return NextResponse.json({ ...detail, me: session });
    }

    if (section === "backup") {
      if (session.role !== "admin") {
        return NextResponse.json(
          { error: "관리자만 백업할 수 있습니다." },
          { status: 403 },
        );
      }
      return NextResponse.json({
        format: "ens-management-backup-v1",
        exportedAt: new Date().toISOString(),
        data,
      });
    }

    if (section === "qualifications") {
      const q = (searchParams.get("q") || "").trim().toLowerCase();
      const office = searchParams.get("office") || "";
      const historyStatus = searchParams.get("historyStatus") || "";
      const expiry = searchParams.get("expiry") || ""; // valid | soon | expired
      const empNo = searchParams.get("empNo") || "";
      let quals = data.qualifications;
      if (office) quals = quals.filter((x) => x.o === office);
      if (historyStatus) {
        quals = quals.filter((x) => x.historyStatus === historyStatus);
      }
      if (empNo) {
        quals = quals.filter((x) => String(x.sn) === String(empNo));
      }
      if (q) {
        quals = quals.filter((x) =>
          [x.n, x.sn, x.o, x.it, x.cno].join(" ").toLowerCase().includes(q),
        );
      }
      if (expiry) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        quals = quals.filter((x) => {
          if (!x.e) return expiry === "valid";
          const end = new Date(x.e);
          const diff = Math.ceil(
            (end.getTime() - today.getTime()) / 86400000,
          );
          if (expiry === "expired") return diff < 0;
          if (expiry === "soon") return diff >= 0 && diff <= 90;
          return diff >= 0;
        });
      }
      return NextResponse.json({
        qualifications: quals,
        total: quals.length,
        offices: [
          ...new Set(data.qualifications.map((x) => x.o).filter(Boolean)),
        ],
        types: [...new Set(data.qualifications.map((x) => x.it).filter(Boolean))],
        historyStatuses: [
          ...new Set(
            data.qualifications.map((x) => x.historyStatus).filter(Boolean),
          ),
        ],
        qualRequests: data.qualRequests || [],
        me: session,
      });
    }

    if (section === "approvals") {
      return NextResponse.json({
        requests: data.requests,
        works: data.works,
        pendingCount: data.requests.filter((r) => isPendingStatus(r.status))
          .length,
        me: session,
      });
    }

    return NextResponse.json({ error: "알 수 없는 section" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "조회 실패" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const sessionOrResponse = await requireApiSession();
  if (sessionOrResponse instanceof NextResponse) return sessionOrResponse;
  const session = sessionOrResponse;

  try {
    const body = (await request.json()) as {
      action?: string;
      [key: string]: unknown;
    };
    const action = body.action;

    if (action === "updateWorker") {
      const empNo = String(body.empNo || "");
      const patch = (body.patch || {}) as Partial<Worker>;
      const data = await loadAppData();
      const current = data.roster.find((w) => String(w.empNo) === empNo);
      if (!current) {
        return NextResponse.json(
          { error: "정비원을 찾을 수 없습니다." },
          { status: 404 },
        );
      }
      assertCanEditOffice(session, String(patch.office || current.office));
      const worker = await updateWorker(empNo, patch, session.name);
      return NextResponse.json({ worker });
    }

    if (action === "upsertQualification") {
      const qual = body.qualification as Qualification;
      if (!qual?.n || !qual?.o || !qual?.it) {
        return NextResponse.json(
          { error: "성명·사업소·자격종류는 필수입니다." },
          { status: 400 },
        );
      }
      assertCanEditOffice(session, qual.o);
      const saved = await upsertQualification(
        qual,
        session.name,
        body.recordId ? String(body.recordId) : undefined,
      );
      return NextResponse.json({ qualification: saved });
    }

    if (action === "deleteQualification") {
      const recordId = String(body.recordId || "");
      const data = await loadAppData();
      const current = data.qualifications.find(
        (q) => String(q._recordId) === recordId,
      );
      if (!current) {
        return NextResponse.json(
          { error: "자격 기록을 찾을 수 없습니다." },
          { status: 404 },
        );
      }
      assertCanEditOffice(session, current.o);
      await deleteQualification(recordId, session.name);
      return NextResponse.json({ ok: true });
    }

    if (action === "upsertProject") {
      const project = body.project as {
        id?: number;
        n: string;
        o: string;
        s: string;
        e: string;
        region?: string;
        plant?: string;
        site?: string;
        unit?: string;
        st?: string;
      };
      if (!project?.n || !project?.o || !project?.s || !project?.e) {
        return NextResponse.json(
          { error: "공사명·사업소·기간은 필수입니다." },
          { status: 400 },
        );
      }
      assertCanEditOffice(session, project.o);
      const saved = await upsertProject(project, session.name);
      return NextResponse.json({ project: saved });
    }

    if (action === "createWork") {
      const work = body.work as {
        n: string;
        ohId?: number;
        s: string;
        e: string;
        need?: number;
        managerComment?: string;
        office?: string;
      };
      if (!work?.n || !work?.s || !work?.e) {
        return NextResponse.json(
          { error: "공사명·일정은 필수입니다." },
          { status: 400 },
        );
      }
      if (work.office) assertCanEditOffice(session, work.office);
      const saved = await createWorkRequest(
        { ...work, applicant: session.name },
        session.name,
      );
      return NextResponse.json({ work: saved });
    }

    if (action === "createApproval") {
      const req = body.request as {
        to: string;
        from: string;
        proj: string;
        cond?: string;
        period?: string;
      };
      if (!req?.to || !req?.from || !req?.proj) {
        return NextResponse.json(
          { error: "요청·수신 사업소와 공사명은 필수입니다." },
          { status: 400 },
        );
      }
      assertCanEditOffice(session, req.from);
      const saved = await createApprovalRequest(req, session.name);
      return NextResponse.json({ request: saved });
    }

    if (action === "setApprovalStatus") {
      const id = Number(body.id);
      const status = body.status as "승인" | "반려" | "취소";
      if (!id || !["승인", "반려", "취소"].includes(status)) {
        return NextResponse.json(
          { error: "잘못된 승인 요청입니다." },
          { status: 400 },
        );
      }
      const data = await loadAppData();
      const current = data.requests.find((r) => r.id === id);
      if (!current) {
        return NextResponse.json(
          { error: "요청을 찾을 수 없습니다." },
          { status: 404 },
        );
      }
      if (!canManageApprovals(session, current.to)) {
        return NextResponse.json(
          { error: "수신 사업소 담당자만 처리할 수 있습니다." },
          { status: 403 },
        );
      }
      const saved = await setApprovalStatus(id, status, session.name);
      return NextResponse.json({ request: saved });
    }

    if (action === "importWorkers") {
      const workers = (body.workers || []) as Worker[];
      const mode = (body.mode as "merge" | "replace") || "merge";
      if (!Array.isArray(workers) || workers.length === 0) {
        return NextResponse.json(
          { error: "가져올 명부가 없습니다." },
          { status: 400 },
        );
      }
      for (const w of workers) {
        if (w.office) assertCanEditOffice(session, w.office);
        else if (session.role !== "admin") {
          throw new Error("사업소가 없는 행은 관리자만 가져올 수 있습니다.");
        }
      }
      const result = await importWorkers(workers, session.name, mode);
      return NextResponse.json({ result });
    }

    if (action === "assignWorkers") {
      const workId = Number(body.workId);
      const picks = (body.picks || []) as Array<{
        empNo: string;
        person: string;
        office: string;
      }>;
      const cond = body.cond ? String(body.cond) : undefined;
      if (!workId || !picks.length) {
        return NextResponse.json(
          { error: "공사와 배정 인력을 선택해 주세요." },
          { status: 400 },
        );
      }
      const data = await loadAppData();
      const work = data.works.find((w) => w.id === workId);
      if (!work) {
        return NextResponse.json(
          { error: "공사 요청을 찾을 수 없습니다." },
          { status: 404 },
        );
      }
      const project = data.projects.find((p) => p.id === work.ohId);
      if (project) assertCanEditOffice(session, project.o);
      const result = await assignWorkersToWork(
        workId,
        picks,
        {
          name: session.name,
          role: session.role,
          office: session.office,
        },
        cond,
      );
      return NextResponse.json(result);
    }

    if (action === "removeAssignment") {
      const workId = Number(body.workId);
      const empNo = String(body.empNo || "");
      if (!workId || !empNo) {
        return NextResponse.json(
          { error: "공사와 사번이 필요합니다." },
          { status: 400 },
        );
      }
      const data = await loadAppData();
      const work = data.works.find((w) => w.id === workId);
      if (!work) {
        return NextResponse.json(
          { error: "공사 요청을 찾을 수 없습니다." },
          { status: 404 },
        );
      }
      const project = data.projects.find((p) => p.id === work.ohId);
      if (project) assertCanEditOffice(session, project.o);
      await removeWorkAssignment(workId, empNo, session.name);
      return NextResponse.json({ ok: true });
    }

    if (action === "updateMatrixDesign") {
      const office = String(body.office || "");
      const grade = String(body.grade || "");
      const design = Number(body.design);
      if (!office || !grade) {
        return NextResponse.json(
          { error: "사업소와 등급이 필요합니다." },
          { status: 400 },
        );
      }
      assertCanEditOffice(session, office);
      await updateMatrixDesign(office, grade, design, session.name);
      return NextResponse.json({ ok: true });
    }

    if (action === "moveMatrixWorker") {
      const payload = body.move as {
        empNo?: string;
        name?: string;
        fromOffice?: string;
        fromGrade?: string;
        toOffice?: string;
        toGrade?: string;
      };
      if (
        !payload?.name ||
        !payload.fromOffice ||
        !payload.fromGrade ||
        !payload.toOffice ||
        !payload.toGrade
      ) {
        return NextResponse.json(
          { error: "이동 정보가 부족합니다." },
          { status: 400 },
        );
      }
      assertCanEditOffice(session, payload.fromOffice);
      await moveMatrixWorker(
        {
          empNo: String(payload.empNo || ""),
          name: payload.name,
          fromOffice: payload.fromOffice,
          fromGrade: payload.fromGrade,
          toOffice: payload.toOffice,
          toGrade: payload.toGrade,
        },
        {
          name: session.name,
          role: session.role,
          office: session.office,
        },
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "updateLanguage") {
      const empNo = String(body.empNo || "");
      const type = String(body.type || "");
      const value = String(body.value || "");
      if (!empNo || !type) {
        return NextResponse.json(
          { error: "사번과 어학구분이 필요합니다." },
          { status: 400 },
        );
      }
      const data = await loadAppData();
      const worker = data.roster.find((w) => String(w.empNo) === empNo);
      if (!worker) {
        return NextResponse.json(
          { error: "정비원을 찾을 수 없습니다." },
          { status: 404 },
        );
      }
      assertCanEditOffice(session, worker.office);
      await updateWorkerLanguage(empNo, { type, value }, session.name);
      return NextResponse.json({ ok: true });
    }

    if (action === "setPq") {
      if (session.role !== "admin") {
        return NextResponse.json(
          { error: "PQ 지정은 관리자만 가능합니다." },
          { status: 403 },
        );
      }
      const empNo = String(body.empNo || "");
      const pq = Boolean(body.pq);
      await setWorkerPq(empNo, pq, session.name);
      return NextResponse.json({ ok: true });
    }

    if (action === "approveExit") {
      if (session.role !== "admin") {
        return NextResponse.json(
          { error: "퇴사 처리는 본사 담당자만 승인할 수 있습니다." },
          { status: 403 },
        );
      }
      await approveEmployeeExit(String(body.empNo || ""), session.name);
      return NextResponse.json({ ok: true });
    }

    if (action === "rejectExit") {
      if (session.role !== "admin") {
        return NextResponse.json(
          { error: "퇴사 추정 반려는 본사 담당자만 가능합니다." },
          { status: 403 },
        );
      }
      await rejectEmployeeExit(String(body.empNo || ""), session.name);
      return NextResponse.json({ ok: true });
    }

    if (action === "approveTransfer") {
      if (session.role !== "admin") {
        return NextResponse.json(
          { error: "사업소 이동은 본사 담당자만 처리할 수 있습니다." },
          { status: 403 },
        );
      }
      await executeOfficeTransfer(String(body.empNo || ""), session.name);
      return NextResponse.json({ ok: true });
    }

    if (action === "approveAllTransfers") {
      if (session.role !== "admin") {
        return NextResponse.json(
          { error: "사업소 이동은 본사 담당자만 처리할 수 있습니다." },
          { status: 403 },
        );
      }
      const count = await executeAllOfficeTransfers(session.name);
      return NextResponse.json({ ok: true, count });
    }

    if (action === "submitQualRequest") {
      const req = await submitQualRequest(
        {
          empNo: String(body.empNo || ""),
          item: String(body.item || ""),
          lv: Number(body.lv || 0),
          type: String(body.type || "최초자격"),
          date: body.date ? String(body.date) : undefined,
          memo: body.memo ? String(body.memo) : undefined,
          files: Array.isArray(body.files)
            ? (body.files as string[])
            : undefined,
        },
        {
          name: session.name,
          role: session.role,
          office: session.office,
        },
      );
      return NextResponse.json({ request: req });
    }

    if (action === "rejectQualRequest") {
      if (session.role !== "admin") {
        return NextResponse.json(
          { error: "자격 심사는 본사 담당자만 가능합니다." },
          { status: 403 },
        );
      }
      await rejectQualRequest(
        Number(body.id),
        String(body.reason || "반려"),
        session.name,
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "finalizeQualIssue") {
      if (session.role !== "admin") {
        return NextResponse.json(
          { error: "자격 발급은 본사 담당자만 가능합니다." },
          { status: 403 },
        );
      }
      const review = (body.review || {}) as {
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
      };
      if (!review.acq || !review.result) {
        return NextResponse.json(
          { error: "취득일과 심사결과가 필요합니다." },
          { status: 400 },
        );
      }
      const request = await finalizeQualIssue(Number(body.id), review, session.name);
      return NextResponse.json({ request });
    }

    if (action === "exportPortable") {
      if (session.role !== "admin") {
        return NextResponse.json(
          { error: "포터블 내보내기는 관리자만 가능합니다." },
          { status: 403 },
        );
      }
      const bundle = await exportPortableBundle(
        session.name,
        String(body.note || ""),
      );
      return NextResponse.json(bundle);
    }

    if (action === "restoreBackup") {
      if (session.role !== "admin") {
        return NextResponse.json(
          { error: "관리자만 복원할 수 있습니다." },
          { status: 403 },
        );
      }
      const summary = getDashboardSummary(
        await replaceAppDataFromBackup(body.backup, session.name),
      );
      return NextResponse.json({ ok: true, summary });
    }

    if (action === "resetFromSeed") {
      const adminOrResponse = await requireApiAdmin();
      if (adminOrResponse instanceof NextResponse) return adminOrResponse;
      const summary = await resetRuntimeFromSeed();
      return NextResponse.json({ ok: true, summary });
    }

    return NextResponse.json({ error: "알 수 없는 action" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "처리 실패" },
      { status: 400 },
    );
  }
}

export async function PUT(request: Request) {
  const sessionOrResponse = await requireApiSession();
  if (sessionOrResponse instanceof NextResponse) return sessionOrResponse;
  const session = sessionOrResponse;

  try {
    const form = await request.formData();
    const file = form.get("file");
    const mode = (String(form.get("mode") || "merge") as "merge" | "replace");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "엑셀 파일이 필요합니다." },
        { status: 400 },
      );
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    const workers = parseRosterWorkbook(buffer);
    for (const w of workers) {
      if (w.office) assertCanEditOffice(session, w.office);
      else if (session.role !== "admin") {
        throw new Error("사업소가 없는 행은 관리자만 가져올 수 있습니다.");
      }
    }
    const result = await importWorkers(workers, session.name, mode);
    return NextResponse.json({
      result,
      preview: workers.slice(0, 5),
      parsed: workers.length,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "엑셀 가져오기 실패" },
      { status: 400 },
    );
  }
}
