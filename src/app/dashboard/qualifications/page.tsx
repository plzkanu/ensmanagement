import { QualRequestsPanel } from "@/components/qual-requests-panel";
import { QualificationsPanel } from "@/components/qualifications-panel";

export default function QualificationsPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#004b87]">자격관리</h1>
        <p className="mt-2 text-sm text-slate-600">
          자격 보유 현황과 신청·심사·발급 워크플로를 관리합니다.
        </p>
      </div>
      <div className="space-y-6">
        <QualRequestsPanel />
        <QualificationsPanel />
      </div>
    </div>
  );
}
