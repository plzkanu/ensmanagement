export interface NavItem {
  href: string;
  label: string;
  icon: string;
  adminOnly?: boolean;
}

export const mainNavItems: NavItem[] = [
  { href: "/dashboard", label: "대시보드", icon: "📊" },
  { href: "/dashboard/workers", label: "정비원 관리", icon: "👷" },
  { href: "/dashboard/projects", label: "프로젝트 스케줄", icon: "📅" },
  { href: "/dashboard/qualifications", label: "자격관리", icon: "🪪" },
  { href: "/dashboard/approvals", label: "승인함", icon: "✅" },
  { href: "/dashboard/admin", label: "관리자", icon: "⚙️", adminOnly: true },
];

export const adminSubNavItems: NavItem[] = [
  { href: "/dashboard/admin", label: "개요", icon: "" },
  { href: "/dashboard/admin/users", label: "사용자 관리", icon: "" },
];
