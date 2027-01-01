"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/lib/i18n";

/** The workshop's own screens. Only admins see these, so only admins get the bar. */
export function WorkshopTabs({ locale }: { locale: Locale }) {
  const pathname = usePathname() ?? "";
  const ar = locale === "ar";
  const base = `/${locale}/admin/workshop`;
  const tabs = [
    [base, ar ? "الشغل" : "Queue"],
    [`${base}/team`, ar ? "العمال" : "Workers"],
    [`${base}/log`, ar ? "سجل الشغل" : "Work log"],
    [`${base}/prices`, ar ? "الأسعار" : "Prices"],
  ] as const;
  return (
    <nav aria-label={ar ? "شاشات الورشة" : "Workshop screens"} className="grid grid-cols-4 gap-1 sm:flex sm:gap-2">
      {tabs.map(([href, label]) => {
        const active = href === base ? pathname === base : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href as Route}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center justify-center rounded-full px-1 text-center text-xs font-bold leading-tight sm:px-4 sm:text-sm ${active ? "bg-[#073b36] text-white" : "border border-black/15 bg-white"}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
