"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/lib/i18n";

export function MoneyTabs({ locale }: { locale: Locale }) {
  const pathname = usePathname() ?? "";
  const ar = locale === "ar";
  const base = `/${locale}/admin/money`;
  const tabs = [
    [base, ar ? "الملخص" : "Summary"],
    [`${base}/sales`, ar ? "المبيعات" : "Sales"],
    [`${base}/entries`, ar ? "داخل وخارج" : "Money in & out"],
    [`${base}/returns`, ar ? "المرتجعات" : "Returns"],
    [`${base}/settings`, ar ? "الإعدادات" : "Settings"],
  ] as const;
  return (
    <nav aria-label={ar ? "أقسام الحسابات" : "Money sections"} className="grid grid-cols-3 gap-1 py-1 min-[360px]:grid-cols-5 sm:flex sm:gap-2">
      {tabs.map(([href, label]) => (
        <Link
          key={href}
          href={href as Route}
          aria-current={pathname === href ? "page" : undefined}
          className={`inline-flex min-h-11 items-center justify-center rounded-full px-1 text-center text-xs font-bold leading-tight sm:px-4 sm:text-sm ${pathname === href ? "bg-[#073b36] text-white" : "border border-black/15 bg-white"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
