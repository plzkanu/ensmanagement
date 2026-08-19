/** 부서/조직명에서 사업소 추정 (원본 rosterOffice 규칙) */
export function rosterOffice(text: string): string {
  const compact = (text || "")
    .replace(/\\/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s()\-_/]/g, "");

  const rules: Array<[string, RegExp]> = [
    ["정비기술센터", /정비기술센터/],
    ["새울1RMS", /새울.*RMS|RMS.*새울/i],
    ["월성3RMS", /월성.*RMS|RMS.*월성/i],
    ["고리3RMS", /(?:신고리|고리).*RMS|RMS.*(?:신고리|고리)/i],
    ["한울RMS", /한울.*RMS|RMS.*한울/i],
    ["환경공단계측", /환경공단.*계측|계측.*환경공단/],
    ["환경공단ERMS", /환경공단.*ERMS|ERMS.*환경공단/i],
    ["신한울1발MMIS", /신한울.*MMIS|MMIS.*신한울/i],
    ["새울1MMIS", /새울.*MMIS|MMIS.*새울/i],
    ["신한울1", /신한울1/],
    ["월성1", /월성1/],
    ["월성3", /월성3/],
    ["고리3", /고리3/],
    ["고리1", /고리1/],
    ["한빛1", /한빛1/],
    ["한울1", /한울1/],
    ["당진", /당진/],
    ["고성", /고성/],
    ["하동", /하동/],
    ["삼천포", /삼천포/],
    ["여수", /여수/],
  ];

  for (const [office, re] of rules) {
    if (re.test(compact)) return office;
  }
  return "";
}

export const NUCLEAR_ASSIGNMENT_GRADES = [
  "특급",
  "고급",
  "중급",
  "초급",
  "기사",
  "기능사",
  "전원공급기",
  "계측제어",
  "방사선",
  "공정제어",
] as const;
