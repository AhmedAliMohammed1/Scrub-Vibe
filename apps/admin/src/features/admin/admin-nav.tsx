"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export type AdminNavItem = { href: string; label: string; icon: React.ReactNode };

export function AdminNav({
  items,
  label,
  className,
  itemClassName,
}: {
  items: AdminNavItem[];
  label: string;
  className: string;
  itemClassName: string;
}) {
  const pathname = usePathname() ?? "";
  const nav = useRef<HTMLElement>(null);
  // On phones the tabs scroll sideways, so bring the current one into view.
  useEffect(() => {
    nav.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [pathname]);
  return (
    <nav ref={nav} className={className} aria-label={label}>
      {items.map(({ href, label: name, icon }) => {
        // The overview is the parent of every page, so it only matches exactly.
        const active =
          pathname === href || (!href.endsWith("/admin") && pathname.startsWith(`${href}/`));
        return (
          <Link
            key={href}
            href={href as Route}
            aria-current={active ? "page" : undefined}
            className={`${itemClassName} ${active ? "bg-white font-bold text-[#052c28]" : "text-white/85 hover:bg-white/10 hover:text-white"}`}
          >
            {icon}
            {name}
          </Link>
        );
      })}
    </nav>
  );
}
