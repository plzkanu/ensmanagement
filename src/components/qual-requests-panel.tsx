"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { postEnsAction } from "@/lib/client-ens";
import {
  add3YearsMinus1,
  QITEM_FIELDS,
  QUAL_REQUEST_TYPES,
  todayYmd,
} from "@/lib/qual-workflow";
import type { QualRequest, SessionUser, Worker } from "@/lib/types";

interface QualReqResponse {
  qualRequests?: QualRequest[];
  me?: SessionUser;
  error?: string;
}

type Tab = "apply" | "review" | "history";

export function QualRequestsPanel() {
  const [tab, setTab] = useState<Tab>("apply");
  const [requests, setRequests] = useState<QualRequest[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [me, setMe] = useState<SessionUser | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");

  const [empNo, setEmpNo] = useState("");
  const [item, setItem] = useState<string>(QITEM_FIELDS[1]);
  const [lv, setLv] = useState(2);
  const [type, setType] = useState<string>(QUAL_REQUEST_TYPES[0]);
  const [memo, setMemo] = useState("");
  const [files, setFiles] = useState<string[]>([]);

  const [reviewing, setReviewing] = useState<QualRequest | null>(null);
  const [reviewForm, setReviewForm] = useState({
    acq: todayYmd(),
    exp: add3YearsMinus1(todayYmd()),
    result: "합격",
    score: "",
    exam: "",
    appr: "",
    note: "",
  });

  async function load() {
    setIsLoading(true);
    setError("");
    try {
      const [qualRes, workerRes] = await Promise.all([
        fetch("/api/ens?section=qualifications"),
        fetch("/api/ens?section=workers"),
      ]);
      const qualJson = (await qualRes.json()) as QualReqResponse;
      const workerJson = (await workerRes.json()) as {
        workers?: Worker[];
        me?: SessionUser;
        error?: string;
      };
      if (!qualRes.ok) throw new Error(qualJson.error || "조회 실패");
      setRequests(qualJson.qualRequests || []);
      setMe(qualJson.me || workerJson.me || null);
      setWorkers(workerJson.workers || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const pending = useMemo(
    () => requests.filter((r) => r.status === "검토중"),
    [requests],
  );

  const historyRows = useMemo(() => {
    let rows = requests;
    if (statusFilter) rows = rows.filter((r) => r.status === statusFilter);
    const q = search.trim().toLowerCase();
    if (q) {
      rows = rows.filter((r) =>
        [r.n, r.sn, r.no, r.item, r.o].join(" ").toLowerCase().includes(q),
      );
    }
    return rows;
  }, [requests, statusFilter, search]);

  async function handleApply(e: FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    if (!empNo) {
      setError("대상 직원을 선택하세요.");
      return;
    }
    if (!files.length) {
      setError("신청서류 파일명을 한 개 이상 등록하세요.");
      return;
    }
    try {
      const res = await postEnsAction<{ request: QualRequest }>(
        "submitQualRequest",
        { empNo, item, lv, type, memo, files },
      );
      setInfo(`${res.request.no} 자격신청이 접수되었습니다.`);
      setMemo("");
      setFiles([]);
      setTab("history");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "신청 실패");
    }
  }

  async function handleReject(id: number) {
    const reason = window.prompt("반려 사유", "서류 미비") || "";
    if (!reason) return;
    try {
      await postEnsAction("rejectQualRequest", { id, reason });
      setInfo("신청이 반려되었습니다.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "반려 실패");
    }
  }

  async function handleIssue(e: FormEvent) {
    e.preventDefault();
    if (!reviewing) return;
    try {
      const res = await postEnsAction<{ request: QualRequest }>(
        "finalizeQualIssue",
        {
          id: reviewing.id,
          review: {
            ...reviewForm,
            exam: reviewForm.exam || me?.name || "",
            appr: reviewForm.appr || me?.name || "",
            examDate: todayYmd(),
            apprDate: todayYmd(),
            date: todayYmd(),
          },
        },
      );
      setInfo(
        res.request.status === "발급"
          ? `발급 완료 · ${res.request.cno}`
          : "심사 불합격으로 반려 처리되었습니다.",
      );
      setReviewing(null);
      setTab("history");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "발급 실패");
    }
  }

  const isAdmin = me?.role === "admin";

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">
            자격 신청 · 심사 · 발급
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            신청 → 검토중 → 발급/반려. 심사·발급은 본사 담당자만 가능합니다.
          </p>
        </div>
        <div className="flex gap-1">
          {(
            [
              ["apply", "신청"],
              ["review", `심사(${pending.length})`],
              ["history", "이력"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                tab === key
                  ? "bg-[#004b87] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="mx-5 mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </p>
      ) : null}
      {info ? (
        <p className="mx-5 mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {info}
        </p>
      ) : null}

      {isLoading ? (
        <p className="px-5 py-8 text-sm text-slate-500">불러오는 중...</p>
      ) : tab === "apply" ? (
        <form onSubmit={handleApply} className="space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                대상 직원
              </label>
              <select
                value={empNo}
                onChange={(e) => setEmpNo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              >
                <option value="">선택</option>
                {workers.slice(0, 800).map((w) => (
                  <option key={w.empNo} value={w.empNo}>
                    {w.name} ({w.empNo}) · {w.office}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                신청 구분
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {QUAL_REQUEST_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                자격 종목
              </label>
              <select
                value={item}
                onChange={(e) => {
                  setItem(e.target.value);
                  setLv(e.target.value === "계측일반" ? 1 : 2);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {QITEM_FIELDS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                LEVEL
              </label>
              <select
                value={lv}
                onChange={(e) => setLv(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {item === "계측일반" ? (
                  <option value={1}>I</option>
                ) : (
                  <>
                    <option value={2}>II</option>
                    <option value={3}>III</option>
                  </>
                )}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              신청서류 파일명 (쉼표 구분)
            </label>
            <input
              value={files.join(", ")}
              onChange={(e) =>
                setFiles(
                  e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                )
              }
              placeholder="예: 신청서.pdf, 경력증명.pdf"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              메모
            </label>
            <textarea
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-[#004b87] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#003a6b]"
          >
            자격신청 제출
          </button>
        </form>
      ) : tab === "review" ? (
        <div className="overflow-x-auto p-5">
          {!isAdmin ? (
            <p className="text-sm text-amber-700">
              심사 처리는 본사 공무팀 자격담당자(관리자)만 가능합니다.
            </p>
          ) : null}
          <table className="mt-3 min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2">신청번호</th>
                <th className="px-3 py-2">대상자</th>
                <th className="px-3 py-2">종목·등급</th>
                <th className="px-3 py-2">구분</th>
                <th className="px-3 py-2">신청일</th>
                <th className="px-3 py-2">처리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pending.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2">{r.no}</td>
                  <td className="px-3 py-2">
                    {r.n} ({r.sn}) · {r.o}
                  </td>
                  <td className="px-3 py-2">
                    {r.item} L{r.lv}
                  </td>
                  <td className="px-3 py-2">{r.type}</td>
                  <td className="px-3 py-2">{r.date}</td>
                  <td className="px-3 py-2">
                    {isAdmin ? (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setReviewing(r);
                            setReviewForm((f) => ({
                              ...f,
                              acq: todayYmd(),
                              exp: add3YearsMinus1(todayYmd()),
                              exam: me?.name || "",
                              appr: me?.name || "",
                            }));
                          }}
                          className="rounded-md bg-emerald-600 px-2 py-1 text-xs text-white"
                        >
                          심사·발급
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReject(r.id)}
                          className="rounded-md border border-red-300 px-2 py-1 text-xs text-red-600"
                        >
                          반려
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">대기</span>
                    )}
                  </td>
                </tr>
              ))}
              {!pending.length ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-3 py-8 text-center text-slate-400"
                  >
                    검토중 신청이 없습니다.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-5">
          <div className="mb-3 flex flex-wrap gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">전체 상태</option>
              <option value="검토중">검토중</option>
              <option value="발급">발급</option>
              <option value="반려">반려</option>
            </select>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="이름·사번·신청번호"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <span className="self-center text-xs text-slate-500">
              {historyRows.length}건
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2">신청번호</th>
                  <th className="px-3 py-2">대상자</th>
                  <th className="px-3 py-2">종목</th>
                  <th className="px-3 py-2">상태</th>
                  <th className="px-3 py-2">발급번호</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historyRows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2">{r.no}</td>
                    <td className="px-3 py-2">
                      {r.n} ({r.sn})
                    </td>
                    <td className="px-3 py-2">
                      {r.item} L{r.lv} · {r.type}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${
                          r.status === "발급"
                            ? "bg-emerald-50 text-emerald-700"
                            : r.status === "반려"
                              ? "bg-red-50 text-red-600"
                              : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {r.status}
                      </span>
                      {r.rejectReason ? (
                        <span className="ml-1 text-xs text-slate-400">
                          {r.rejectReason}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">{r.cno || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {reviewing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleIssue}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
          >
            <h3 className="text-lg font-bold text-[#004b87]">
              자격심사 · 최종발급
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {reviewing.no} · {reviewing.n} · {reviewing.item} L{reviewing.lv}
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm">취득일</label>
                <input
                  type="date"
                  required
                  value={reviewForm.acq}
                  onChange={(e) =>
                    setReviewForm({
                      ...reviewForm,
                      acq: e.target.value,
                      exp: add3YearsMinus1(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm">만료일</label>
                <input
                  type="date"
                  required
                  value={reviewForm.exp}
                  onChange={(e) =>
                    setReviewForm({ ...reviewForm, exp: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm">심사결과</label>
                <select
                  value={reviewForm.result}
                  onChange={(e) =>
                    setReviewForm({ ...reviewForm, result: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="합격">합격</option>
                  <option value="불합격">불합격</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm">시험점수</label>
                <input
                  value={reviewForm.score}
                  onChange={(e) =>
                    setReviewForm({ ...reviewForm, score: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="N/A 가능"
                />
              </div>
            </div>
            <div className="mt-3">
              <label className="mb-1 block text-sm">비고</label>
              <textarea
                value={reviewForm.note}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, note: e.target.value })
                }
                rows={2}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewing(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
              >
                취소
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#004b87] px-4 py-2 text-sm font-medium text-white"
              >
                {reviewForm.result === "합격" ? "최종발급" : "불합격 처리"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
