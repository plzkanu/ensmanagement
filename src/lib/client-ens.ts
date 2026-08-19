import type { SessionUser } from "@/lib/types";

export async function postEnsAction<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const response = await fetch("/api/ens", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...payload }),
  });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || "요청 처리에 실패했습니다.");
  }
  return data;
}

export function canEditAs(
  me: SessionUser | null | undefined,
  office: string,
): boolean {
  if (!me) return false;
  if (me.role === "admin") return true;
  return Boolean(me.office) && me.office === office;
}
