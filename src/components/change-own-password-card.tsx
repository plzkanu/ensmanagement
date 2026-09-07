"use client";

import { FormEvent, useMemo, useState } from "react";
import { PASSWORD_POLICY_HINT } from "@/lib/password-policy";

export function ChangeOwnPasswordCard() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const mismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;
  const canSubmit = useMemo(() => {
    return (
      currentPassword.length > 0 &&
      newPassword.length > 0 &&
      confirmPassword.length > 0 &&
      newPassword === confirmPassword &&
      !isSaving
    );
  }, [confirmPassword, currentPassword, isSaving, newPassword]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setInfo("");

    if (newPassword !== confirmPassword) {
      setError("새 비밀번호와 확인 비밀번호가 일치하지 않습니다.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "변경 실패");
      setInfo("비밀번호가 변경되었습니다.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "변경 실패");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-slate-800">내 비밀번호 변경</h2>
      <p className="mt-1 text-xs text-slate-500">{PASSWORD_POLICY_HINT}</p>
      <p className="mt-1 text-xs text-slate-500">
        새 비밀번호와 확인 비밀번호가 일치해야 변경됩니다.
      </p>

      <form onSubmit={handleSubmit} className="mt-4 grid max-w-xl gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            현재 비밀번호
          </label>
          <input
            required
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            새 비밀번호
          </label>
          <input
            required
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            새 비밀번호 확인
          </label>
          <input
            required
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 ${
              mismatch
                ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                : "border-slate-300 focus:border-[#009ada] focus:ring-[#009ada]/20"
            }`}
          />
          {mismatch ? (
            <p className="mt-1 text-xs text-red-600">
              새 비밀번호와 일치하지 않습니다.
            </p>
          ) : null}
        </div>
        <div>
          {error ? (
            <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
              {error}
            </p>
          ) : null}
          {info ? (
            <p className="mb-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {info}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={!canSubmit}
            className="rounded-lg bg-[#004b87] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#003a6b] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving ? "변경 중..." : "비밀번호 변경"}
          </button>
        </div>
      </form>
    </div>
  );
}
