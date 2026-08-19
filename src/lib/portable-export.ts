import { asMatrixCell, gradesForGroup, officesForGroup } from "./matrix";
import type { AppData } from "./types";
import { OFFICE_GROUPS } from "./types";

function esc(s: unknown) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function matrixTableHtml(data: AppData, group: string) {
  const offices = officesForGroup(group).filter((o) => data.dashboardData[o]);
  const grades = gradesForGroup(group);
  const head = [
    "<th>투입등급</th>",
    ...offices.map((o) => `<th>${esc(o)}</th>`),
  ].join("");
  const rows = grades
    .map((grade) => {
      const cells = offices
        .map((office) => {
          const cell = asMatrixCell(data.dashboardData[office]?.[grade]);
          const names = cell.names
            .map(
              (p) =>
                `<span class="chip${p.pq ? " pq" : ""}">${esc(p.n)}${p.pq ? " PQ" : ""}</span>`,
            )
            .join(" ");
          return `<td><div class="names">${names || "-"}</div><div class="meta">설계 ${cell.d ?? "-"} · 투입 ${cell.names.length}</div></td>`;
        })
        .join("");
      return `<tr><th>${esc(grade)}</th>${cells}</tr>`;
    })
    .join("");
  return `<table class="mx"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

/** 오프라인 열람용 포터블 HTML (스냅샷 임베드) */
export function buildPortableHtml(
  data: AppData,
  meta: {
    version: string;
    versionNumber: number;
    dateCode: string;
    note: string;
    author: string;
    savedAt: string;
  },
) {
  const groups = Object.keys(OFFICE_GROUPS).filter((g) => g !== "본사");
  const sheets = groups
    .map(
      (g) =>
        `<section class="sheet"><h2>${esc(g)}부문 기술원 투입 현황</h2>${matrixTableHtml(data, g)}</section>`,
    )
    .join("\n");

  const rosterPreview = (data.roster || [])
    .slice(0, 200)
    .map(
      (w) =>
        `<tr><td>${esc(w.name)}</td><td>${esc(w.empNo)}</td><td>${esc(w.office)}</td><td>${esc(w.position)}</td><td>${esc(w.assignmentGrade || "")}</td></tr>`,
    )
    .join("");

  const snap = JSON.stringify({
    format: "ens-management-portable-v1",
    meta,
    data,
  });

  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8"/>
<title>정비이력관리 포터블 ${esc(meta.version)} · ${esc(meta.dateCode)}</title>
<style>
body{font-family:"Noto Sans KR","Malgun Gothic",sans-serif;margin:24px;color:#0f172a;background:#f8fafc}
h1{color:#004b87;margin:0 0 8px}
.meta{color:#64748b;font-size:13px;margin-bottom:24px}
.sheet{page-break-after:always;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:20px}
.sheet h2{font-size:18px;color:#004b87;margin:0 0 12px}
.mx{border-collapse:collapse;width:100%;font-size:11px}
.mx th,.mx td{border:1px solid #cbd5e1;padding:6px;vertical-align:top}
.mx thead th{background:#f1f5f9}
.chip{display:inline-block;margin:2px;padding:2px 6px;border-radius:4px;background:#e0f2fe;border:1px solid #bae6fd}
.chip.pq{background:#fffbeb;border-color:#fcd34d}
.names{min-height:28px}
.meta{font-size:10px;color:#64748b;margin-top:4px}
table.roster{border-collapse:collapse;width:100%;font-size:12px}
table.roster th,table.roster td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left}
table.roster th{background:#f8fafc}
@media print{body{margin:8mm;background:#fff}.sheet{border:none;border-radius:0;padding:0}}
</style>
</head>
<body>
<h1>수산이앤에스 정비이력관리 · 포터블</h1>
<div class="meta">버전 ${esc(meta.version)} (${esc(meta.dateCode)}) · ${esc(meta.savedAt)} · ${esc(meta.author)} · ${esc(meta.note || "변경사항 미입력")}<br/>
명부 ${data.roster.length}명 · 자격 ${data.qualifications.length}건 · 신청 ${data.qualRequests.length}건 · 이 파일은 열람·인쇄용입니다. 복원은 관리자 JSON 백업을 사용하세요.</div>
${sheets}
<section class="sheet">
<h2>정비원 명부 (상위 200명)</h2>
<table class="roster"><thead><tr><th>이름</th><th>사번</th><th>사업소</th><th>직위</th><th>투입등급</th></tr></thead><tbody>${rosterPreview}</tbody></table>
</section>
<script type="application/json" id="ens-portable-snapshot">${snap.replace(/</g, "\\u003c")}</script>
</body>
</html>`;
}

export function nextPortableVersion(data: AppData) {
  const meta = (data.meta || {}) as Record<string, unknown>;
  const nested = (meta.metadata || {}) as Record<string, unknown>;
  const prev =
    Number(nested.versionNumber || meta.versionNumber || 10) || 10;
  const versionNumber = prev + 1;
  const now = new Date();
  const dateCode = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const version = `VER${versionNumber}`;
  return { version, versionNumber, dateCode };
}
