import { WorkersPanel } from "@/components/workers-panel";

export default function WorkersPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#004b87]">정비원 관리</h1>
        <p className="mt-2 text-sm text-slate-600">
          사업소별 정비원 명부를 조회하고 검색합니다.
        </p>
      </div>
      <WorkersPanel />
    </div>
  );
}
