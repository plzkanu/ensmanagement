"use client";

import { useEffect, useState } from "react";
import { canEditAs, postEnsAction } from "@/lib/client-ens";
import {
  LANG_SCORE_OPTIONS,
  LANGUAGE_EQUIV,
  languageLabel,
  type LanguageRecord,
} from "@/lib/language";
import { employmentYears } from "@/lib/schedule-ui";
import type { EtisWorkerDetail } from "@/lib/etis/types";
import type {
  EmploymentHistory,
  Qualification,
  SessionUser,
  Worker,
} from "@/lib/types";

interface DetailResponse {
  worker: Worker;
  language: LanguageRecord | null;
  employment: EmploymentHistory[];
  dispatchHistory: unknown[];
  currentDispatch: { p?: string; s?: string; e?: string } | null;
  qualifications: Qualification[];
  etis?: EtisWorkerDetail;
  me?: SessionUser;
  error?: string;
}

export function WorkerDetailModal({
  empNo,
  onClose,
  onChanged,
}: {
  empNo: string;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const [data, setData] = useState<DetailResponse | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [langType, setLangType] = useState("TOEIC");
  const [langValue, setLangValue] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function load() {
    setIsLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/ens?section=workerDetail&empNo=${encodeURIComponent(empNo)}`,
      );
      const json = (await res.json()) as DetailResponse;
      if (!res.ok) throw new Error(json.error || "조회 실패");
      setData(json);
      setLangType(json.language?.type || "TOEIC");
      setLangValue(json.language?.value || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empNo]);

  async function saveLanguage() {
    if (!data) return;
    setIsSaving(true);
    setError("");
    try {
      await postEnsAction("updateLanguage", {
        empNo,
        type: langType,
        value: langValue,
      });
      setInfo("어학성적이 저장되었습니다.");
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장 실패");
    } finally {
      setIsSaving(false);
    }
  }

  async function togglePq() {
    if (!data) return;
    setIsSaving(true);
    setError("");
    try {
      await postEnsAction("setPq", {
        empNo,
        pq: !data.worker.pq,
      });
      setInfo(data.worker.pq ? "PQ가 해제되었습니다." : "PQ로 지정되었습니다.");
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "PQ 변경 실패");
    } finally {
      setIsSaving(false);
    }
  }

  const editable = canEditAs(data?.me, data?.worker.office || "");
  const totalYears = data
    ? employmentYears(data.employment, empNo)
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#004b87]">
              {data?.worker.name || "정비원 상세"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              사번 {empNo}
              {data?.worker.office ? ` · ${data.worker.office}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
          >
            닫기
          </button>
        </div>

        <div className="max-h-[calc(92vh-72px)] space-y-5 overflow-y-auto px-6 py-5">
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

          {isLoading || !data ? (
            <p className="text-sm text-slate-500">불러오는 중...</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 px-4 py-3">
                  <p className="text-xs text-slate-500">투입등급</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {data.worker.assignmentGrade || "-"}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 px-4 py-3">
                  <p className="text-xs text-slate-500">총 경력</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {totalYears.toLocaleString("ko-KR")}년
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 px-4 py-3">
                  <p className="text-xs text-slate-500">어학</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {languageLabel(data.language)}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-800">
                    어학성적
                  </h3>
                  {data.me?.role === "admin" ? (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void togglePq()}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                        data.worker.pq
                          ? "bg-amber-50 text-amber-800"
                          : "border border-slate-300 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {data.worker.pq ? "PQ 해당 (해제)" : "PQ 지정"}
                    </button>
                  ) : data.worker.pq ? (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                      PQ
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    disabled={!editable}
                    value={langType}
                    onChange={(e) => {
                      setLangType(e.target.value);
                      setLangValue(
                        (LANG_SCORE_OPTIONS[e.target.value] || [])[0] || "",
                      );
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    {Object.keys(LANG_SCORE_OPTIONS).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <select
                    disabled={!editable}
                    value={langValue}
                    onChange={(e) => setLangValue(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="">선택</option>
                    {(LANG_SCORE_OPTIONS[langType] || []).map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!editable || isSaving || !langValue}
                    onClick={() => void saveLanguage()}
                    className="rounded-lg bg-[#004b87] px-4 py-2 text-sm font-medium text-white hover:bg-[#003a6b] disabled:opacity-60"
                  >
                    저장
                  </button>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-800">
                  근무·파견 경력
                </h3>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                      <tr>
                        <th className="px-4 py-2">사업소</th>
                        <th className="px-4 py-2">노형</th>
                        <th className="px-4 py-2">시작</th>
                        <th className="px-4 py-2">종료</th>
                        <th className="px-4 py-2">출처</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.employment.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-4 py-6 text-center text-slate-400"
                          >
                            경력 기록이 없습니다.
                          </td>
                        </tr>
                      ) : (
                        data.employment.map((h, idx) => (
                          <tr key={`${h.key}-${idx}`}>
                            <td className="px-4 py-2">{h.office}</td>
                            <td className="px-4 py-2">{h.reactor || "-"}</td>
                            <td className="px-4 py-2">{h.start || "-"}</td>
                            <td className="px-4 py-2">{h.end || "현재"}</td>
                            <td className="px-4 py-2">{h.source || "-"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                {data.currentDispatch ? (
                  <p className="mt-2 text-xs text-amber-700">
                    현재 파견: {String(data.currentDispatch.p || "")} (
                    {String(data.currentDispatch.s || "")} ~{" "}
                    {String(data.currentDispatch.e || "")})
                  </p>
                ) : null}
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-800">
                  보유 자격
                </h3>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                      <tr>
                        <th className="px-4 py-2">자격</th>
                        <th className="px-4 py-2">이력</th>
                        <th className="px-4 py-2">취득</th>
                        <th className="px-4 py-2">만료</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.qualifications.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-4 py-6 text-center text-slate-400"
                          >
                            자격 기록이 없습니다.
                          </td>
                        </tr>
                      ) : (
                        data.qualifications.map((q, idx) => (
                          <tr key={`${q._recordId}-${idx}`}>
                            <td className="px-4 py-2 font-medium">{q.it}</td>
                            <td className="px-4 py-2">
                              {q.historyStatus || "-"}
                            </td>
                            <td className="px-4 py-2">{q.acq || "-"}</td>
                            <td className="px-4 py-2">{q.e || "-"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-800">
                  엔지니어링협회
                </h3>
                {data.etis?.warning ? (
                  <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    {data.etis.warning}
                  </p>
                ) : null}
                {!data.etis?.profile ? (
                  <p className="rounded-lg border border-slate-200 px-4 py-6 text-center text-sm text-slate-400">
                    엔지니어링협회 등록 정보가 없습니다.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="rounded-lg border border-slate-200 px-4 py-3">
                        <p className="text-xs text-slate-500">협회 성명</p>
                        <p className="mt-1 text-sm font-semibold text-slate-800">
                          {data.etis.profile.name || "-"}
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 px-4 py-3">
                        <p className="text-xs text-slate-500">생년월일(앞6)</p>
                        <p className="mt-1 text-sm font-semibold text-slate-800">
                          {data.etis.profile.birthNumberFront || "-"}
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 px-4 py-3">
                        <p className="text-xs text-slate-500">협회 입사일</p>
                        <p className="mt-1 text-sm font-semibold text-slate-800">
                          {data.etis.profile.hireDate || "-"}
                        </p>
                      </div>
                    </div>
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="min-w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                          <tr>
                            <th className="px-4 py-2">전문분야</th>
                            <th className="px-4 py-2">등급</th>
                            <th className="px-4 py-2">상태</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.etis.profile.specialties.length === 0 ? (
                            <tr>
                              <td
                                colSpan={3}
                                className="px-4 py-6 text-center text-slate-400"
                              >
                                등록된 전문분야가 없습니다.
                              </td>
                            </tr>
                          ) : (
                            data.etis.profile.specialties.map((s) => (
                              <tr key={s.id}>
                                <td className="px-4 py-2 font-medium">
                                  {s.specialtyName}
                                </td>
                                <td className="px-4 py-2">{s.gradeName}</td>
                                <td className="px-4 py-2">
                                  {s.isActive ? (
                                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">
                                      유효
                                    </span>
                                  ) : (
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                                      이력
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              <details className="rounded-lg border border-slate-200 px-4 py-3">
                <summary className="cursor-pointer text-sm font-medium text-slate-700">
                  어학 선별기준 (TOEIC 환산)
                </summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {Object.entries(LANGUAGE_EQUIV).map(([name, rows]) => (
                    <div key={name}>
                      <p className="mb-1 text-xs font-semibold text-slate-600">
                        {name}
                      </p>
                      <ul className="space-y-1 text-xs text-slate-500">
                        {rows.map(([label, score]) => (
                          <li key={label}>
                            {label} ≈ TOEIC {score}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </details>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
