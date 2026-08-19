"use client";

import { useState } from "react";
import Link from "next/link";
import { postEnsAction } from "@/lib/client-ens";

export function AdminHubCards() {
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  async function handleReset() {
    if (
      !confirm(
        "런타임 데이터를 백업 시드로 되돌릴까요? 로컬에서 수정한 내용이 사라집니다.",
      )
    ) {
      return;
    }
    setIsBusy(true);
    setError("");
    setInfo("");
    try {
      await postEnsAction("resetFromSeed");
      setInfo("시드 데이터로 초기화되었습니다.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "초기화 실패");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleBackup() {
    setIsBusy(true);
    setError("");
    setInfo("");
    try {
      const res = await fetch("/api/ens?section=backup");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "백업 실패");
      const blob = new Blob([JSON.stringify(json, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ens_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setInfo("백업 파일을 다운로드했습니다.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "백업 실패");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleRestore(file: File | null) {
    if (!file) return;
    if (!confirm("선택한 백업으로 현재 데이터를 덮어쓸까요?")) return;
    setIsBusy(true);
    setError("");
    setInfo("");
    try {
      const text = await file.text();
      const backup = JSON.parse(text) as unknown;
      await postEnsAction("restoreBackup", { backup });
      setInfo("백업 복원이 완료되었습니다.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "복원 실패");
    } finally {
      setIsBusy(false);
    }
  }

  async function handlePortable() {
    const note =
      window.prompt(
        "이번 버전의 변경사항을 입력해 주세요.\n예: 김철수 자격 추가 / 새울사업소 배치 수정",
        "",
      ) ?? null;
    if (note === null) return;
    setIsBusy(true);
    setError("");
    setInfo("");
    try {
      const res = await postEnsAction<{
        html: string;
        backup: unknown;
        htmlName: string;
        backupName: string;
        meta: { version: string };
      }>("exportPortable", { note });
      const htmlBlob = new Blob([res.html], {
        type: "text/html;charset=utf-8",
      });
      const htmlUrl = URL.createObjectURL(htmlBlob);
      const a1 = document.createElement("a");
      a1.href = htmlUrl;
      a1.download = res.htmlName;
      a1.click();
      URL.revokeObjectURL(htmlUrl);

      await new Promise((r) => setTimeout(r, 250));

      const jsonBlob = new Blob([JSON.stringify(res.backup, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const jsonUrl = URL.createObjectURL(jsonBlob);
      const a2 = document.createElement("a");
      a2.href = jsonUrl;
      a2.download = res.backupName;
      a2.click();
      URL.revokeObjectURL(jsonUrl);

      setInfo(
        `포터블 내보내기 완료 (${res.meta.version})\n${res.htmlName}\n${res.backupName}`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "포터블 내보내기 실패");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="space-y-4">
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/dashboard/admin/users"
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-[#009ada]/40 hover:shadow-md"
        >
          <h2 className="font-semibold text-[#004b87]">사용자 관리</h2>
          <p className="mt-2 text-sm text-slate-500">
            로그인 계정·역할·사업소 권한을 등록하고 수정합니다.
          </p>
        </Link>
        <button
          type="button"
          onClick={() => void handleBackup()}
          disabled={isBusy}
          className="rounded-xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-[#009ada]/40 hover:shadow-md disabled:opacity-60"
        >
          <h2 className="font-semibold text-[#004b87]">데이터 백업</h2>
          <p className="mt-2 text-sm text-slate-500">
            현재 런타임 데이터를 JSON으로 다운로드합니다.
          </p>
        </button>
        <label className="cursor-pointer rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-[#009ada]/40 hover:shadow-md">
          <h2 className="font-semibold text-[#004b87]">데이터 복원</h2>
          <p className="mt-2 text-sm text-slate-500">
            백업 JSON을 업로드하여 데이터를 복원합니다.
          </p>
          <input
            type="file"
            accept=".json,application/json"
            className="hidden"
            disabled={isBusy}
            onChange={(e) => void handleRestore(e.target.files?.[0] || null)}
          />
        </label>
        <button
          type="button"
          onClick={() => void handlePortable()}
          disabled={isBusy}
          className="rounded-xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-[#009ada]/40 hover:shadow-md disabled:opacity-60"
        >
          <h2 className="font-semibold text-[#004b87]">포터블 HTML/JSON</h2>
          <p className="mt-2 text-sm text-slate-500">
            버전 메모와 함께 오프라인 HTML·백업 JSON을 동시에 내보냅니다.
          </p>
        </button>
        <button
          type="button"
          onClick={() => void handleReset()}
          disabled={isBusy}
          className="rounded-xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-[#009ada]/40 hover:shadow-md disabled:opacity-60"
        >
          <h2 className="font-semibold text-[#004b87]">시드 데이터 복원</h2>
          <p className="mt-2 text-sm text-slate-500">
            {isBusy
              ? "처리 중..."
              : "원본 백업에서 추출한 초기 시드로 되돌립니다."}
          </p>
        </button>
      </div>
    </div>
  );
}
