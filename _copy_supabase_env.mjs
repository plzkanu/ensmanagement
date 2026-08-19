import fs from "fs";
import path from "path";

const ensEnv = path.join(process.cwd(), ".env.local");
const bidEnv = path.join(process.cwd(), "..", "bidding", ".env.local");

function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

function serializeEnv(obj) {
  const keys = [
    "AUTH_SECRET",
    "NEXT_PUBLIC_SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_SSL_VERIFY",
  ];
  return keys
    .filter((k) => obj[k] !== undefined && obj[k] !== "")
    .map((k) => `${k}=${obj[k]}`)
    .join("\n")
    .concat("\n");
}

const ens = fs.existsSync(ensEnv)
  ? parseEnv(fs.readFileSync(ensEnv, "utf8"))
  : {};
const bid = parseEnv(fs.readFileSync(bidEnv, "utf8"));

if (!ens.AUTH_SECRET) {
  ens.AUTH_SECRET = bid.AUTH_SECRET || "dev-secret-change-in-production";
}
if (!ens.NEXT_PUBLIC_SUPABASE_URL && bid.NEXT_PUBLIC_SUPABASE_URL) {
  ens.NEXT_PUBLIC_SUPABASE_URL = bid.NEXT_PUBLIC_SUPABASE_URL;
}
if (!ens.SUPABASE_SERVICE_ROLE_KEY && bid.SUPABASE_SERVICE_ROLE_KEY) {
  ens.SUPABASE_SERVICE_ROLE_KEY = bid.SUPABASE_SERVICE_ROLE_KEY;
}
if (!ens.SUPABASE_SSL_VERIFY && bid.SUPABASE_SSL_VERIFY) {
  ens.SUPABASE_SSL_VERIFY = bid.SUPABASE_SSL_VERIFY;
}
// 회사망 TLS 이슈 대비: bidding에 없어도 개발 편의상 허용 가능하면 사용자가 킴
fs.writeFileSync(ensEnv, serializeEnv(ens), "utf8");
console.log(
  JSON.stringify({
    wrote: true,
    hasUrl: !!ens.NEXT_PUBLIC_SUPABASE_URL,
    hasKey: !!ens.SUPABASE_SERVICE_ROLE_KEY,
    sslVerify: ens.SUPABASE_SSL_VERIFY || "(unset)",
  }),
);
