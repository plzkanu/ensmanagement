"use client";

import { useMemo, useState } from "react";
import type { ProjectSchedule, WorkRequest } from "@/lib/types";
import {
  activeWorksForGantt,
  ganttBarStyle,
  projectStatusByDate,
  workProgress,
} from "@/lib/schedule-ui";

export function ProjectsGantt({
  projects,
  works,
}: {
  projects: ProjectSchedule[];
  works: WorkRequest[];
}) {
  const years = useMemo(() => {
    const set = new Set<number>();
    for (const p of projects) {
      if (p.s) set.add(Number(p.s.slice(0, 4)));
      if (p.e) set.add(Number(p.e.slice(0, 4)));
    }
    const list = [...set].filter(Boolean).sort();
    return list.length ? list : [new Date().getFullYear()];
  }, [projects]);

  const [year, setYear] = useState(years[years.length - 1] || new Date().getFullYear());
  const workRows = useMemo(() => activeWorksForGantt(works), [works]);

  const yearProjects = projects.filter((p) => {
    if (!p.s || !p.e) return false;
    return p.s.slice(0, 4) <= String(year) && p.e.slice(0, 4) >= String(year);
  });

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              O/H 일정 간트
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              연도별 계획예방정비 일정 타임라인
            </p>
          </div>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}년
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-3 px-5 py-4">
          <div className="relative mb-2 h-6 text-[10px] text-slate-400">
            {["1월", "4월", "7월", "10월", "12월"].map((label, i) => (
              <span
                key={label}
                className="absolute"
                style={{ left: `${i * 25}%` }}
              >
                {label}
              </span>
            ))}
          </div>
          {yearProjects.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              해당 연도 일정이 없습니다.
            </p>
          ) : (
            yearProjects.map((p) => {
              const bar = ganttBarStyle(p.s, p.e, year);
              const state = projectStatusByDate(p.s, p.e);
              return (
                <div key={p.id} className="grid grid-cols-[220px_1fr] gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {p.n}
                    </p>
                    <p className="text-xs text-slate-500">
                      {p.o} · {p.s} ~ {p.e}
                    </p>
                  </div>
                  <div className="relative h-8 rounded-md bg-slate-100">
                    {bar.visible ? (
                      <div
                        className={`absolute top-1 bottom-1 rounded-md ${
                          state === "진행중"
                            ? "bg-[#004b87]"
                            : state === "예정"
                              ? "bg-[#009ada]/70"
                              : "bg-slate-400"
                        }`}
                        style={{ left: bar.left, width: bar.width }}
                        title={`${p.s} ~ ${p.e}`}
                      />
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-800">
            공사 진행 현황 (90일)
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            진행중 · 착수 예정 공사 {workRows.length.toLocaleString("ko-KR")}건
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {workRows.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-400">
              표시할 공사가 없습니다.
            </p>
          ) : (
            workRows.slice(0, 12).map((w) => {
              const { state, progress, dday, need, secured } = workProgress(w);
              return (
                <div key={w.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span
                        className={`mr-2 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          state === "진행중"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-sky-50 text-sky-700"
                        }`}
                      >
                        {state}
                      </span>
                      <span className="text-sm font-medium text-slate-800">
                        {w.n}
                      </span>
                      <p className="mt-1 text-xs text-slate-500">
                        {w.s} ~ {w.e} · 인력 {secured}/{need}
                        {state === "진행중" ? ` · 잔여 ${dday}일` : ` · D-${dday}`}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#004b87]"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
