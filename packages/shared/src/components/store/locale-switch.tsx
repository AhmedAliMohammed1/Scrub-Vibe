"use client";

import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Route } from "next";
import type { Locale } from "@/lib/i18n";

/** Switches language while keeping the current page, filters and anchor. */
export function LocaleSwitch({
  locale,
  className = "",
  children,
}: {
  locale: Locale;
  className?: string;
  children?: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const other = locale === "en" ? "ar" : "en";
  const href = pathname.replace(/^\/(en|ar)(?=\/|$)/, `/${other}`);

  return (
    <a
      href={href}
      lang={other}
      hrefLang={other}
      className={className}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        router.push(
          `${href}${window.location.search}${window.location.hash}` as Route,
        );
      }}
    >
      {children ?? (other === "ar" ? "العربية" : "English")}
    </a>
  );
}
