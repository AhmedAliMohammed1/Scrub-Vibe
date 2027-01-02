import { Trash2 } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { deleteDiscountCodeAction } from "@/features/promotions/admin-actions";
import { OnceForm, PendingButton } from "@/features/workshop/once-form";

/** Delete asks once more, in place, before anything is removed. */
export function DeleteCode({ locale, id, code, used }: { locale: Locale; id: number; code: string; used: number }) {
  const ar = locale === "ar";
  return (
    <details className="border-t border-black/10 pt-2">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-bold text-[#a6432b] hover:underline focus-visible:ring-2 focus-visible:ring-[#a6432b]">
        <Trash2 size={15} aria-hidden="true" />
        {ar ? "حذف الكود" : "Delete code"}
      </summary>
      <OnceForm action={deleteDiscountCodeAction} className="mt-2 rounded-xs border border-[#a6432b]/30 bg-[#a6432b]/5 p-4">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="discountCodeId" value={id} />
        <p className="text-sm font-bold text-[#7a2f1e]">
          {ar ? "تحذف الكود " : "Delete "}
          <bdi translate="no" className="break-all font-mono">{code}</bdi>
          {ar ? " نهائي؟" : " for good?"}
        </p>
        <p className="mt-1 text-sm leading-6 text-neutral-700">
          {ar
            ? "مش هيشتغل تاني في صفحة الدفع، ومفيش رجوع."
            : "It stops working at checkout and cannot be brought back."}{" "}
          {used > 0 &&
            (ar
              ? `اتستخدم ${used} مرة، والأوردرات دي هتفضل بخصمها زي ما هي.`
              : `It was used ${used} times; those orders keep their discount.`)}
        </p>
        <PendingButton className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xs bg-[#a6432b] px-5 text-sm font-bold text-white hover:bg-[#8f3620] focus-visible:ring-2 focus-visible:ring-[#a6432b] focus-visible:ring-offset-2 disabled:opacity-50">
          {ar ? "أيوه، احذف الكود" : "Yes, delete it"}
        </PendingButton>
      </OnceForm>
    </details>
  );
}
