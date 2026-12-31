import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Fold, PageHeader } from "@/components/admin/ui";
import { loadLookups } from "@/features/money/data";
import { CategoryForm, PartnerForm, StartDateForm } from "@/features/money/forms";
import { Card } from "@/features/money/ui";
import { isLocale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Money settings | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

export default async function MoneySettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { lookups } = await loadLookups();
  const ar = locale === "ar";
  const total = lookups.partners.filter((partner) => partner.active).reduce((sum, partner) => sum + partner.shareBps, 0) / 100;

  return (
    <>
      <PageHeader title={ar ? "إعدادات الحسابات" : "Money settings"} />

      <Card
        title={ar ? "الشركاء ونسبهم" : "Partners and shares"}
        hint={ar ? `مجموع النسب دلوقتي ${total}٪.` : `The shares add up to ${total}%.`}
      >
        <div className="grid gap-2">
          {lookups.partners.map((partner) => (
            <Fold key={partner.id} title={partner.name} hint={`${partner.shareBps / 100}%${partner.active ? "" : ar ? " · متوقف" : " · off"}`}>
              <PartnerForm locale={locale} partner={partner} />
            </Fold>
          ))}
          <Fold title={ar ? "+ شريك جديد" : "+ New partner"} open={lookups.partners.length === 0}>
            <PartnerForm locale={locale} />
          </Fold>
        </div>
      </Card>

      <Card title={ar ? "أنواع المصاريف" : "Expense types"}>
        <div className="grid gap-2">
          {lookups.categories.map((category) => (
            <Fold
              key={category.id}
              title={ar ? category.nameAr : category.nameEn}
              hint={category.active ? undefined : ar ? "مخفي" : "Hidden"}
            >
              <CategoryForm locale={locale} category={category} />
            </Fold>
          ))}
          <Fold title={ar ? "+ نوع جديد" : "+ New type"}>
            <CategoryForm locale={locale} />
          </Fold>
        </div>
      </Card>

      <Card title={ar ? "تاريخ البداية" : "Start date"}>
        <StartDateForm locale={locale} startDate={lookups.startDate} />
      </Card>
    </>
  );
}
