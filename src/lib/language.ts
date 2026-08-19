/** 어학 성적 · TOEIC 환산 기준 (원본 LANGUAGE_EQUIV) */

export type LangType =
  | "TOEIC"
  | "IELTS"
  | "TOEIC Speaking"
  | "OPIc"
  | "TEPS"
  | "TEPS-S"
  | "TOEFL(iBT)";

export interface LanguageRecord {
  type?: string;
  value?: string;
}

export const TOEIC_SCORES = [
  990, 950, 900, 850, 800, 750, 700, 650, 600, 550, 500, 450, 400,
];

export const LANG_SCORE_OPTIONS: Record<string, string[]> = {
  TOEIC: TOEIC_SCORES.map(String),
  IELTS: ["9.0", "8.5", "8.0", "7.5", "7.0", "6.5", "6.0", "5.5", "5.0"],
  "TOEIC Speaking": ["AL", "IH", "IM3", "IM2", "IM1", "IL", "NH", "NM", "NL"],
  OPIc: ["AL", "IH", "IM3", "IM2", "IM1", "IL", "NH", "NM", "NL"],
  TEPS: ["400", "350", "336", "300", "264"],
  "TEPS-S": ["70", "62", "55", "50"],
  "TOEFL(iBT)": ["120", "100", "99", "90", "79", "70"],
};

export const LANGUAGE_EQUIV: Record<string, Array<[string, number]>> = {
  OPIc: [
    ["IM3 이상", 850],
    ["IM2 이상", 767.5],
    ["IM1 이상", 700],
  ],
  "TOEIC Speaking": [
    ["IH 이상", 850],
    ["IM3 이상", 767.5],
    ["IM2 이상", 700],
  ],
  "TEPS-S": [
    ["62 이상", 850],
    ["55", 772.5],
    ["50", 702.5],
  ],
  TEPS: [
    ["336 이상", 850],
    ["300", 785],
    ["264~265", 700],
  ],
  "TOEFL(iBT)": [
    ["99 이상", 850],
    ["90", 790],
    ["79", 700],
  ],
};

export function languageLabel(rec?: LanguageRecord | null) {
  if (!rec?.type) return "미등록";
  const t = rec.type === "TOEIC Speaking" ? "TOEIC-S" : rec.type;
  return `${t} ${rec.value || ""}`.trim();
}

export function languageToToeic(type: string, value: string): number | null {
  if (!type || !value) return null;
  if (type === "TOEIC") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  const rows = LANGUAGE_EQUIV[type];
  if (!rows) return null;
  const hit = rows.find(([label]) => label.includes(value) || value.includes(label.replace(/ 이상/, "")));
  if (hit) return hit[1];
  // fallback: first row whose label contains value token
  for (const [label, score] of rows) {
    if (label.startsWith(value) || value.startsWith(label.split(" ")[0])) {
      return score;
    }
  }
  return null;
}

export function yearsBetween(start?: string | null, end?: string | null) {
  if (!start) return 0;
  const s = new Date(start);
  const e = end ? new Date(end) : new Date();
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 0;
  const days = Math.max(0, (e.getTime() - s.getTime()) / 86400000);
  return Math.round((days / 365.25) * 10) / 10;
}
