import { DashboardHome } from "@/components/dashboard-home";

export default function DashboardPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#004b87]">인력운영 현황</h1>
        <p className="mt-2 text-sm text-slate-600">
          원자력부문 정비원·사업소·프로젝트 운영 현황을 확인합니다.
        </p>
      </div>
      <DashboardHome />
    </div>
  );
}
