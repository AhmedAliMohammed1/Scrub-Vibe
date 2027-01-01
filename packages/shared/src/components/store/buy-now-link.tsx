"use client";

import Link, { useLinkStatus } from "next/link";
import { Loader2, Zap } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { buttonStyles } from "@/components/ui/button";

// The checkout is rendered on request, so the tap needs an answer straight away.
function Icon() {
  const { pending } = useLinkStatus();
  return pending ? (
    <Loader2 size={18} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
  ) : (
    <Zap size={18} className="shrink-0" aria-hidden="true" />
  );
}

/** Goes straight to checkout with what was just picked; the bag is left alone. */
export function BuyNowLink({
  locale,
  onBuy,
  className,
  children,
}: {
  locale: Locale;
  /** False stops the link: the pick could not be bought. */
  onBuy: () => boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={`/${locale}/checkout?buy=now`}
      onClick={(event) => {
        if (!onBuy()) event.preventDefault();
      }}
      className={buttonStyles("solid", className)}
    >
      <Icon />
      {children}
    </Link>
  );
}
