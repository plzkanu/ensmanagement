import { AdminHubCards } from "@/components/admin-hub-cards";

export default function AdminHubPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#004b87]">관리자</h1>
        <p className="mt-2 text-sm text-slate-600">
          시스템 계정과 운영 설정을 관리합니다.
        </p>
      </div>
      <AdminHubCards />
    </div>
  );
}
