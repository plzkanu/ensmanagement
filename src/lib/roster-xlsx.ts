import * as XLSX from "xlsx";
import type { Worker } from "./types";
import { rosterOffice } from "./roster-office";

function excelDateToIso(value: unknown): string {
  if (value == null || value === "") return "";
  if (typeof value === "number") {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const s = String(value).trim();
  if (/^\d{5}(?:\.\d+)?$/.test(s)) {
    const d = new Date(
      Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86400000,
    );
    return d.toISOString().slice(0, 10);
  }
  return s;
}

function normalizeHeader(value: unknown) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, "");
}

function pick(
  row: Record<string, unknown>,
  index: Record<string, string>,
  names: string[],
) {
  for (const name of names) {
    const key = index[name] || index[normalizeHeader(name)];
    if (key && row[key] != null && String(row[key]).trim() !== "") {
      return String(row[key]).trim();
    }
  }
  return "";
}

/** 사원명부 xlsx/xls → Worker[] */
export function parseRosterWorkbook(buffer: ArrayBuffer | Buffer): Worker[] {
  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("시트를 찾을 수 없습니다.");
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<(string | number | null)[]>(sheet, {
    header: 1,
    defval: "",
    raw: true,
  });

  let headerIndex = -1;
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const probe = (rows[i] || []).map((x) => normalizeHeader(x));
    if (
      probe.includes("사원") &&
      probe.includes("사번") &&
      probe.includes("부서")
    ) {
      headerIndex = i;
      break;
    }
  }
  if (headerIndex < 0) {
    throw new Error("사원·사번·부서 열을 찾지 못했습니다.");
  }

  const headerRow = rows[headerIndex] || [];
  const index: Record<string, string> = {};
  headerRow.forEach((cell, j) => {
    const original = String(cell ?? "").trim();
    const normalized = normalizeHeader(cell);
    if (original) index[original] = String(j);
    if (normalized) index[normalized] = String(j);
  });

  const workers: Worker[] = [];
  for (const raw of rows.slice(headerIndex + 1)) {
    const rowObj: Record<string, unknown> = {};
    (raw || []).forEach((v, j) => {
      rowObj[String(j)] = v;
    });

    const name = pick(rowObj, index, ["사원", "성명", "이름"]);
    const empNo = pick(rowObj, index, ["사번"]);
    if (!name || !empNo) continue;

    const dept = pick(rowObj, index, ["부서"]);
    const org = pick(rowObj, index, ["조직명", "조직"]);
    const office =
      rosterOffice(`${dept} ${org}`) ||
      pick(rowObj, index, ["사업소", "근무지"]) ||
      "";

    const degree = pick(rowObj, index, ["대표학력", "최종학력", "학력"]);
    const school = pick(rowObj, index, ["학교명", "학교"]);
    const major = pick(rowObj, index, ["전공명", "전공"]);

    workers.push({
      name,
      empNo,
      dept,
      org,
      position: pick(rowObj, index, ["직급", "직위"]),
      office,
      active: pick(rowObj, index, ["재직/퇴직구분", "재직구분", "상태"]) || "재직자",
      employeeClass:
        pick(rowObj, index, ["사원구분", "직원구분", "고용형태"]) || "정규직",
      birthDate: excelDateToIso(
        pick(rowObj, index, ["생년월일", "생일"]) ||
          rowObj[index["생년월일"] || ""],
      ),
      age: pick(rowObj, index, ["만나이", "만나이", "나이"]),
      hireDate: excelDateToIso(
        pick(rowObj, index, [
          "근속기산일",
          "근속기준일",
          "입사기산일",
          "입사일",
        ]),
      ),
      educations:
        degree || school || major
          ? [
              {
                id: `EDU-XLS-${empNo}`,
                degree,
                school,
                major,
                representative: true,
                source: "사원명부 엑셀",
              },
            ]
          : [],
    });
  }

  if (!workers.length) {
    throw new Error("가져올 유효 행이 없습니다.");
  }
  return workers;
}
