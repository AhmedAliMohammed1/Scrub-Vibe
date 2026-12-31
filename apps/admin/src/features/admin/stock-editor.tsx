"use client";

import { useKeptForm } from "@/lib/use-kept-form";
import type { Locale } from "@/lib/i18n";
import { adjustStockAction, type AdminActionState } from "@/features/admin/actions";

export type StockCell = {
  variantId: number;
  colour: string;
  size: string;
  onHand: number;
  reserved: number;
};

/** Every colour and size of one product, saved with a single button. */
export function StockEditor({ cells, locale }: { cells: StockCell[]; locale: Locale }) {
  const ar = locale === "ar";
  const [state, action, pending, keepTyped] = useKeptForm(adjustStockAction, { status: "idle" } as AdminActionState);
  const colours = [...new Set(cells.map((cell) => cell.colour))];

  return (
    <form action={action} ref={keepTyped} className="grid gap-3">
      <input type="hidden" name="locale" value={locale} />
      {colours.map((colour) => (
        <fieldset key={colour} className="min-w-0">
          <legend className="mb-1 text-sm font-bold">{colour}</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {cells
              .filter((cell) => cell.colour === colour)
              .map((cell) => (
                // A fresh key after saving shows the number now in the database.
                <label key={`${cell.variantId}-${cell.onHand}`} className="grid gap-1 text-xs font-semibold text-neutral-600">
                  {cell.size}
                  <input type="hidden" name={`was_${cell.variantId}`} value={cell.onHand} />
                  <input
                    name={`stock_${cell.variantId}`}
                    aria-label={`${colour} ${cell.size}`}
                    type="number"
                    inputMode="numeric"
                    min={cell.reserved}
                    required
                    defaultValue={cell.onHand}
                    aria-describedby={cell.reserved ? `ordered-${cell.variantId}` : undefined}
                    className="h-11 w-full border border-black/15 bg-white px-2 text-base"
                  />
                  {cell.reserved > 0 && (
                    <span id={`ordered-${cell.variantId}`} className="font-bold text-[#a5472f]">
                      {ar ? `${cell.reserved} مطلوب بالفعل` : `${cell.reserved} already ordered`}
                    </span>
                  )}
                </label>
              ))}
          </div>
        </fieldset>
      ))}
      {state.message && (
        <p role={state.status === "error" ? "alert" : "status"} className={`text-sm font-semibold ${state.status === "error" ? "text-red-700" : "text-emerald-700"}`}>
          {state.message}
        </p>
      )}
      <button disabled={pending} className="min-h-12 rounded-full bg-[#073b36] px-5 text-sm font-bold text-white disabled:opacity-60">
        {pending ? (ar ? "جارٍ الحفظ…" : "Saving…") : ar ? "حفظ المخزون" : "Save stock"}
      </button>
    </form>
  );
}
