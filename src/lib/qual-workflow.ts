/** 자격 종목·레벨 코드 (원본 QITEMS) */
export const QITEMS: Record<string, { f: string; lv: number }> = {
  L1G: { f: "계측일반", lv: 1 },
  L2P: { f: "공정제어정비", lv: 2 },
  L3P: { f: "공정제어정비", lv: 3 },
  L2R: { f: "방사선감시설비", lv: 2 },
  L3R: { f: "방사선감시설비", lv: 3 },
};

export const QITEM_FIELDS = [
  "계측일반",
  "공정제어정비",
  "방사선감시설비",
] as const;

export const QUAL_REQUEST_TYPES = [
  "최초자격",
  "등급갱신",
  "사업소이전",
] as const;

export function qItCode(item: string, lv: number): string | null {
  for (const [code, meta] of Object.entries(QITEMS)) {
    if (meta.f === item && meta.lv === Number(lv)) return code;
  }
  return null;
}

export function qLabel(code: string): string {
  const x = QITEMS[code];
  if (!x) return code || "-";
  const roman = ["", "I", "II", "III"][x.lv] || String(x.lv);
  return `${x.f} LEVEL ${roman}`;
}

export function qRequestCategory(
  item: string,
  type: string,
  existingCategory?: string,
): "integrated" | "internal" {
  if (item !== "공정제어정비") return "internal";
  if (type === "등급갱신") return "internal";
  if (type === "사업소이전" && existingCategory) {
    return existingCategory === "integrated" ? "integrated" : "internal";
  }
  return "integrated";
}

export function qIssuerName(category: "integrated" | "internal") {
  return category === "integrated" ? "원전현장인력양성원" : "수산이앤에스";
}

export function todayYmd() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function add3YearsMinus1(d: string) {
  const x = new Date(`${d}T00:00:00`);
  x.setFullYear(x.getFullYear() + 3);
  x.setDate(x.getDate() - 1);
  return x.toISOString().slice(0, 10);
}

export function qDday(end: string, today = todayYmd()) {
  return Math.round(
    (new Date(end).getTime() - new Date(today).getTime()) / 86400000,
  );
}
