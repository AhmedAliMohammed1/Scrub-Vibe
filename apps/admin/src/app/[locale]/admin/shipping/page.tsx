import { Fold, PageHeader } from "@/components/admin/ui";
import { formatMoney } from "@/lib/money";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CodDepositForm } from "@/features/shipping/cod-deposit-form";
import { ShippingZoneForm, type AdminShippingZone } from "@/features/shipping/shipping-zone-form";
import { isLocale } from "@/lib/i18n";
import { requireRoles } from "@/server/auth/roles";

export const metadata: Metadata = {
  title: "Delivery pricing | Scrub Vibe Admin",
  robots: { index: false, follow: false },
};

export default async function AdminShippingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase } = await requireRoles(["admin", "super_admin"]);
  const [shopResult, freeResult] = await Promise.all([
    supabase.from("shop_settings").select("cod_without_deposit").single(),
    supabase.from("products").select("id", { count: "exact", head: true }).eq("status", "active").eq("cod_deposit_minor", 0),
  ]);
  const { data, error } = await supabase
    .from("shipping_zones")
    .select(`
      id, code, name_en, name_ar, shipping_fee_minor,
      free_shipping_threshold_minor, cod_enabled, cod_surcharge_minor,
      delivery_min_days, delivery_max_days, is_active,
      shipping_governorates(name_en, name_ar, position)
    `)
    .order("position")
    .order("position", { referencedTable: "shipping_governorates" });

  if (error || shopResult.error || freeResult.error) throw new Error("Delivery zones could not be loaded.");
  const zones = data as unknown as AdminShippingZone[];
  const ar = locale === "ar";

  return (
    <main className="min-w-0">
      <div className="mx-auto max-w-5xl px-4 pt-5 md:px-8">
        <PageHeader title={ar ? "أسعار التوصيل" : "Delivery prices"} hint={ar ? "اضغط على المنطقة لتغيير سعرها. الطلبات القديمة لا تتغير." : "Tap an area to change its price. Old orders never change."} />
      </div>

      <div className="mx-auto grid max-w-5xl gap-3 px-4 py-5 md:px-8">
        <CodDepositForm locale={locale} enabled={shopResult.data.cod_without_deposit} freeProducts={freeResult.count ?? 0} />
        {zones.map((zone) => (
          <Fold
            key={zone.id}
            title={ar ? zone.name_ar : zone.name_en}
            hint={[
              formatMoney(zone.shipping_fee_minor, locale),
              `${zone.delivery_min_days}–${zone.delivery_max_days} ${ar ? "أيام" : "days"}`,
              zone.shipping_governorates.map((item) => (ar ? item.name_ar : item.name_en)).join(ar ? "، " : ", "),
            ].join(" · ")}
            badge={!zone.is_active && <span className="rounded-full bg-stone-200 px-2 py-1 text-xs font-bold">{ar ? "متوقفة" : "Off"}</span>}
          >
            <ShippingZoneForm zone={zone} locale={locale} />
          </Fold>
        ))}
      </div>
    </main>
  );
}
