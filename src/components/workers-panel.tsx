"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { WorkerDetailModal } from "@/components/worker-detail-modal";
import { canEditAs, postEnsAction } from "@/lib/client-ens";
import { isWorkerActive } from "@/lib/permissions";
import { downloadTextFile, toCsv } from "@/lib/schedule-ui";
import type {
  EmployeeExitPending,
  OfficeTransferPending,
  SessionUser,
  Worker,
} from "@/lib/types";
import { OFFICE_GROUPS } from "@/lib/types";

interface WorkersResponse {
  workers: Worker[];
  total: number;
  offices: string[];
  exits?: EmployeeExitPending[];
  transfers?: OfficeTransferPending[];
  me?: SessionUser;
  error?: string;
}

const ALL_OFFICES = Object.values(OFFICE_GROUPS).flat();

export function WorkersPanel() {
  const [data, setData] = useState<WorkersResponse | null>(null);
  const [q, setQ] = useState("");
  const [office, setOffice] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Worker | null>(null);
  const [detailEmpNo, setDetailEmpNo] = useState<string | null>(null);
  const [replaceMode, setReplaceMode] = useState(true);
  const pageSize = 30;

  async function load() {
    setIsLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ section: "workers" });
      if (q.trim()) params.set("q", q.trim());
      if (office) params.set("office", office);
      const res = await fetch(`/api/ens?${params}`);
      const json = (await res.json()) as WorkersResponse;
      if (!res.ok) throw new Error(json.error || "조회 실패");
      setData(json);
      setPage(1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, office]);

  const pageRows = useMemo(() => {
    const rows = data?.workers ?? [];
    const start = (page - 1) * pageSize;
    return rows.slice(start, start + pageSize);
  }, [data, page]);

  const totalPages = Math.max(
    1,
    Math.ceil((data?.workers.length ?? 0) / pageSize),
  );

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setIsSaving(true);
    setError("");
    setInfo("");
    try {
      await postEnsAction("updateWorker", {
        empNo: editing.empNo,
        patch: {
          name: editing.name,
          dept: editing.dept,
          position: editing.position,
          office: editing.office,
          employeeClass: editing.employeeClass,
          active: editing.active,
          assignmentGrade: editing.assignmentGrade || "",
        },
      });
      setInfo("저장되었습니다.");
      setEditing(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장 실패");
    } finally {
      setIsSaving(false);
    }
  }

  function exportCsv() {
    const rows = (data?.workers ?? []).map((w) => ({
      name: w.name,
      empNo: w.empNo,
      office: w.office,
      dept: w.dept,
      position: w.position,
      employeeClass: w.employeeClass,
      active: w.active,
      assignmentGrade: w.assignmentGrade || "",
      pq: w.pq ? "Y" : "N",
    }));
    const csv = toCsv(rows, [
      "name",
      "empNo",
      "office",
      "dept",
      "position",
      "employeeClass",
      "active",
      "assignmentGrade",
      "pq",
    ]);
    downloadTextFile(
      `정비원명부_${new Date().toISOString().slice(0, 10)}.csv`,
      `\uFEFF${csv}`,
      "text/csv;charset=utf-8",
    );
  }

  async function handleImport(file: File | null) {
    if (!file) return;
    setError("");
    setInfo("");
    const mode = replaceMode ? "replace" : "merge";
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
        const form = new FormData();
        form.append("file", file);
        form.append("mode", mode);
        const res = await fetch("/api/ens", { method: "PUT", body: form });
        const data = (await res.json()) as {
          error?: string;
          result?: {
            inserted: number;
            updated: number;
            exitPending?: number;
            transferPending?: number;
          };
          parsed?: number;
        };
        if (!res.ok) throw new Error(data.error || "엑셀 가져오기 실패");
        setInfo(
          `엑셀 ${data.parsed ?? 0}행 처리 — 추가 ${data.result?.inserted ?? 0}, 갱신 ${data.result?.updated ?? 0}` +
            (data.result?.exitPending
              ? `, 퇴사추정 ${data.result.exitPending}`
              : "") +
            (data.result?.transferPending
              ? `, 전출 ${data.result.transferPending}`
              : ""),
        );
        await load();
        return;
      }

      const text = await file.text();
      let workers: Worker[] = [];
      if (file.name.endsWith(".json")) {
        const parsed = JSON.parse(text) as { roster?: Worker[] } | Worker[];
        workers = Array.isArray(parsed) ? parsed : parsed.roster || [];
      } else {
        const lines = text.split(/\r?\n/).filter(Boolean);
        const header = lines[0].split(",").map((h) => h.trim());
        workers = lines.slice(1).map((line) => {
          const cols = line.split(",").map((c) => c.trim());
          const row: Record<string, string> = {};
          header.forEach((h, i) => {
            row[h] = cols[i] || "";
          });
          return {
            name: row.name || row["이름"] || "",
            empNo: row.empNo || row["사번"] || "",
            office: row.office || row["사업소"] || "",
            dept: row.dept || row["부서"] || "",
            position: row.position || row["직위"] || "",
            employeeClass: row.employeeClass || row["구분"] || "정규직",
            active: row.active || row["상태"] || "재직자",
            org: row.org || "",
          } as Worker;
        });
      }
      workers = workers.filter((w) => w.empNo && w.name && w.office);
      if (!workers.length) throw new Error("유효한 행이 없습니다.");
      const result = await postEnsAction<{
        result: {
          inserted: number;
          updated: number;
          total: number;
          exitPending?: number;
          transferPending?: number;
        };
      }>("importWorkers", { workers, mode });
      setInfo(
        `가져오기 완료 — 추가 ${result.result.inserted}, 갱신 ${result.result.updated}` +
          (result.result.exitPending
            ? `, 퇴사추정 ${result.result.exitPending}`
            : "") +
          (result.result.transferPending
            ? `, 전출 ${result.result.transferPending}`
            : ""),
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "가져오기 실패");
    }
  }

  async function handleExit(empNo: string, approve: boolean) {
    if (
      approve &&
      !confirm(
        "퇴사 처리하시겠습니까?\n명부·대시보드에서 제외되며 자격 이력은 보존됩니다.",
      )
    ) {
      return;
    }
    try {
      await postEnsAction(approve ? "approveExit" : "rejectExit", { empNo });
      setInfo(approve ? "퇴사 처리가 승인되었습니다." : "퇴사 추정을 반려했습니다.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리 실패");
    }
  }

  async function handleTransfer(empNo?: string) {
    try {
      if (empNo) {
        await postEnsAction("approveTransfer", { empNo });
        setInfo("사업소 이동이 반영되었습니다.");
      } else {
        if (!confirm("대기 중인 사업소 이동을 모두 승인할까요?")) return;
        const res = await postEnsAction<{ count: number }>(
          "approveAllTransfers",
        );
        setInfo(`사업소 이동 ${res.count}건을 반영했습니다.`);
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "이동 처리 실패");
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">정비원 명부</h2>
          <p className="mt-1 text-xs text-slate-500">
            {data
              ? `${data.total.toLocaleString("ko-KR")}명`
              : "불러오는 중..."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="이름·사번·부서 검색"
            className="w-52 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
          />
          <select
            value={office}
            onChange={(e) => setOffice(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
          >
            <option value="">전체 사업소</option>
            {(data?.offices ?? ALL_OFFICES).map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={replaceMode}
              onChange={(e) => setReplaceMode(e.target.checked)}
            />
            전체교체(퇴사·전출감지)
          </label>
          <label className="cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">
            엑셀/CSV/JSON 가져오기
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,application/json"
              className="hidden"
              onChange={(e) => void handleImport(e.target.files?.[0] || null)}
            />
          </label>
          <button
            type="button"
            onClick={exportCsv}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-100"
          >
            CSV 내보내기
          </button>
        </div>
      </div>

      {error ? (
        <p className="m-5 mb-0 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </p>
      ) : null}
      {info ? (
        <p className="m-5 mb-0 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {info}
        </p>
      ) : null}

      {(data?.exits?.length || data?.transfers?.length) ? (
        <div className="m-5 space-y-3">
          {data?.exits && data.exits.length > 0 ? (
            <div className="rounded-lg border border-red-200 bg-red-50/60 p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-red-800">
                  퇴사 추정 {data.exits.length}명
                </h3>
                {data.me?.role !== "admin" ? (
                  <span className="text-xs text-red-600">
                    본사 담당자만 처리 가능
                  </span>
                ) : null}
              </div>
              <ul className="space-y-2">
                {data.exits.map((x) => (
                  <li
                    key={x.empNo}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white px-3 py-2 text-sm"
                  >
                    <div>
                      <b>{x.name}</b>
                      <span className="ml-2 text-slate-500">
                        {x.empNo} · {x.office}
                        {x.dept ? ` · ${x.dept}` : ""}
                      </span>
                    </div>
                    {data.me?.role === "admin" ? (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => void handleExit(x.empNo, true)}
                          className="rounded-md bg-red-600 px-2.5 py-1 text-xs text-white hover:bg-red-700"
                        >
                          승인
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleExit(x.empNo, false)}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100"
                        >
                          반려
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {data?.transfers && data.transfers.length > 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-amber-900">
                  사업소 이동 대기 {data.transfers.length}명
                </h3>
                {data.me?.role === "admin" ? (
                  <button
                    type="button"
                    onClick={() => void handleTransfer()}
                    className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs text-amber-900 hover:bg-amber-100"
                  >
                    전체 승인
                  </button>
                ) : (
                  <span className="text-xs text-amber-700">
                    본사 담당자만 처리 가능
                  </span>
                )}
              </div>
              <ul className="space-y-2">
                {data.transfers.map((x) => (
                  <li
                    key={x.empNo}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white px-3 py-2 text-sm"
                  >
                    <div>
                      <b>{x.name}</b>
                      <span className="ml-2 text-slate-500">
                        {x.empNo} · {x.grade}
                      </span>
                      <span className="ml-2 text-slate-700">
                        {x.oldOffice} → {x.newOffice}
                      </span>
                    </div>
                    {data.me?.role === "admin" ? (
                      <button
                        type="button"
                        onClick={() => void handleTransfer(x.empNo)}
                        className="rounded-md bg-[#004b87] px-2.5 py-1 text-xs text-white hover:bg-[#003a6b]"
                      >
                        사업소 이동
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {isLoading ? (
        <p className="px-5 py-8 text-sm text-slate-500">불러오는 중...</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3 font-medium">상태</th>
                  <th className="px-5 py-3 font-medium">이름</th>
                  <th className="px-5 py-3 font-medium">사번</th>
                  <th className="px-5 py-3 font-medium">사업소</th>
                  <th className="px-5 py-3 font-medium">부서</th>
                  <th className="px-5 py-3 font-medium">직위</th>
                  <th className="px-5 py-3 font-medium">투입등급</th>
                  <th className="px-5 py-3 font-medium">작업</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageRows.map((w) => {
                  const editable = canEditAs(data?.me, w.office);
                  return (
                    <tr
                      key={`${w.empNo}-${w.name}`}
                      className="hover:bg-slate-50/80"
                    >
                      <td className="px-5 py-3">
                        {isWorkerActive(w) ? (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                            재직
                          </span>
                        ) : (
                          <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-600">
                            비활성
                          </span>
                        )}
                        {w.pq ? (
                          <span className="ml-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                            PQ
                          </span>
                        ) : null}
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-800">
                        <button
                          type="button"
                          onClick={() => setDetailEmpNo(String(w.empNo))}
                          className="text-[#004b87] hover:underline"
                        >
                          {w.name}
                        </button>
                      </td>
                      <td className="px-5 py-3">{w.empNo}</td>
                      <td className="px-5 py-3">{w.office}</td>
                      <td className="px-5 py-3">{w.dept}</td>
                      <td className="px-5 py-3">{w.position}</td>
                      <td className="px-5 py-3">
                        {w.assignmentGrade || "-"}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailEmpNo(String(w.empNo))}
                            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100"
                          >
                            상세
                          </button>
                          <button
                            type="button"
                            disabled={!editable}
                            onClick={() => setEditing({ ...w })}
                            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                          >
                            수정
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
            <p className="text-xs text-slate-500">
              {page} / {totalPages} 페이지
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              >
                이전
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              >
                다음
              </button>
            </div>
          </div>
        </>
      )}

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#004b87]">정비원 수정</h2>
            <p className="mt-1 text-xs text-slate-500">
              사번 {editing.empNo}
            </p>
            <form onSubmit={handleSave} className="mt-5 space-y-4">
              {(
                [
                  ["name", "이름"],
                  ["dept", "부서"],
                  ["position", "직위"],
                  ["employeeClass", "구분"],
                  ["assignmentGrade", "투입등급"],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {label}
                  </label>
                  <input
                    value={String(editing[key] ?? "")}
                    onChange={(e) =>
                      setEditing({ ...editing, [key]: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                  />
                </div>
              ))}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  사업소
                </label>
                <select
                  value={editing.office}
                  onChange={(e) =>
                    setEditing({ ...editing, office: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                >
                  {ALL_OFFICES.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  상태
                </label>
                <select
                  value={String(editing.active ?? "재직자")}
                  onChange={(e) =>
                    setEditing({ ...editing, active: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                >
                  <option value="재직자">재직자</option>
                  <option value="퇴사자">퇴사자</option>
                  <option value="휴직">휴직</option>
                </select>
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-100"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-lg bg-[#004b87] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#003a6b] disabled:opacity-60"
                >
                  {isSaving ? "저장 중..." : "저장"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {detailEmpNo ? (
        <WorkerDetailModal
          empNo={detailEmpNo}
          onClose={() => setDetailEmpNo(null)}
          onChanged={() => void load()}
        />
      ) : null}
    </div>
  );
}
