import type { Locale } from "@/lib/i18n";
import { money } from "./format";
import type { ReturnRow } from "./types";

/** Where one return's loss comes from, line by line. */
export function ReturnBreakdown({ locale, row }: { locale: Locale; row: ReturnRow }) {
  const ar = locale === "ar";
  const lines: [string, number][] = [
    [ar ? "الشحن رايح" : "Delivery out", row.out],
    [(ar ? row.backNameAr : row.backNameEn) ?? (ar ? "الشحن جاي" : "Delivery back"), row.back],
    ...row.losses.map((loss): [string, number] => [ar ? loss.nameAr : loss.nameEn, loss.amount]),
  ];
  // Said out loud, so this total and the sale's own profit figure do not look like a mistake.
  const countedHere = row.losses.reduce((total, loss) => total + loss.amount, 0);
  return (
    <div>
      <dl className="text-sm">
        {lines.map(([label, amount], index) => (
          <div key={`${index}-${label}`} className="flex justify-between gap-3 border-b border-black/5 py-2">
            <dt className="min-w-0 break-words">{label}</dt>
            <dd className="shrink-0 font-bold tabular-nums">{money(amount, locale)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 pt-2 text-base font-black text-[#8f3620]">
          <dt>{ar ? "خسارة المرتجع" : "Loss on this return"}</dt>
          <dd className="shrink-0 tabular-nums">{money(row.total, locale)}</dd>
        </div>
      </dl>
      {countedHere > 0 && (
        <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
          {ar
            ? `منها ${money(countedHere, locale)} مش متخصمة من صافي الربح، لأنها متسجلة في المصاريف.`
            : `${money(countedHere, locale)} of it is not taken off the net profit: it is already recorded as an expense.`}
        </p>
      )}
    </div>
  );
}
