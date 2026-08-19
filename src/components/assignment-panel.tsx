"use client";

import { useEffect, useMemo, useState } from "react";
import { postEnsAction } from "@/lib/client-ens";
import type { SessionUser, WorkAssignment, WorkRequest, Worker } from "@/lib/types";
import { OFFICE_GROUPS } from "@/lib/types";
import { NUCLEAR_ASSIGNMENT_GRADES } from "@/lib/roster-office";

interface WorkRow extends WorkRequest {
  needCount?: number;
  assignmentCount?: number;
}

interface ProjectsResponse {
  projects: Array<{ id: number; n: string; o: string }>;
  works: WorkRow[];
  me?: SessionUser;
  error?: string;
}

const ALL_OFFICES = Object.values(OFFICE_GROUPS).flat();

export function AssignmentPanel({
  works,
  me,
  onChanged,
}: {
  works: WorkRow[];
  me?: SessionUser;
  onChanged: () => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState<number | "">(
    works[0]?.id || "",
  );
  const [office, setOffice] = useState("");
  const [grade, setGrade] = useState("");
  const [q, setQ] = useState("");
  const [minToeic, setMinToeic] = useState("");
  const [minYears, setMinYears] = useState("");
  const [pq, setPq] = useState<"all" | "yes" | "no">("all");
  const [candidates, setCandidates] = useState<Worker[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const selectedWork = useMemo(
    () => works.find((w) => w.id === selectedId) || null,
    [works, selectedId],
  );

  useEffect(() => {
    if (!selectedId && works[0]) setSelectedId(works[0].id);
  }, [works, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    async function loadCandidates() {
      setIsLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({
          section: "candidates",
          workId: String(selectedId),
        });
        if (office) params.set("office", office);
        if (grade) params.set("grade", grade);
        if (q.trim()) params.set("q", q.trim());
        if (minToeic) params.set("minToeic", minToeic);
        if (minYears) params.set("minYears", minYears);
        if (pq !== "all") params.set("pq", pq);
        const res = await fetch(`/api/ens?${params}`);
        const json = (await res.json()) as {
          candidates?: Worker[];
          error?: string;
        };
        if (!res.ok) throw new Error(json.error || "후보 조회 실패");
        if (!cancelled) {
          setCandidates(json.candidates || []);
          setSelected({});
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "후보 조회 실패");
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    const t = setTimeout(() => void loadCandidates(), 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [selectedId, office, grade, q, minToeic, minYears, pq]);

  async function handleAssign() {
    if (!selectedWork) return;
    const picks = candidates
      .filter((c) => selected[String(c.empNo)])
      .map((c) => ({
        empNo: String(c.empNo),
        person: c.name,
        office: c.office,
      }));
    if (!picks.length) {
      setError("배정할 인력을 선택해 주세요.");
      return;
    }
    setIsSaving(true);
    setError("");
    setInfo("");
    try {
      const result = await postEnsAction<{ created: number }>("assignWorkers", {
        workId: selectedWork.id,
        picks,
        cond: selectedWork.managerComment || "",
      });
      setInfo(`${result.created}명 배정 요청이 등록되었습니다. (승인함 대기)`);
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "배정 실패");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleRemove(a: WorkAssignment) {
    if (!selectedWork) return;
    if (!confirm(`${a.person} 배정을 해제할까요?`)) return;
    setError("");
    try {
      await postEnsAction("removeAssignment", {
        workId: selectedWork.id,
        empNo: a.empNo,
      });
      setInfo("배정이 해제되었습니다.");
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "해제 실패");
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="text-sm font-semibold text-slate-800">인력 배정</h2>
        <p className="mt-1 text-xs text-slate-500">
          공사에 후보 인력을 배정하면 수신 사업소 승인함으로 요청이 생성됩니다.
        </p>
      </div>

      <div className="space-y-4 px-5 py-5">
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

        <div className="grid gap-3 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              대상 공사
            </label>
            <select
              value={selectedId}
              onChange={(e) =>
                setSelectedId(e.target.value ? Number(e.target.value) : "")
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
            >
              {works.length === 0 ? (
                <option value="">공사 없음</option>
              ) : (
                works.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.n} ({w.s}~{w.e}) · 필요{" "}
                    {w.needCount ??
                      (typeof w.need === "number" ? w.need : 0)}{" "}
                    · 확보 {typeof w.secured === "number" ? w.secured : 0}
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              사업소
            </label>
            <select
              value={office}
              onChange={(e) => setOffice(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
            >
              <option value="">전체</option>
              {(me?.office
                ? [me.office, ...ALL_OFFICES.filter((o) => o !== me.office)]
                : ALL_OFFICES
              ).map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              투입등급
            </label>
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
            >
              <option value="">전체</option>
              {NUCLEAR_ASSIGNMENT_GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              최소 TOEIC
            </label>
            <input
              type="number"
              value={minToeic}
              onChange={(e) => setMinToeic(e.target.value)}
              placeholder="예: 700"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              최소경력(년)
            </label>
            <input
              type="number"
              value={minYears}
              onChange={(e) => setMinYears(e.target.value)}
              placeholder="예: 3"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[180px] flex-1">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              후보 검색
            </label>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="이름·사번·부서"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              PQ
            </label>
            <select
              value={pq}
              onChange={(e) => setPq(e.target.value as "all" | "yes" | "no")}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
            >
              <option value="all">전체</option>
              <option value="yes">PQ만</option>
              <option value="no">PQ제외</option>
            </select>
          </div>
          <button
            type="button"
            disabled={isSaving || !selectedWork}
            onClick={() => void handleAssign()}
            className="rounded-lg bg-[#004b87] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#003a6b] disabled:opacity-60"
          >
            {isSaving ? "배정 중..." : "선택 인력 배정 요청"}
          </button>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <div className="overflow-hidden rounded-lg border border-slate-200">
            <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-600">
              가용 후보 {isLoading ? "..." : candidates.length.toLocaleString("ko-KR")}명
            </div>
            <div className="max-h-72 overflow-y-auto">
              {candidates.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-slate-400">
                  조건에 맞는 후보가 없습니다.
                </p>
              ) : (
                candidates.map((c) => (
                  <label
                    key={c.empNo}
                    className="flex cursor-pointer items-center gap-3 border-b border-slate-50 px-4 py-2.5 text-sm hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={!!selected[String(c.empNo)]}
                      onChange={(e) =>
                        setSelected((prev) => ({
                          ...prev,
                          [String(c.empNo)]: e.target.checked,
                        }))
                      }
                    />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium text-slate-800">
                        {c.name}
                      </span>
                      <span className="ml-2 text-xs text-slate-500">
                        {c.empNo} · {c.office}
                        {c.assignmentGrade
                          ? ` · ${c.assignmentGrade}`
                          : ""}
                      </span>
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200">
            <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-600">
              현재 배정 {(selectedWork?.assignments || []).length}명
            </div>
            <div className="max-h-72 overflow-y-auto">
              {(selectedWork?.assignments || []).length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-slate-400">
                  배정된 인력이 없습니다.
                </p>
              ) : (
                (selectedWork?.assignments || []).map((a) => (
                  <div
                    key={`${a.empNo}-${a.requestId}`}
                    className="flex items-center justify-between gap-2 border-b border-slate-50 px-4 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-800">
                        {a.person}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          {a.empNo} · {a.office}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">{a.status}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemove(a)}
                      className="rounded-md border border-red-200 px-2.5 py-1 text-xs text-red-600 hover:bg-red-50"
                    >
                      해제
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export type { ProjectsResponse };
