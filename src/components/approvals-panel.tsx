"use client";

import { FormEvent, useEffect, useState } from "react";
import { canEditAs, postEnsAction } from "@/lib/client-ens";
import type { ApprovalRequest, SessionUser, WorkRequest } from "@/lib/types";
import { OFFICE_GROUPS } from "@/lib/types";

interface ApprovalsResponse {
  requests: ApprovalRequest[];
  works: WorkRequest[];
  pendingCount?: number;
  me?: SessionUser;
  error?: string;
}

const ALL_OFFICES = Object.values(OFFICE_GROUPS).flat();

function statusBadge(status: string) {
  const s = String(status || "").toLowerCase();
  if (s.includes("approv") || s.includes("승인")) {
    return (
      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
        {status || "승인"}
      </span>
    );
  }
  if (s.includes("reject") || s.includes("거부") || s.includes("반려")) {
    return (
      <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-600">
        {status || "반려"}
      </span>
    );
  }
  if (s.includes("cancel") || s.includes("취소")) {
    return (
      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
        {status || "취소"}
      </span>
    );
  }
  return (
    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
      {status || "대기"}
    </span>
  );
}

function isPending(status: string) {
  const s = String(status || "").toLowerCase();
  if (/(승인|approv|반려|거부|reject|취소|cancel)/.test(s)) return false;
  return true;
}

export function ApprovalsPanel() {
  const [data, setData] = useState<ApprovalsResponse | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState<{
    to: string;
    from: string;
    proj: string;
    cond: string;
    period: string;
  } | null>(null);

  async function load() {
    setIsLoading(true);
    try {
      const res = await fetch("/api/ens?section=approvals");
      const json = (await res.json()) as ApprovalsResponse;
      if (!res.ok) throw new Error(json.error || "조회 실패");
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleStatus(id: number, status: "승인" | "반려" | "취소") {
    setError("");
    setInfo("");
    try {
      await postEnsAction("setApprovalStatus", { id, status });
      setInfo(`요청이 ${status} 처리되었습니다.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리 실패");
    }
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setIsSaving(true);
    setError("");
    setInfo("");
    try {
      await postEnsAction("createApproval", { request: form });
      setInfo("인력지원 요청이 등록되었습니다.");
      setForm(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "등록 실패");
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <p className="text-sm text-slate-500">불러오는 중...</p>;
  }

  return (
    <div className="space-y-6">
      {error ? (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </p>
      ) : null}
      {info ? (
        <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {info}
        </p>
      ) : null}

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              인력 지원 요청
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              대기 {(data?.pendingCount ?? 0).toLocaleString("ko-KR")}건 · 전체{" "}
              {(data?.requests.length ?? 0).toLocaleString("ko-KR")}건
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setForm({
                from: data?.me?.office || ALL_OFFICES[0],
                to: ALL_OFFICES.find((o) => o !== data?.me?.office) || "월성1",
                proj: "",
                cond: "",
                period: "",
              })
            }
            className="rounded-lg bg-[#004b87] px-4 py-2 text-sm font-medium text-white hover:bg-[#003a6b]"
          >
            요청 등록
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">상태</th>
                <th className="px-5 py-3 font-medium">요청</th>
                <th className="px-5 py-3 font-medium">수신</th>
                <th className="px-5 py-3 font-medium">공사</th>
                <th className="px-5 py-3 font-medium">조건</th>
                <th className="px-5 py-3 font-medium">기간</th>
                <th className="px-5 py-3 font-medium">처리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.requests ?? []).length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-8 text-center text-sm text-slate-400"
                  >
                    승인 대기 건이 없습니다.
                  </td>
                </tr>
              ) : (
                (data?.requests ?? []).map((r) => {
                  const canAct =
                    data?.me?.role === "admin" || data?.me?.office === r.to;
                  const pending = isPending(r.status);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80">
                      <td className="px-5 py-3">{statusBadge(r.status)}</td>
                      <td className="px-5 py-3">{r.from}</td>
                      <td className="px-5 py-3">{r.to}</td>
                      <td className="px-5 py-3 font-medium text-slate-800">
                        {r.proj}
                      </td>
                      <td className="px-5 py-3">{r.cond || "-"}</td>
                      <td className="px-5 py-3">{r.period || "-"}</td>
                      <td className="px-5 py-3">
                        {pending ? (
                          <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              disabled={!canAct}
                              onClick={() => void handleStatus(r.id, "승인")}
                              className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-40"
                            >
                              승인
                            </button>
                            <button
                              type="button"
                              disabled={!canAct}
                              onClick={() => void handleStatus(r.id, "반려")}
                              className="rounded-md border border-red-200 px-2.5 py-1 text-xs text-red-600 hover:bg-red-50 disabled:opacity-40"
                            >
                              반려
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">처리됨</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-800">
            공사 배정 현황
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            프로젝트 스케줄과 연계된 공사
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">공사명</th>
                <th className="px-5 py-3 font-medium">신청자</th>
                <th className="px-5 py-3 font-medium">일정</th>
                <th className="px-5 py-3 font-medium">배정 수</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.works ?? []).map((w) => (
                <tr key={w.id} className="hover:bg-slate-50/80">
                  <td className="px-5 py-3 font-medium text-slate-800">{w.n}</td>
                  <td className="px-5 py-3">{w.applicant || "-"}</td>
                  <td className="px-5 py-3">
                    {w.s} ~ {w.e}
                  </td>
                  <td className="px-5 py-3">
                    {Array.isArray(w.assignments) ? w.assignments.length : 0}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {form ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#004b87]">인력지원 요청</h2>
            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    요청 사업소
                  </label>
                  <select
                    required
                    value={form.from}
                    onChange={(e) => setForm({ ...form, from: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                  >
                    {ALL_OFFICES.map((o) => (
                      <option
                        key={o}
                        value={o}
                        disabled={!canEditAs(data?.me, o)}
                      >
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    수신 사업소
                  </label>
                  <select
                    required
                    value={form.to}
                    onChange={(e) => setForm({ ...form, to: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                  >
                    {ALL_OFFICES.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  공사명
                </label>
                <input
                  required
                  value={form.proj}
                  onChange={(e) => setForm({ ...form, proj: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  선별 조건
                </label>
                <input
                  value={form.cond}
                  onChange={(e) => setForm({ ...form, cond: e.target.value })}
                  placeholder="예: 중급 이상 · TOEIC 700 · 1명"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  기간
                </label>
                <input
                  value={form.period}
                  onChange={(e) =>
                    setForm({ ...form, period: e.target.value })
                  }
                  placeholder="예: 08.15~09.30"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                />
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setForm(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-100"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-lg bg-[#004b87] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#003a6b] disabled:opacity-60"
                >
                  {isSaving ? "등록 중..." : "등록"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
