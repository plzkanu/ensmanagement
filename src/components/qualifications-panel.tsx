"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { CertificatePrintModal } from "@/components/certificate-print-modal";
import { canEditAs, postEnsAction } from "@/lib/client-ens";
import { downloadTextFile, toCsv } from "@/lib/schedule-ui";
import type { Qualification, SessionUser } from "@/lib/types";
import { OFFICE_GROUPS } from "@/lib/types";

interface QualResponse {
  qualifications: Qualification[];
  total: number;
  offices: string[];
  types: string[];
  historyStatuses?: string[];
  me?: SessionUser;
  error?: string;
}

const ALL_OFFICES = Object.values(OFFICE_GROUPS).flat();
const DEFAULT_TYPES = ["L2P", "L1G", "L3P", "L3R", "L2R"];

function daysUntil(dateStr?: string) {
  if (!dateStr) return null;
  const end = new Date(dateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((end.getTime() - today.getTime()) / 86400000);
}

function expiryBadge(dateStr?: string) {
  const d = daysUntil(dateStr);
  if (d == null) return <span className="text-slate-400">-</span>;
  if (d < 0) {
    return (
      <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-600">
        만료 {Math.abs(d)}일
      </span>
    );
  }
  if (d <= 90) {
    return (
      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
        D-{d}
      </span>
    );
  }
  return (
    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
      D-{d}
    </span>
  );
}

const emptyForm = (): Qualification => ({
  n: "",
  sn: "",
  o: "",
  it: "L2P",
  acq: "",
  e: "",
  cno: "",
  issuer: "원전현장인력양성원",
  issueCategory: "integrated",
  historyStatus: "현재유효",
});

export function QualificationsPanel() {
  const [data, setData] = useState<QualResponse | null>(null);
  const [q, setQ] = useState("");
  const [office, setOffice] = useState("");
  const [historyStatus, setHistoryStatus] = useState("");
  const [expiry, setExpiry] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<Qualification | null>(null);
  const [historyEmp, setHistoryEmp] = useState<{
    name: string;
    empNo: string;
    rows: Qualification[];
  } | null>(null);
  const [certQual, setCertQual] = useState<Qualification | null>(null);
  const pageSize = 40;

  async function load() {
    setIsLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ section: "qualifications" });
      if (q.trim()) params.set("q", q.trim());
      if (office) params.set("office", office);
      if (historyStatus) params.set("historyStatus", historyStatus);
      if (expiry) params.set("expiry", expiry);
      const res = await fetch(`/api/ens?${params}`);
      const json = (await res.json()) as QualResponse;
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
  }, [q, office, historyStatus, expiry]);

  async function openHistory(row: Qualification) {
    if (!row.sn) {
      setError("사번이 없어 이력을 조회할 수 없습니다.");
      return;
    }
    try {
      const params = new URLSearchParams({
        section: "qualifications",
        empNo: String(row.sn),
      });
      const res = await fetch(`/api/ens?${params}`);
      const json = (await res.json()) as QualResponse;
      if (!res.ok) throw new Error(json.error || "이력 조회 실패");
      setHistoryEmp({
        name: row.n,
        empNo: String(row.sn),
        rows: json.qualifications || [],
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "이력 조회 실패");
    }
  }

  const pageRows = useMemo(() => {
    const rows = data?.qualifications ?? [];
    const start = (page - 1) * pageSize;
    return rows.slice(start, start + pageSize);
  }, [data, page]);

  const totalPages = Math.max(
    1,
    Math.ceil((data?.qualifications.length ?? 0) / pageSize),
  );

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setIsSaving(true);
    setError("");
    setInfo("");
    try {
      await postEnsAction("upsertQualification", {
        qualification: form,
        recordId: form._recordId,
      });
      setInfo(form._recordId ? "자격이 수정되었습니다." : "자격이 등록되었습니다.");
      setForm(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장 실패");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(row: Qualification) {
    if (!row._recordId) return;
    if (!confirm(`${row.n} · ${row.it} 자격을 삭제할까요?`)) return;
    setError("");
    try {
      await postEnsAction("deleteQualification", { recordId: row._recordId });
      setInfo("삭제되었습니다.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제 실패");
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">자격 현황</h2>
          <p className="mt-1 text-xs text-slate-500">
            {data
              ? `${data.total.toLocaleString("ko-KR")}건`
              : "불러오는 중..."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="성명·자격·사업소 검색"
            className="w-44 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
          />
          <select
            value={office}
            onChange={(e) => setOffice(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
          >
            <option value="">전체 사업소</option>
            {(data?.offices ?? []).map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
          <select
            value={historyStatus}
            onChange={(e) => setHistoryStatus(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
          >
            <option value="">전체 이력상태</option>
            {(data?.historyStatuses?.length
              ? data.historyStatuses
              : ["현재유효", "승급대체", "갱신대체", "만료"]
            ).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={expiry}
            onChange={(e) => setExpiry(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
          >
            <option value="">만료 전체</option>
            <option value="valid">유효</option>
            <option value="soon">90일 이내</option>
            <option value="expired">만료</option>
          </select>
          <button
            type="button"
            onClick={() =>
              setForm({
                ...emptyForm(),
                o: data?.me?.office || ALL_OFFICES[0],
              })
            }
            className="rounded-lg bg-[#004b87] px-4 py-2 text-sm font-medium text-white hover:bg-[#003a6b]"
          >
            자격 등록
          </button>
          <button
            type="button"
            onClick={() => {
              const rows = (data?.qualifications ?? []).map((q) => ({
                n: q.n,
                sn: q.sn || "",
                o: q.o,
                it: q.it,
                historyStatus: q.historyStatus || "",
                acq: q.acq || "",
                e: q.e || "",
                cno: q.cno || "",
                issuer: q.issuer || "",
              }));
              const csv = toCsv(rows, [
                "n",
                "sn",
                "o",
                "it",
                "historyStatus",
                "acq",
                "e",
                "cno",
                "issuer",
              ]);
              downloadTextFile(
                `자격현황_${new Date().toISOString().slice(0, 10)}.csv`,
                `\uFEFF${csv}`,
                "text/csv;charset=utf-8",
              );
            }}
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

      {isLoading ? (
        <p className="px-5 py-8 text-sm text-slate-500">불러오는 중...</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3 font-medium">성명</th>
                  <th className="px-5 py-3 font-medium">사번</th>
                  <th className="px-5 py-3 font-medium">사업소</th>
                  <th className="px-5 py-3 font-medium">자격</th>
                  <th className="px-5 py-3 font-medium">이력</th>
                  <th className="px-5 py-3 font-medium">만료</th>
                  <th className="px-5 py-3 font-medium">증서번호</th>
                  <th className="px-5 py-3 font-medium">작업</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageRows.map((row, idx) => {
                  const editable = canEditAs(data?.me, row.o);
                  return (
                    <tr
                      key={`${row._recordId || row.sn}-${row.it}-${idx}`}
                      className="hover:bg-slate-50/80"
                    >
                      <td className="px-5 py-3 font-medium text-slate-800">
                        {row.n}
                      </td>
                      <td className="px-5 py-3">{row.sn || "-"}</td>
                      <td className="px-5 py-3">{row.o}</td>
                      <td className="px-5 py-3">{row.it}</td>
                      <td className="px-5 py-3">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                          {row.historyStatus || "-"}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex flex-col gap-1">
                          <span>{row.e || "-"}</span>
                          {expiryBadge(row.e)}
                        </div>
                      </td>
                      <td className="px-5 py-3">{row.cno || "-"}</td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => setCertQual(row)}
                            className="rounded-md border border-[#004b87]/30 px-2.5 py-1 text-xs text-[#004b87] hover:bg-sky-50"
                          >
                            인증서
                          </button>
                          <button
                            type="button"
                            onClick={() => void openHistory(row)}
                            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100"
                          >
                            이력
                          </button>
                          <button
                            type="button"
                            disabled={!editable}
                            onClick={() => setForm({ ...row })}
                            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                          >
                            수정
                          </button>
                          <button
                            type="button"
                            disabled={!editable || !row._recordId}
                            onClick={() => void handleDelete(row)}
                            className="rounded-md border border-red-200 px-2.5 py-1 text-xs text-red-600 hover:bg-red-50 disabled:opacity-40"
                          >
                            삭제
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

      {form ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#004b87]">
              {form._recordId ? "자격 수정" : "자격 등록"}
            </h2>
            <form onSubmit={handleSave} className="mt-5 space-y-4">
              {(
                [
                  ["n", "성명", "text"],
                  ["sn", "사번", "text"],
                  ["cno", "증서번호", "text"],
                  ["acq", "취득일", "date"],
                  ["e", "만료일", "date"],
                  ["issuer", "발급기관", "text"],
                ] as const
              ).map(([key, label, type]) => (
                <div key={key}>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {label}
                  </label>
                  <input
                    required={key === "n"}
                    type={type}
                    value={String(form[key] ?? "")}
                    onChange={(e) =>
                      setForm({ ...form, [key]: e.target.value })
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
                  required
                  value={form.o}
                  onChange={(e) => setForm({ ...form, o: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                >
                  <option value="">선택</option>
                  {ALL_OFFICES.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  자격종류
                </label>
                <select
                  value={form.it}
                  onChange={(e) => setForm({ ...form, it: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                >
                  {[...(data?.types?.length ? data.types : DEFAULT_TYPES)].map(
                    (t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  이력상태
                </label>
                <select
                  value={form.historyStatus || "현재유효"}
                  onChange={(e) =>
                    setForm({ ...form, historyStatus: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                >
                  {["현재유효", "승급대체", "갱신대체", "만료"].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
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
                  {isSaving ? "저장 중..." : "저장"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {historyEmp ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-[#004b87]">자격 이력</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {historyEmp.name} ({historyEmp.empNo}) ·{" "}
                  {historyEmp.rows.length.toLocaleString("ko-KR")}건
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryEmp(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
              >
                닫기
              </button>
            </div>
            <div className="max-h-[70vh] overflow-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-5 py-3 font-medium">자격</th>
                    <th className="px-5 py-3 font-medium">이력</th>
                    <th className="px-5 py-3 font-medium">취득</th>
                    <th className="px-5 py-3 font-medium">만료</th>
                    <th className="px-5 py-3 font-medium">증서</th>
                    <th className="px-5 py-3 font-medium">사업소</th>
                    <th className="px-5 py-3 font-medium">출력</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historyEmp.rows.map((row, idx) => (
                    <tr key={`${row._recordId}-${idx}`}>
                      <td className="px-5 py-3 font-medium text-slate-800">
                        {row.it}
                      </td>
                      <td className="px-5 py-3">{row.historyStatus || "-"}</td>
                      <td className="px-5 py-3">{row.acq || "-"}</td>
                      <td className="px-5 py-3">
                        <div className="flex flex-col gap-1">
                          <span>{row.e || "-"}</span>
                          {expiryBadge(row.e)}
                        </div>
                      </td>
                      <td className="px-5 py-3">{row.cno || "-"}</td>
                      <td className="px-5 py-3">{row.o}</td>
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          onClick={() => setCertQual(row)}
                          className="rounded-md border border-[#004b87]/30 px-2.5 py-1 text-xs text-[#004b87] hover:bg-sky-50"
                        >
                          인증서
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {certQual ? (
        <CertificatePrintModal
          qualification={certQual}
          onClose={() => setCertQual(null)}
        />
      ) : null}
    </div>
  );
}
