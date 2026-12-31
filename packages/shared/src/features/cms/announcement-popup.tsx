"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { useDialogFocus } from "@/components/ui/use-dialog-focus";
import type { Locale } from "@/lib/i18n";
import { PopupCountdown } from "./popup-countdown";

export interface AnnouncementPopupItem {
  id: number;
  /** Changes when the announcement is edited, so a changed one is shown again. */
  version: string;
  text: string;
  buttonText: string | null;
  href: string | null;
  bgColor: string;
  textColor: string;
  /** When set, the pop-up counts down to it. */
  endsAt: string | null;
}

const storageKey = (id: number) => `scrub-vibe-popup-${id}`;

// A page left open can still hold an announcement that has since ended.
const ended = (item: AnnouncementPopupItem) => Boolean(item.endsAt) && Date.parse(item.endsAt!) <= Date.now();

// Storage can be unavailable (private windows); the pop-up then simply shows again next visit.
function alreadySeen(item: AnnouncementPopupItem) {
  try {
    return window.localStorage.getItem(storageKey(item.id)) === item.version;
  } catch {
    return false;
  }
}

function remember(item: AnnouncementPopupItem) {
  try {
    window.localStorage.setItem(storageKey(item.id), item.version);
  } catch {}
}

export function AnnouncementPopup({ locale, popups }: { locale: Locale; popups: AnnouncementPopupItem[] }) {
  const ar = locale === "ar";
  const pathname = usePathname();
  const [open, setOpen] = useState<AnnouncementPopupItem | null>(null);
  const closed = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  // Nothing may interrupt a shopper who is paying.
  const paying = /\/checkout(\/|$)/.test(pathname);
  const shown = paying ? null : open;
  useDialogFocus(dialogRef, Boolean(shown));

  useEffect(() => {
    if (paying || closed.current) return;
    // A short pause lets the page appear first.
    const timer = setTimeout(() => setOpen(popups.find((item) => !ended(item) && !alreadySeen(item)) ?? null), 800);
    return () => clearTimeout(timer);
  }, [popups, paying]);

  const dismiss = useCallback((item: AnnouncementPopupItem) => {
    remember(item);
    closed.current = true;
    setOpen(null);
  }, []);

  // Not remembered as seen: an extended end time should show it again.
  const expire = useCallback(() => {
    closed.current = true;
    setOpen(null);
  }, []);

  useEffect(() => {
    if (!shown) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss(shown);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [shown, dismiss]);

  if (!shown) return null;
  const close = () => dismiss(shown);

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="announcement-popup-text" className="fixed inset-0 z-[60] grid place-items-center p-5">
      <div aria-hidden="true" onClick={close} className="absolute inset-0 bg-black/55 backdrop-blur-xs" />
      <div
        className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl px-6 pb-8 pt-14 text-center shadow-2xl sm:px-10"
        style={{ backgroundColor: shown.bgColor, color: shown.textColor }}
      >
        <button
          type="button"
          onClick={close}
          aria-label={ar ? "إغلاق" : "Close"}
          className="absolute end-2 top-2 grid size-11 place-items-center rounded-full hover:bg-white/15"
        >
          <X size={20} aria-hidden="true" />
        </button>
        <p id="announcement-popup-text" className="text-balance text-2xl font-bold leading-snug">
          {shown.text}
        </p>
        {shown.endsAt && <PopupCountdown key={shown.endsAt} locale={locale} endsAt={shown.endsAt} onEnd={expire} />}
        {shown.href && (
          <Link
            href={shown.href as Route}
            onClick={close}
            className="mt-6 inline-flex min-h-12 items-center rounded-full px-8 text-base font-bold"
            style={{ backgroundColor: shown.textColor, color: shown.bgColor }}
          >
            {shown.buttonText || (ar ? "تسوق الآن" : "Shop now")}
          </Link>
        )}
      </div>
    </div>
  );
}
