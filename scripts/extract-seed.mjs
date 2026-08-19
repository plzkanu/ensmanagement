/**
 * 휴대용 백업 JSON에서 Next.js 시드 데이터를 추출합니다.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const backupPath = path.join(
  root,
  "정비이력관리시스템_BACKUP_20260728_VER10.json",
);
const outDir = path.join(root, "data", "seed");

function parseLs(ls, key) {
  const raw = ls[key];
  if (!raw) return null;
  try {
    return typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
}

function main() {
  if (!fs.existsSync(backupPath)) {
    console.error("백업 파일이 없습니다:", backupPath);
    process.exit(1);
  }

  const backup = JSON.parse(fs.readFileSync(backupPath, "utf8"));
  const ls = backup.localStorage || {};
  fs.mkdirSync(outDir, { recursive: true });

  const roster = parseLs(ls, "soosan_roster_v1") || {
    roster: [],
    languages: {},
  };
  const schedule = parseLs(ls, "soosan_schedule_v81") || {
    dashboardData: {},
    projects: [],
    works: [],
    requests: [],
    dispatch: {},
    dispatchHistory: [],
    log: [],
  };
  const qual =
    parseLs(ls, "soosan_qual_state_v78") ||
    parseLs(ls, "soosan_qual_state_v77") || {
      quals: [],
      reqs: [],
      empNotes: {},
      empNA: {},
    };
  const employment = parseLs(ls, "soosan_employment_history_v87") || [];

  const seed = {
    meta: {
      source: backup.sourceTitle,
      createdAt: backup.createdAt,
      metadata: backup.metadata,
      extractedAt: new Date().toISOString(),
    },
    roster: roster.roster || [],
    languages: roster.languages || {},
    transfers: roster.transfers || [],
    exits: roster.exits || [],
    retired: roster.retired || [],
    dashboardData: schedule.dashboardData || {},
    projects: schedule.projects || [],
    works: schedule.works || [],
    requests: schedule.requests || [],
    dispatch: schedule.dispatch || {},
    dispatchHistory: schedule.dispatchHistory || [],
    log: schedule.log || [],
    qualifications: qual.quals || [],
    qualRequests: qual.reqs || [],
    empNotes: qual.empNotes || {},
    empNA: qual.empNA || {},
    employmentHistory: employment,
  };

  fs.writeFileSync(
    path.join(outDir, "app-data.json"),
    JSON.stringify(seed, null, 0),
    "utf8",
  );

  console.log("추출 완료:", path.join(outDir, "app-data.json"));
  console.log(
    JSON.stringify(
      {
        roster: seed.roster.length,
        projects: seed.projects.length,
        works: seed.works.length,
        requests: seed.requests.length,
        qualifications: seed.qualifications.length,
        employmentHistory: seed.employmentHistory.length,
        log: seed.log.length,
      },
      null,
      2,
    ),
  );
}

main();
