import { notFound } from "next/navigation";
import { CheckoutForm } from "@/features/checkout/checkout-form";
import { isCheckoutPhoneOtpEnabled } from "@/features/checkout/config";
import { hasPaymobConfiguration } from "@/features/checkout/paymob";
import { getShippingLocations } from "@/features/shipping/repository";
import { getCustomerAddresses } from "@/features/addresses/repository";
import { isLocale } from "@/lib/i18n";
import { PAY_FULL_COLUMNS, payFullOffer, payFullSettings } from "@/features/promotions/pay-full";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseEnvironment } from "@/lib/supabase/config";
import Link from "next/link";

export default async function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams?: Promise<{ discount?: string; buy?: string }>;
}) {
  const [{ locale }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams ? searchParams : Promise.resolve({ discount: undefined, buy: undefined }),
  ]);
  if (!isLocale(locale)) notFound();
  if (!hasSupabaseEnvironment()) return <main className="page-shell min-h-[60vh] py-16"><p className="eyebrow text-[var(--brand-700)]">SCRUB VIBE / CHECKOUT</p><h1 className="font-serif mt-4 text-4xl">{locale === "ar" ? "الدفع غير متاح حالياً" : "Checkout is temporarily unavailable"}</h1><p role="status" className="mt-6 max-w-lg text-[var(--text-muted)]">{locale === "ar" ? "لم يتم إرسال أي طلب. ما زالت اختياراتك محفوظة في حقيبتك. تواصل معنا للمساعدة أو حاول لاحقاً." : "No order has been placed. Your selections are still saved in your bag. Contact us for help or try again later."}</p><Link href={`/${locale}/cart`} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xs bg-[var(--brand-950)] px-8 text-sm font-bold text-white transition hover:bg-[var(--brand-700)] mt-8">{locale === "ar" ? "العودة للحقيبة" : "Back to bag"}</Link></main>;
  const supabase = await createClient();

  const initialDiscountCode = resolvedSearchParams?.discount?.trim() ?? null;

  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub ?? null;

  const [productsResult, shippingResult, savedAddresses, profileResult, shopResult] = await Promise.all([
    supabase
      .from("products")
      .select("id, cod_deposit_minor")
      .eq("status", "active"),
    getShippingLocations(supabase).catch((error) => {
      console.error("[checkout] Shipping locations could not be loaded", error);
      return [];
    }),
    userId ? getCustomerAddresses(supabase, userId) : Promise.resolve([]),
    userId
      ? supabase
          .from("profiles")
          .select("full_name, email")
          .eq("id", userId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("shop_settings")
      .select(`made_to_order, make_days_min, make_days_max, cod_without_deposit, ${PAY_FULL_COLUMNS}`)
      .maybeSingle(),
  ]);
  const { data: products, error: productsError } = productsResult;
  const codDeposits = productsError
    ? null
    : Object.fromEntries(
        (products ?? []).map((product) => [
          String(product.id),
          product.cod_deposit_minor,
        ]),
      );

  return (
    <CheckoutForm
      locale={locale}
      express={resolvedSearchParams.buy === "now"}
      shippingLocations={shippingResult}
      savedAddresses={savedAddresses}
      isAuthenticated={Boolean(userId)}
      customerProfile={profileResult.data ?? null}
      initialDiscountCode={initialDiscountCode}
      payFull={shopResult.data ? payFullOffer(payFullSettings(shopResult.data)) : null}
      payments={{
        paymob: hasPaymobConfiguration(),
        vodafoneNumber: process.env.NEXT_PUBLIC_VODAFONE_CASH_NUMBER ?? null,
        instapayAddress: process.env.NEXT_PUBLIC_INSTAPAY_ADDRESS ?? null,
      }}
      codDeposits={codDeposits}
      codWithoutDeposit={shopResult.data?.cod_without_deposit ?? false}
      otpEnabled={isCheckoutPhoneOtpEnabled()}
      madeToOrder={
        shopResult.data?.made_to_order
          ? { minDays: shopResult.data.make_days_min, maxDays: shopResult.data.make_days_max }
          : null
      }
    />
  );
}

