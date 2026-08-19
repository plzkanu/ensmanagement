"use client";

import { FormEvent, useEffect, useState } from "react";
import { AssignmentPanel } from "@/components/assignment-panel";
import { ProjectsGantt } from "@/components/projects-gantt";
import { canEditAs, postEnsAction } from "@/lib/client-ens";
import type { ProjectSchedule, SessionUser, WorkRequest } from "@/lib/types";
import { OFFICE_GROUPS } from "@/lib/types";

interface WorkRow extends WorkRequest {
  needCount?: number;
  assignmentCount?: number;
}

interface ProjectsResponse {
  projects: ProjectSchedule[];
  works: WorkRow[];
  offices: string[];
  me?: SessionUser;
  error?: string;
}

const ALL_OFFICES = Object.values(OFFICE_GROUPS).flat();

export function ProjectsPanel() {
  const [data, setData] = useState<ProjectsResponse | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [projectForm, setProjectForm] = useState<Partial<ProjectSchedule> | null>(
    null,
  );
  const [workForm, setWorkForm] = useState<{
    n: string;
    ohId?: number;
    s: string;
    e: string;
    need: number;
    managerComment: string;
    office: string;
  } | null>(null);

  async function load() {
    setIsLoading(true);
    try {
      const res = await fetch("/api/ens?section=projects");
      const json = (await res.json()) as ProjectsResponse;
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

  async function saveProject(event: FormEvent) {
    event.preventDefault();
    if (!projectForm?.n || !projectForm.o || !projectForm.s || !projectForm.e) {
      return;
    }
    setIsSaving(true);
    setError("");
    setInfo("");
    try {
      await postEnsAction("upsertProject", {
        project: {
          id: projectForm.id,
          n: projectForm.n,
          o: projectForm.o,
          s: projectForm.s,
          e: projectForm.e,
          region: projectForm.region || "국내",
          plant: projectForm.plant || "",
          site: projectForm.site || "",
          unit: projectForm.unit || "",
          st: projectForm.st || "진행",
        },
      });
      setInfo("프로젝트가 저장되었습니다.");
      setProjectForm(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장 실패");
    } finally {
      setIsSaving(false);
    }
  }

  async function saveWork(event: FormEvent) {
    event.preventDefault();
    if (!workForm) return;
    setIsSaving(true);
    setError("");
    setInfo("");
    try {
      await postEnsAction("createWork", { work: workForm });
      setInfo("공사 요청이 등록되었습니다.");
      setWorkForm(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장 실패");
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

      <ProjectsGantt
        projects={data?.projects ?? []}
        works={data?.works ?? []}
      />

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              계획예방정비(O/H) 일정
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {(data?.projects.length ?? 0).toLocaleString("ko-KR")}건
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setProjectForm({
                n: "",
                o: data?.me?.office || ALL_OFFICES[0],
                s: "",
                e: "",
                region: "국내",
                st: "진행",
              })
            }
            className="rounded-lg bg-[#004b87] px-4 py-2 text-sm font-medium text-white hover:bg-[#003a6b]"
          >
            일정 추가
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">사업소</th>
                <th className="px-5 py-3 font-medium">공사명</th>
                <th className="px-5 py-3 font-medium">지역</th>
                <th className="px-5 py-3 font-medium">호기</th>
                <th className="px-5 py-3 font-medium">시작</th>
                <th className="px-5 py-3 font-medium">종료</th>
                <th className="px-5 py-3 font-medium">작업</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.projects ?? []).map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/80">
                  <td className="px-5 py-3">{p.o}</td>
                  <td className="px-5 py-3 font-medium text-slate-800">{p.n}</td>
                  <td className="px-5 py-3">{p.region || p.plant || "-"}</td>
                  <td className="px-5 py-3">{p.unit || "-"}</td>
                  <td className="px-5 py-3">{p.s}</td>
                  <td className="px-5 py-3">{p.e}</td>
                  <td className="px-5 py-3">
                    <button
                      type="button"
                      disabled={!canEditAs(data?.me, p.o)}
                      onClick={() => setProjectForm({ ...p })}
                      className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    >
                      수정
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">공사 인력요청</h2>
            <p className="mt-1 text-xs text-slate-500">
              {(data?.works.length ?? 0).toLocaleString("ko-KR")}건
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setWorkForm({
                n: "",
                s: "",
                e: "",
                need: 1,
                managerComment: "",
                office: data?.me?.office || ALL_OFFICES[0],
                ohId: data?.projects[0]?.id,
              })
            }
            className="rounded-lg bg-[#004b87] px-4 py-2 text-sm font-medium text-white hover:bg-[#003a6b]"
          >
            공사 요청
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">공사명</th>
                <th className="px-5 py-3 font-medium">신청자</th>
                <th className="px-5 py-3 font-medium">투입일정</th>
                <th className="px-5 py-3 font-medium">필요/확보</th>
                <th className="px-5 py-3 font-medium">상태</th>
                <th className="px-5 py-3 font-medium">비고</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.works ?? []).length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-sm text-slate-400"
                  >
                    등록된 공사 요청이 없습니다.
                  </td>
                </tr>
              ) : (
                (data?.works ?? []).map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-medium text-slate-800">
                      {w.n}
                    </td>
                    <td className="px-5 py-3">{w.applicant || "-"}</td>
                    <td className="px-5 py-3">
                      {w.s} ~ {w.e}
                    </td>
                    <td className="px-5 py-3">
                      {w.needCount ?? (typeof w.need === "number" ? w.need : "-")}
                      {" / "}
                      {typeof w.secured === "number" ? w.secured : 0}
                    </td>
                    <td className="px-5 py-3">{w.status || "-"}</td>
                    <td className="px-5 py-3 text-slate-500">
                      {w.managerComment || "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AssignmentPanel
        works={data?.works ?? []}
        me={data?.me}
        onChanged={load}
      />

      {projectForm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#004b87]">
              {projectForm.id ? "일정 수정" : "일정 추가"}
            </h2>
            <form onSubmit={saveProject} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  공사명
                </label>
                <input
                  required
                  value={projectForm.n || ""}
                  onChange={(e) =>
                    setProjectForm({ ...projectForm, n: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  사업소
                </label>
                <select
                  required
                  value={projectForm.o || ""}
                  onChange={(e) =>
                    setProjectForm({ ...projectForm, o: e.target.value })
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    시작
                  </label>
                  <input
                    required
                    type="date"
                    value={projectForm.s || ""}
                    onChange={(e) =>
                      setProjectForm({ ...projectForm, s: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    종료
                  </label>
                  <input
                    required
                    type="date"
                    value={projectForm.e || ""}
                    onChange={(e) =>
                      setProjectForm({ ...projectForm, e: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    호기
                  </label>
                  <input
                    value={projectForm.unit || ""}
                    onChange={(e) =>
                      setProjectForm({ ...projectForm, unit: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    상태
                  </label>
                  <select
                    value={String(projectForm.st || "진행")}
                    onChange={(e) =>
                      setProjectForm({ ...projectForm, st: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                  >
                    <option value="진행">진행</option>
                    <option value="예정">예정</option>
                    <option value="완료">완료</option>
                  </select>
                </div>
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setProjectForm(null)}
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

      {workForm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#004b87]">공사 요청</h2>
            <form onSubmit={saveWork} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  공사명
                </label>
                <input
                  required
                  value={workForm.n}
                  onChange={(e) =>
                    setWorkForm({ ...workForm, n: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  연계 O/H
                </label>
                <select
                  value={workForm.ohId || ""}
                  onChange={(e) =>
                    setWorkForm({
                      ...workForm,
                      ohId: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                >
                  <option value="">없음</option>
                  {(data?.projects ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.o}] {p.n}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    시작
                  </label>
                  <input
                    required
                    type="date"
                    value={workForm.s}
                    onChange={(e) =>
                      setWorkForm({ ...workForm, s: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    종료
                  </label>
                  <input
                    required
                    type="date"
                    value={workForm.e}
                    onChange={(e) =>
                      setWorkForm({ ...workForm, e: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  필요인원
                </label>
                <input
                  type="number"
                  min={1}
                  value={workForm.need}
                  onChange={(e) =>
                    setWorkForm({
                      ...workForm,
                      need: Number(e.target.value) || 1,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  비고
                </label>
                <input
                  value={workForm.managerComment}
                  onChange={(e) =>
                    setWorkForm({
                      ...workForm,
                      managerComment: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                />
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWorkForm(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-100"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-lg bg-[#004b87] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#003a6b] disabled:opacity-60"
                >
                  {isSaving ? "저장 중..." : "등록"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
