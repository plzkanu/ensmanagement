"use client";

import { useCallback, useEffect, useState } from "react";
import { DashboardMatrix } from "@/components/dashboard-matrix";

interface SummaryResponse {
  summary: {
    officeCount: number;
    workerCount: number;
    activeWorkers: number;
    projectCount: number;
    activeProjects: number;
    workCount: number;
    qualificationCount: number;
    pendingApprovals: number;
    logCount: number;
  };
  recentLogs: Array<{ t?: string; m?: string }>;
  projects: Array<{ id: number; n: string; o: string; s: string; e: string }>;
  error?: string;
}

function KpiCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
      <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
        {label}
      </p>
      <p className="mt-2 text-2xl font-bold text-[#004b87]">
        {typeof value === "number" ? value.toLocaleString("ko-KR") : value}
      </p>
      {hint ? <p className="mt-1 text-xs text-slate-400">{hint}</p> : null}
    </div>
  );
}

export function DashboardHome() {
  const [data, setData] = useState<SummaryResponse | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const res = await fetch("/api/ens?section=summary&group=원자력");
      const json = (await res.json()) as SummaryResponse;
      if (!res.ok) throw new Error(json.error || "불러오기 실패");
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "불러오기 실패");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (isLoading && !data) {
    return <p className="text-sm text-slate-500">불러오는 중...</p>;
  }

  if (error && !data) {
    return (
      <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">
        {error}
      </p>
    );
  }

  if (!data) return null;

  const { summary } = data;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="등록 정비원"
          value={summary.workerCount}
          hint={`활성 ${summary.activeWorkers.toLocaleString("ko-KR")}명`}
        />
        <KpiCard
          label="사업소"
          value={summary.officeCount}
          hint="원자력 부문 인력운영"
        />
        <KpiCard
          label="프로젝트 / 공사"
          value={`${summary.projectCount} / ${summary.workCount}`}
          hint={`진행 가능 ${summary.activeProjects}건`}
        />
        <KpiCard
          label="자격 / 승인대기"
          value={`${summary.qualificationCount} / ${summary.pendingApprovals}`}
          hint="자격 등록 · 승인함"
        />
      </div>

      <DashboardMatrix onChanged={() => void load()} />

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-800">
              최근 인력운영 로그
            </h2>
            <p className="mt-1 text-xs text-slate-500">변경 이력</p>
          </div>
          <ul className="max-h-[360px] divide-y divide-slate-100 overflow-y-auto">
            {data.recentLogs.length === 0 ? (
              <li className="px-5 py-8 text-center text-sm text-slate-400">
                로그가 없습니다.
              </li>
            ) : (
              data.recentLogs.map((log, idx) => (
                <li key={`${log.t}-${idx}`} className="px-5 py-3">
                  <p className="text-xs text-slate-400">{log.t || "-"}</p>
                  <p className="mt-0.5 text-sm text-slate-700">{log.m}</p>
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-800">
              O/H · 프로젝트 일정
            </h2>
            <p className="mt-1 text-xs text-slate-500">최근 등록된 일정</p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3 font-medium">사업소</th>
                  <th className="px-5 py-3 font-medium">공사명</th>
                  <th className="px-5 py-3 font-medium">시작</th>
                  <th className="px-5 py-3 font-medium">종료</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.projects.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3">{p.o}</td>
                    <td className="px-5 py-3 font-medium text-slate-800">
                      {p.n}
                    </td>
                    <td className="px-5 py-3">{p.s}</td>
                    <td className="px-5 py-3">{p.e}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
