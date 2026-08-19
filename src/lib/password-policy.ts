/** 비밀번호 정책: 대·소문자, 숫자, 특수문자 조합 8자 이상 */

export const PASSWORD_POLICY_HINT =
  "영문 대문자·소문자·숫자·특수문자를 포함한 8자 이상";

export function validatePasswordPolicy(password: string): string | null {
  if (!password || password.length < 8) {
    return "비밀번호는 8자 이상이어야 합니다.";
  }
  if (!/[A-Z]/.test(password)) {
    return "영문 대문자를 포함해야 합니다.";
  }
  if (!/[a-z]/.test(password)) {
    return "영문 소문자를 포함해야 합니다.";
  }
  if (!/[0-9]/.test(password)) {
    return "숫자를 포함해야 합니다.";
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return "특수문자를 포함해야 합니다.";
  }
  return null;
}

/** 정책에 맞는 임시 비밀번호 생성 (10자) */
export function generateTempPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const special = "!@#$%&*";
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)]!;
  const chars = [pick(upper), pick(lower), pick(digits), pick(special)];
  const all = upper + lower + digits + special;
  while (chars.length < 10) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join("");
}
