"use client";

import { FormEvent, useEffect, useState } from "react";
import type { UserPublic, UserRole } from "@/lib/types";
import { OFFICE_GROUPS } from "@/lib/types";

const ALL_OFFICES = Object.values(OFFICE_GROUPS).flat();

export function AccountManagement() {
  const [users, setUsers] = useState<UserPublic[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [tempPasswordNotice, setTempPasswordNotice] = useState<{
    userId: string;
    password: string;
    kind: "create" | "reset";
  } | null>(null);
  const [form, setForm] = useState({
    id: "",
    name: "",
    department: "",
    office: "",
    role: "manager" as UserRole,
  });

  async function load() {
    setIsLoading(true);
    setError("");
    try {
      const res = await fetch("/api/users");
      const data = (await res.json()) as { users?: UserPublic[]; error?: string };
      if (!res.ok) throw new Error(data.error || "조회 실패");
      setUsers(data.users ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError("");
    setInfo("");
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await res.json()) as {
        error?: string;
        temporaryPassword?: string;
        user?: UserPublic;
      };
      if (!res.ok) throw new Error(data.error || "생성 실패");
      setShowModal(false);
      setForm({
        id: "",
        name: "",
        department: "",
        office: "",
        role: "manager",
      });
      if (data.temporaryPassword && data.user) {
        setTempPasswordNotice({
          userId: data.user.id,
          password: data.temporaryPassword,
          kind: "create",
        });
      } else {
        setInfo("사용자가 추가되었습니다.");
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "생성 실패");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleReset(id: string) {
    if (
      !confirm(
        `${id} 계정의 비밀번호를 초기화할까요?\n임시 비밀번호가 발급되며, 해당 사용자는 로그인 시 새 비밀번호로 변경해야 합니다.`,
      )
    ) {
      return;
    }
    setError("");
    setInfo("");
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(id)}/reset-password`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        error?: string;
        temporaryPassword?: string;
      };
      if (!res.ok) throw new Error(data.error || "초기화 실패");
      if (data.temporaryPassword) {
        setTempPasswordNotice({
          userId: id,
          password: data.temporaryPassword,
          kind: "reset",
        });
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "초기화 실패");
    }
  }

  async function handleDelete(id: string) {
    if (!confirm(`사용자 ${id}를 삭제할까요?`)) return;
    setError("");
    try {
      const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "삭제 실패");
      setInfo("삭제되었습니다.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제 실패");
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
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

      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">사용자 목록</h2>
          <p className="mt-1 text-xs text-slate-500">
            {users.length.toLocaleString("ko-KR")}명 · 타인 계정은 비밀번호
            초기화만 가능합니다
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="rounded-lg bg-[#004b87] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#003a6b]"
        >
          사용자 추가
        </button>
      </div>

      {isLoading ? (
        <p className="px-5 py-8 text-sm text-slate-500">불러오는 중...</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">아이디</th>
                <th className="px-5 py-3 font-medium">이름</th>
                <th className="px-5 py-3 font-medium">부서</th>
                <th className="px-5 py-3 font-medium">역할</th>
                <th className="px-5 py-3 font-medium">사업소</th>
                <th className="px-5 py-3 font-medium">상태</th>
                <th className="px-5 py-3 font-medium">작업</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/80">
                  <td className="px-5 py-3 font-medium text-slate-800">{u.id}</td>
                  <td className="px-5 py-3">{u.name}</td>
                  <td className="px-5 py-3">{u.department || "-"}</td>
                  <td className="px-5 py-3">
                    {u.role === "admin" ? (
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs text-[#004b87]">
                        관리자
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                        공무팀장
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3">{u.office || "-"}</td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap gap-1">
                      {u.active ? (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                          활성
                        </span>
                      ) : (
                        <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-600">
                          비활성
                        </span>
                      )}
                      {u.passwordMustChange ? (
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                          비밀번호 변경 필요
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleReset(u.id)}
                        className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                      >
                        비밀번호 초기화
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(u.id)}
                        className="rounded-md border border-red-200 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50"
                      >
                        삭제
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#004b87]">사용자 추가</h2>
            <p className="mt-2 text-xs text-slate-500">
              임시 비밀번호가 자동 발급되며, 첫 로그인 시 비밀번호 변경이
              필요합니다.
            </p>
            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  아이디
                </label>
                <input
                  required
                  value={form.id}
                  onChange={(e) => setForm({ ...form, id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  이름
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  부서
                </label>
                <input
                  value={form.department}
                  onChange={(e) =>
                    setForm({ ...form, department: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  역할
                </label>
                <select
                  value={form.role}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      role: e.target.value as UserRole,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20"
                >
                  <option value="admin">관리자</option>
                  <option value="manager">공무팀장</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  담당 사업소
                </label>
                <select
                  value={form.office}
                  onChange={(e) => setForm({ ...form, office: e.target.value })}
                  disabled={form.role === "admin"}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#009ada] focus:ring-2 focus:ring-[#009ada]/20 disabled:bg-slate-50"
                >
                  <option value="">없음</option>
                  {ALL_OFFICES.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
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

      {tempPasswordNotice ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#004b87]">
              {tempPasswordNotice.kind === "create"
                ? "사용자 추가 완료"
                : "비밀번호 초기화 완료"}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              아래 임시 비밀번호를 해당 사용자에게 전달하세요. 이 화면을 닫으면
              다시 볼 수 없습니다.
            </p>
            <div className="mt-4 rounded-lg bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">계정</p>
              <p className="font-medium text-slate-800">
                {tempPasswordNotice.userId}
              </p>
              <p className="mt-3 text-xs text-slate-500">임시 비밀번호</p>
              <p className="font-mono text-base font-semibold tracking-wide text-[#004b87]">
                {tempPasswordNotice.password}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(tempPasswordNotice.password);
                setTempPasswordNotice(null);
                setInfo(
                  `임시 비밀번호가 발급되었습니다. (${tempPasswordNotice.userId})`,
                );
              }}
              className="mt-5 w-full rounded-lg bg-[#004b87] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#003a6b]"
            >
              복사 후 닫기
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
