"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/lib/i18n";

/** Time left until an announcement ends, in hours, minutes and seconds. */
export function PopupCountdown({ locale, endsAt, onEnd }: { locale: Locale; endsAt: string; onEnd: () => void }) {
  const ar = locale === "ar";
  const end = Date.parse(endsAt);
  const [now, setNow] = useState(() => Date.now());
  // Counted from the clock each time, so a sleeping tab comes back with the right time.
  const left = Math.max(0, Math.ceil((end - now) / 1000));

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (left === 0) onEnd();
  }, [left, onEnd]);

  if (Number.isNaN(end)) return null;

  const parts = [
    { value: Math.floor(left / 3600), unit: ar ? "ساعة" : "h" },
    { value: Math.floor(left / 60) % 60, unit: ar ? "دقيقة" : "m" },
    { value: left % 60, unit: ar ? "ثانية" : "s" },
  ];

  return (
    <div className="mt-5">
      <p className="text-sm font-medium">{ar ? "ينتهي خلال" : "Ends in"}</p>
      {/* A timer is not read out on every tick; hours stay on the left in both languages, like a clock. */}
      <div role="timer" dir="ltr" className="mt-2 flex justify-center gap-2">
        {parts.map((part) => (
          <span key={part.unit} className="min-w-18 rounded-2xl border border-current/30 px-2 py-2">
            <span className="block text-3xl font-bold leading-none tabular-nums">{String(part.value).padStart(2, "0")}</span>
            <span className="mt-1 block text-xs font-medium">{part.unit}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
