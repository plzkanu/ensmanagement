import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerClient } from "@/lib/supabase/server";
import {
  generateTempPassword,
  validatePasswordPolicy,
} from "./password-policy";
import type { User, UserRole } from "./types";

const DEFAULT_ADMIN_ID = "hskim";
const DEFAULT_ADMIN_PASSWORD = "hskim123";

const RUNTIME_DIR = path.join(process.cwd(), "data", "runtime");
const USERS_FILE = path.join(RUNTIME_DIR, "users.json");

interface EnsUserRow {
  id: string;
  name: string;
  password_hash: string;
  role: UserRole;
  department: string;
  office: string;
  active: boolean;
  password_must_change?: boolean;
  created_at: string;
  updated_at: string;
}

function mapUser(row: EnsUserRow): User {
  return {
    id: row.id,
    passwordHash: row.password_hash,
    name: row.name,
    department: row.department ?? "",
    role: row.role,
    office: row.office ?? "",
    active: row.active,
    passwordMustChange: row.password_must_change === true,
    createdAt: row.created_at,
  };
}

function ensureRuntimeDir() {
  fs.mkdirSync(RUNTIME_DIR, { recursive: true });
}

async function defaultUsers(): Promise<User[]> {
  const passwordHash = await bcrypt.hash(DEFAULT_ADMIN_PASSWORD, 10);
  const now = new Date().toISOString();
  return [
    {
      id: DEFAULT_ADMIN_ID,
      passwordHash,
      name: "시스템 관리자",
      department: "본사 공무팀",
      role: "admin",
      office: "",
      active: true,
      passwordMustChange: false,
      createdAt: now,
    },
    {
      id: "wolsong1",
      passwordHash: await bcrypt.hash("manager123", 10),
      name: "월성1 공무팀장",
      department: "월성1 공무팀",
      role: "manager",
      office: "월성1",
      active: true,
      passwordMustChange: false,
      createdAt: now,
    },
  ];
}

function readLocalUsers(): User[] {
  ensureRuntimeDir();
  if (!fs.existsSync(USERS_FILE)) {
    return [];
  }
  const raw = JSON.parse(fs.readFileSync(USERS_FILE, "utf8")) as EnsUserRow[];
  return raw.map(mapUser);
}

function writeLocalUsers(users: User[]) {
  ensureRuntimeDir();
  const rows: EnsUserRow[] = users.map((u) => ({
    id: u.id,
    name: u.name,
    password_hash: u.passwordHash,
    role: u.role,
    department: u.department,
    office: u.office,
    active: u.active,
    password_must_change: u.passwordMustChange === true,
    created_at: u.createdAt,
    updated_at: new Date().toISOString(),
  }));
  fs.writeFileSync(USERS_FILE, JSON.stringify(rows, null, 2), "utf8");
}

async function persistUser(user: User) {
  if (!isSupabaseConfigured()) {
    const users = await seedLocalIfEmpty();
    const idx = users.findIndex((u) => u.id === user.id);
    if (idx < 0) throw new Error("사용자를 찾을 수 없습니다.");
    users[idx] = user;
    writeLocalUsers(users);
    return;
  }

  const supabase = createServerClient();
  const { error } = await supabase
    .from("ensmgmt_users")
    .update({
      name: user.name,
      department: user.department,
      office: user.office,
      role: user.role,
      active: user.active,
      password_hash: user.passwordHash,
      password_must_change: user.passwordMustChange === true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);
  if (error) throw new Error(error.message);
}

async function seedLocalIfEmpty() {
  const users = readLocalUsers();
  if (users.length > 0) return users;
  const seeded = await defaultUsers();
  writeLocalUsers(seeded);
  return seeded;
}

async function seedSupabaseIfEmpty() {
  const supabase = createServerClient();
  const { count, error: countError } = await supabase
    .from("ensmgmt_users")
    .select("*", { count: "exact", head: true });

  if (countError) {
    throw new Error(countError.message);
  }
  if ((count ?? 0) > 0) return;

  const seeded = await defaultUsers();
  const { error } = await supabase.from("ensmgmt_users").insert(
    seeded.map((u) => ({
      id: u.id,
      name: u.name,
      password_hash: u.passwordHash,
      role: u.role,
      department: u.department,
      office: u.office,
      active: u.active,
      password_must_change: u.passwordMustChange === true,
    })),
  );
  if (error) throw new Error(error.message);
}

export async function getAllUsers(): Promise<User[]> {
  if (!isSupabaseConfigured()) {
    return seedLocalIfEmpty();
  }

  await seedSupabaseIfEmpty();
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("ensmgmt_users")
    .select("*")
    .order("id", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapUser(row as EnsUserRow));
}

export async function findUserById(id: string): Promise<User | null> {
  if (!isSupabaseConfigured()) {
    const users = await seedLocalIfEmpty();
    return users.find((u) => u.id === id.trim().toLowerCase()) ?? null;
  }

  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("ensmgmt_users")
    .select("*")
    .eq("id", id.trim().toLowerCase())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapUser(data as EnsUserRow) : null;
}

export async function verifyUserCredentials(
  id: string,
  password: string,
): Promise<User | null> {
  if (!isSupabaseConfigured()) {
    await seedLocalIfEmpty();
  } else {
    await seedSupabaseIfEmpty();
  }

  const user = await findUserById(id);
  if (!user || !user.active) return null;
  const valid = await bcrypt.compare(password, user.passwordHash);
  return valid ? user : null;
}

export interface CreateUserInput {
  id: string;
  name: string;
  department?: string;
  office?: string;
  role: UserRole;
  active?: boolean;
}

/** 사용자 생성 + 임시 비밀번호 (최초 로그인 시 변경 강제) */
export async function createUserWithTempPassword(
  input: CreateUserInput,
): Promise<{ user: User; temporaryPassword: string }> {
  const normalizedId = input.id.trim().toLowerCase();
  if (!normalizedId) throw new Error("아이디를 입력해 주세요.");

  const existing = await findUserById(normalizedId);
  if (existing) throw new Error("이미 사용 중인 아이디입니다.");

  const temporaryPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(temporaryPassword, 10);
  const now = new Date().toISOString();
  const user: User = {
    id: normalizedId,
    passwordHash,
    name: input.name.trim(),
    department: input.department?.trim() ?? "",
    office: input.office?.trim() ?? "",
    role: input.role,
    active: input.active ?? true,
    passwordMustChange: true,
    createdAt: now,
  };

  if (!isSupabaseConfigured()) {
    const users = await seedLocalIfEmpty();
    users.push(user);
    writeLocalUsers(users);
    return { user, temporaryPassword };
  }

  const supabase = createServerClient();
  const { error } = await supabase.from("ensmgmt_users").insert({
    id: user.id,
    name: user.name,
    password_hash: user.passwordHash,
    role: user.role,
    department: user.department,
    office: user.office,
    active: user.active,
    password_must_change: true,
  });
  if (error) throw new Error(error.message);
  return { user, temporaryPassword };
}

export async function updateUser(
  id: string,
  patch: Partial<{
    name: string;
    department: string;
    office: string;
    role: UserRole;
    active: boolean;
  }>,
): Promise<User> {
  const user = await findUserById(id);
  if (!user) throw new Error("사용자를 찾을 수 없습니다.");

  if (patch.name !== undefined) user.name = patch.name.trim();
  if (patch.department !== undefined) user.department = patch.department.trim();
  if (patch.office !== undefined) user.office = patch.office.trim();
  if (patch.role !== undefined) user.role = patch.role;
  if (patch.active !== undefined) user.active = patch.active;

  await persistUser(user);
  return user;
}

/** 관리자: 타인 계정 비밀번호 초기화 (임시 비밀번호 발급) */
export async function resetUserPassword(
  id: string,
): Promise<{ temporaryPassword: string }> {
  const user = await findUserById(id);
  if (!user) throw new Error("사용자를 찾을 수 없습니다.");

  const temporaryPassword = generateTempPassword();
  user.passwordHash = await bcrypt.hash(temporaryPassword, 10);
  user.passwordMustChange = true;
  await persistUser(user);
  return { temporaryPassword };
}

/**
 * 로그인된 사용자 본인 비밀번호 변경
 * (관리자 본인 변경 등 — 정책 검증, must_change 해제)
 */
export async function changeOwnPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await verifyUserCredentials(userId, currentPassword);
  if (!user) throw new Error("현재 비밀번호가 올바르지 않습니다.");

  const policyError = validatePasswordPolicy(newPassword);
  if (policyError) throw new Error(policyError);
  if (currentPassword === newPassword) {
    throw new Error("현재 비밀번호와 다른 비밀번호를 입력해 주세요.");
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  user.passwordMustChange = false;
  await persistUser(user);
}

/**
 * 임시 비밀번호 로그인 후 강제 변경 (세션 없음)
 * 성공 시 변경된 User 반환 → 호출측에서 세션 발급
 */
export async function completeForcedPasswordChange(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<User> {
  const user = await verifyUserCredentials(userId, currentPassword);
  if (!user) throw new Error("현재 비밀번호가 올바르지 않습니다.");
  if (!user.passwordMustChange) {
    throw new Error("비밀번호 변경이 필요하지 않은 계정입니다.");
  }

  const policyError = validatePasswordPolicy(newPassword);
  if (policyError) throw new Error(policyError);
  if (currentPassword === newPassword) {
    throw new Error("임시 비밀번호와 다른 비밀번호를 입력해 주세요.");
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  user.passwordMustChange = false;
  await persistUser(user);
  return user;
}

export async function deleteUser(id: string): Promise<void> {
  if (id === DEFAULT_ADMIN_ID) {
    throw new Error("기본 관리자 계정은 삭제할 수 없습니다.");
  }

  if (!isSupabaseConfigured()) {
    const users = await seedLocalIfEmpty();
    writeLocalUsers(users.filter((u) => u.id !== id));
    return;
  }

  const supabase = createServerClient();
  const { error } = await supabase.from("ensmgmt_users").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export { DEFAULT_ADMIN_ID };
