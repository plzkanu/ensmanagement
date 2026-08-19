"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminSubNavItems } from "@/lib/nav";

export function AdminSubNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-row gap-2 sm:w-48 sm:flex-col sm:gap-1">
      <p className="mb-1 hidden text-xs font-semibold tracking-wide text-slate-400 uppercase sm:block">
        관리자
      </p>
      {adminSubNavItems.map((item) => {
        const active =
          item.href === "/dashboard/admin"
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-lg px-3 py-2 text-sm transition ${
              active
                ? "bg-[#004b87] text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
