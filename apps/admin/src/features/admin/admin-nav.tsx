"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";

export type AdminNavItem = { href: string; label: string; icon: React.ReactNode };

function isActive(pathname: string, href: string) {
  // The home page is the parent of every screen, so it only matches exactly.
  return pathname === href || (!href.endsWith("/admin") && pathname.startsWith(`${href}/`));
}

/** Desktop sidebar: everyday screens first, set-up screens under a heading. */
export function AdminNav({
  main,
  more,
  moreLabel,
  label,
}: {
  main: AdminNavItem[];
  more: AdminNavItem[];
  moreLabel: string;
  label: string;
}) {
  const pathname = usePathname() ?? "";
  const link = ({ href, label: name, icon }: AdminNavItem) => (
    <Link
      key={href}
      href={href as Route}
      aria-current={isActive(pathname, href) ? "page" : undefined}
      className={`flex min-h-11 items-center gap-3 rounded-full px-4 text-sm font-semibold transition-colors ${isActive(pathname, href) ? "bg-white font-bold text-[#052c28]" : "text-white/85 hover:bg-white/10 hover:text-white"}`}
    >
      {icon}
      {name}
    </Link>
  );
  return (
    <nav className="hidden min-h-0 flex-1 gap-1 overflow-y-auto lg:flex lg:flex-col" aria-label={label}>
      {main.map(link)}
      {more.length > 0 && (
        <p className="mt-4 border-t border-white/15 px-4 pb-1 pt-4 text-xs font-bold text-white/60">{moreLabel}</p>
      )}
      {more.map(link)}
    </nav>
  );
}

/** Phones: a thumb-reach bar with the everyday screens and a "More" sheet. */
export function AdminMobileNav({
  main,
  more,
  moreLabel,
  label,
}: {
  main: AdminNavItem[];
  more: AdminNavItem[];
  moreLabel: string;
  label: string;
}) {
  const pathname = usePathname() ?? "";
  const tab = "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[0.6875rem] font-semibold leading-tight";
  const moreActive = more.some((item) => isActive(pathname, item.href));
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 flex items-stretch gap-1 border-t border-white/15 bg-[#052c28] px-1 pb-[max(.25rem,env(safe-area-inset-bottom))] pt-1 text-white lg:hidden"
      aria-label={label}
    >
      {main.map(({ href, label: name, icon }) => (
        <Link
          key={href}
          href={href as Route}
          aria-current={isActive(pathname, href) ? "page" : undefined}
          className={`${tab} ${isActive(pathname, href) ? "bg-white font-bold text-[#052c28]" : "text-white/85"}`}
        >
          {icon}
          <span className="max-w-full text-center">{name}</span>
        </Link>
      ))}
      {more.length > 0 && (
        // The key closes the sheet again once a screen has been chosen.
        <details key={pathname} className="flex min-w-0 flex-1">
          <summary className={`${tab} w-full cursor-pointer list-none [&::-webkit-details-marker]:hidden ${moreActive ? "bg-white font-bold text-[#052c28]" : "text-white/85"}`}>
            <Menu size={18} aria-hidden="true" />
            <span>{moreLabel}</span>
          </summary>
          <div className="absolute inset-x-0 bottom-full grid grid-cols-2 gap-2 rounded-t-2xl border-t border-white/15 bg-[#052c28] p-3 shadow-[0_-18px_40px_rgba(0,0,0,.25)]">
            {more.map(({ href, label: name, icon }) => (
              <Link
                key={href}
                href={href as Route}
                aria-current={isActive(pathname, href) ? "page" : undefined}
                className={`flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold ${isActive(pathname, href) ? "bg-white text-[#052c28]" : "bg-white/10"}`}
              >
                {icon}
                {name}
              </Link>
            ))}
          </div>
        </details>
      )}
    </nav>
  );
}

/** A full page load, so the direction of the whole screen changes with the language. */
export function AdminLanguageSwitch({ locale }: { locale: "en" | "ar" }) {
  const pathname = usePathname() ?? `/${locale}/admin`;
  const other = locale === "ar" ? "en" : "ar";
  return (
    <a
      href={pathname.replace(/^\/(en|ar)(?=\/|$)/, `/${other}`)}
      lang={other}
      className="inline-flex min-h-11 shrink-0 items-center rounded-full px-2 text-sm font-semibold hover:underline sm:px-3"
    >
      {other === "ar" ? "العربية" : "English"}
    </a>
  );
}
