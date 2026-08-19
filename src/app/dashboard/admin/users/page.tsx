import { AccountManagement } from "@/components/account-management";
import { ChangeOwnPasswordCard } from "@/components/change-own-password-card";

export default function AdminUsersPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#004b87]">사용자 관리</h1>
        <p className="mt-2 text-sm text-slate-600">
          로그인 계정과 사업소 권한을 관리합니다. 타인 계정은 비밀번호 초기화만
          가능합니다.
        </p>
      </div>
      <ChangeOwnPasswordCard />
      <AccountManagement />
    </div>
  );
}
