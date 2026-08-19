import { ProjectsPanel } from "@/components/projects-panel";

export default function ProjectsPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#004b87]">프로젝트 스케줄 관리</h1>
        <p className="mt-2 text-sm text-slate-600">
          O/H 일정과 공사 인력요청을 관리합니다.
        </p>
      </div>
      <ProjectsPanel />
    </div>
  );
}
