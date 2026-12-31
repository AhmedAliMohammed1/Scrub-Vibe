import { notFound } from "next/navigation";
import { requireMoneyAccess } from "@/features/money/data";
import { MoneyTabs } from "@/features/money/tabs";
import { isLocale } from "@/lib/i18n";

export default async function MoneyLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  await requireMoneyAccess();
  return (
    <main className="min-w-0">
      <div className="mx-auto max-w-5xl px-4 pt-4 md:px-8">
        <MoneyTabs locale={locale} />
      </div>
      <div className="mx-auto grid max-w-5xl gap-4 px-4 py-4 md:px-8">{children}</div>
    </main>
  );
}
