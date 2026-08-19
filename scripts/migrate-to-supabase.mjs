/**
 * 로컬 runtime/seed 데이터를 CSV로 내보내고,
 * Supabase(ensmgmt_*)로 이관합니다.
 *
 * npm run export:csv
 * npm run migrate:supabase
 */
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
import {
  probeDomainTables,
  syncDomainTables,
} from "./lib/domain-sync.mjs";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) throw new Error(".env.local 이 없습니다.");
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

function applyTlsBypass() {
  const v = (process.env.SUPABASE_SSL_VERIFY || "").toLowerCase();
  if (["0", "false", "no", "off"].includes(v)) {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
  }
}

function readJson(file) {
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function csvEscape(value) {
  const s = value == null ? "" : String(value);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function toCsv(rows, columns) {
  const header = columns.map(csvEscape).join(",");
  const body = rows
    .map((row) => columns.map((c) => csvEscape(row[c])).join(","))
    .join("\n");
  return `\uFEFF${header}\n${body}\n`;
}

function writeCsv(dir, name, rows, columns) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, toCsv(rows, columns), "utf8");
  console.log(`CSV: ${name} (${rows.length}행)`);
  return file;
}

async function defaultUsers() {
  const now = new Date().toISOString();
  return [
    {
      id: "hskim",
      name: "시스템 관리자",
      password_hash: await bcrypt.hash("hskim123", 10),
      role: "admin",
      department: "본사 공무팀",
      office: "",
      active: true,
      created_at: now,
      updated_at: now,
    },
    {
      id: "wolsong1",
      name: "월성1 공무팀장",
      password_hash: await bcrypt.hash("manager123", 10),
      role: "manager",
      department: "월성1 공무팀",
      office: "월성1",
      active: true,
      created_at: now,
      updated_at: now,
    },
  ];
}

function exportCsvBundle(appData, users, outDir) {
  fs.mkdirSync(outDir, { recursive: true });

  writeCsv(
    outDir,
    "users.csv",
    users.map((u) => ({
      id: u.id,
      name: u.name,
      role: u.role,
      department: u.department || "",
      office: u.office || "",
      active: u.active !== false ? "Y" : "N",
    })),
    ["id", "name", "role", "department", "office", "active"],
  );

  writeCsv(
    outDir,
    "roster.csv",
    (appData.roster || []).map((w) => ({
      name: w.name,
      empNo: w.empNo,
      office: w.office,
      dept: w.dept,
      position: w.position,
      employeeClass: w.employeeClass,
      active: w.active,
      assignmentGrade: w.assignmentGrade || "",
      pq: w.pq ? "Y" : "N",
      birthDate: w.birthDate || "",
      hireDate: w.hireDate || "",
    })),
    [
      "name",
      "empNo",
      "office",
      "dept",
      "position",
      "employeeClass",
      "active",
      "assignmentGrade",
      "pq",
      "birthDate",
      "hireDate",
    ],
  );

  writeCsv(
    outDir,
    "qualifications.csv",
    (appData.qualifications || []).map((q) => ({
      name: q.n,
      empNo: q.sn,
      office: q.o,
      type: q.it,
      acquired: q.acq || "",
      expiry: q.e || "",
      certNo: q.cno || "",
      issueDate: q.issueDate || "",
      issuer: q.issuer || "",
      historyStatus: q.historyStatus || "",
      requestType: q.requestType || "",
    })),
    [
      "name",
      "empNo",
      "office",
      "type",
      "acquired",
      "expiry",
      "certNo",
      "issueDate",
      "issuer",
      "historyStatus",
      "requestType",
    ],
  );

  writeCsv(
    outDir,
    "projects.csv",
    (appData.projects || []).map((p) => ({
      id: p.id,
      name: p.n,
      office: p.o,
      start: p.s,
      end: p.e,
      region: p.region || "",
      plant: p.plant || "",
      site: p.site || "",
      unit: p.unit || "",
      status: p.st || "",
    })),
    [
      "id",
      "name",
      "office",
      "start",
      "end",
      "region",
      "plant",
      "site",
      "unit",
      "status",
    ],
  );

  writeCsv(
    outDir,
    "works.csv",
    (appData.works || []).map((w) => ({
      id: w.id,
      name: w.n,
      ohId: w.ohId ?? "",
      start: w.s,
      end: w.e,
      need: typeof w.need === "object" ? JSON.stringify(w.need) : w.need ?? "",
      secured:
        typeof w.secured === "object"
          ? JSON.stringify(w.secured)
          : w.secured ?? "",
      status: w.status || "",
      applicant: w.applicant || "",
      assignmentCount: (w.assignments || []).length,
    })),
    [
      "id",
      "name",
      "ohId",
      "start",
      "end",
      "need",
      "secured",
      "status",
      "applicant",
      "assignmentCount",
    ],
  );

  writeCsv(
    outDir,
    "approvals.csv",
    (appData.requests || []).map((r) => ({
      id: r.id,
      from: r.from,
      to: r.to,
      project: r.proj,
      period: r.period || "",
      cond: r.cond || "",
      status: r.status || "",
    })),
    ["id", "from", "to", "project", "period", "cond", "status"],
  );

  const matrixRows = [];
  for (const [office, grades] of Object.entries(appData.dashboardData || {})) {
    for (const [grade, raw] of Object.entries(grades || {})) {
      const cell = raw && typeof raw === "object" ? raw : {};
      const names = Array.isArray(cell.names) ? cell.names : [];
      if (!names.length) {
        matrixRows.push({
          office,
          grade,
          design: cell.d ?? "",
          empNo: "",
          name: "",
          pq: "",
        });
        continue;
      }
      for (const p of names) {
        matrixRows.push({
          office,
          grade,
          design: cell.d ?? "",
          empNo: p.empNo || "",
          name: p.n || "",
          pq: p.pq ? "Y" : "N",
        });
      }
    }
  }
  writeCsv(
    outDir,
    "dashboard_matrix.csv",
    matrixRows,
    ["office", "grade", "design", "empNo", "name", "pq"],
  );

  writeCsv(
    outDir,
    "qual_requests.csv",
    (appData.qualRequests || []).map((r) => ({
      id: r.id,
      no: r.no,
      name: r.n,
      empNo: r.sn,
      office: r.o,
      item: r.item,
      level: r.lv,
      type: r.type,
      date: r.date,
      status: r.status,
      cno: r.cno || "",
    })),
    [
      "id",
      "no",
      "name",
      "empNo",
      "office",
      "item",
      "level",
      "type",
      "date",
      "status",
      "cno",
    ],
  );

  // 전체 스냅샷 JSON도 보관
  fs.writeFileSync(
    path.join(outDir, "app-data-snapshot.json"),
    JSON.stringify(appData, null, 2),
    "utf8",
  );
  console.log("JSON: app-data-snapshot.json");
}

async function migrateToSupabase(appData, users) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.warn("Supabase env 없음 — CSV만 생성하고 이관은 건너뜁니다.");
    return false;
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log("연결:", url.replace(/^https?:\/\//, "").split("/")[0]);

  let probe = null;
  for (let i = 1; i <= 6; i++) {
    probe = await supabase.from("ensmgmt_users").select("id").limit(1);
    if (!probe.error) break;
    console.warn(
      `테이블 대기 ${i}/6: ${probe.error.message}`,
    );
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (probe?.error) {
    console.error("\n테이블 확인 실패:", probe.error.message);
    console.error(
      "\nSQL Editor에서 아래를 실행한 뒤 다시 migrate 하세요:\n" +
        "  NOTIFY pgrst, 'reload schema';\n" +
        "또는 Dashboard → Project Settings → API → Reload schema cache\n",
    );
    return false;
  }

  const { error: userErr } = await supabase.from("ensmgmt_users").upsert(
    users.map((u) => ({
      id: u.id,
      name: u.name,
      password_hash: u.password_hash || u.passwordHash,
      role: u.role,
      department: u.department || "",
      office: u.office || "",
      active: u.active !== false,
      password_must_change:
        u.password_must_change === true || u.passwordMustChange === true,
      created_at: u.created_at || u.createdAt || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })),
    { onConflict: "id" },
  );
  if (userErr) throw new Error("ensmgmt_users upsert 실패: " + userErr.message);
  console.log(`Supabase 이관: ensmgmt_users ${users.length}명`);

  const { error: snapErr } = await supabase.from("ensmgmt_app_snapshots").upsert(
    {
      label: "default",
      payload: appData,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "label" },
  );
  if (snapErr) {
    throw new Error("ensmgmt_app_snapshots upsert 실패: " + snapErr.message);
  }
  console.log(
    `Supabase 이관: ensmgmt_app_snapshots (roster ${(appData.roster || []).length}, quals ${(appData.qualifications || []).length})`,
  );

  const domainOk = await probeDomainTables(supabase);
  if (!domainOk) {
    console.error(
      "\n도메인 테이블(ensmgmt_workers 등)이 없습니다.\n" +
        "SQL Editor에서 supabase/apply-all-migrations.sql 을 실행한 뒤\n" +
        "다시 npm run migrate:supabase 하세요.\n",
    );
    return false;
  }
  await syncDomainTables(supabase, appData);
  return true;
}

async function main() {
  loadEnvLocal();
  applyTlsBypass();

  const runtimeUsers = path.join(process.cwd(), "data", "runtime", "users.json");
  const runtimeApp = path.join(process.cwd(), "data", "runtime", "app-data.json");
  const seedApp = path.join(process.cwd(), "data", "seed", "app-data.json");

  let users = readJson(runtimeUsers);
  if (!Array.isArray(users) || users.length === 0) {
    users = await defaultUsers();
    console.log("사용자: 기본 시드 사용");
  } else {
    console.log(`사용자: runtime ${users.length}명`);
  }

  const appData = readJson(runtimeApp) || readJson(seedApp);
  if (!appData || !Array.isArray(appData.roster)) {
    throw new Error("app-data.json 없음. npm run seed:extract 후 재시도");
  }
  console.log(
    `앱데이터: roster ${appData.roster.length}, quals ${(appData.qualifications || []).length}`,
  );

  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const outDir = path.join(process.cwd(), "data", "export", `csv_${stamp}`);
  exportCsvBundle(appData, users, outDir);
  console.log(`\nCSV 폴더: ${outDir}\n`);

  const onlyCsv = process.argv.includes("--csv-only");
  if (onlyCsv) {
    console.log("--csv-only: Supabase 이관 생략");
    return;
  }

  const ok = await migrateToSupabase(appData, users);
  if (!ok) process.exitCode = 2;
  else console.log("\n이관 완료. npm run dev 후 hskim / hskim123 로 로그인하세요.");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
