import { ApprovalsPanel } from "@/components/approvals-panel";

export default function ApprovalsPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#004b87]">승인함</h1>
        <p className="mt-2 text-sm text-slate-600">
          인력 지원 요청과 공사 배정 현황을 확인합니다.
        </p>
      </div>
      <ApprovalsPanel />
    </div>
  );
}
