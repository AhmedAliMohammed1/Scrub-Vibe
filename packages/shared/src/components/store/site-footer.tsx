import Link from "next/link";
import type { Route } from "next";
import { Instagram, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import type { SupportTopic } from "@/features/support/content";
import { adminUrl } from "@/lib/application-urls";
import type { Locale } from "@/lib/i18n";
import type { ViewerAccess } from "@/server/auth/roles";

const helpLinks = [
  ["contact", "Contact us", "تواصل معنا"],
  ["sizing", "Sizing help", "مساعدة المقاسات"],
  ["shipping", "Delivery & payment", "التوصيل والدفع"],
  ["returns", "Returns & exchanges", "الاسترجاع والاستبدال"],
  ["faq", "FAQ", "أسئلة شائعة"],
  ["privacy", "Privacy", "الخصوصية"],
  ["terms", "Terms", "الشروط"],
] as const satisfies readonly (readonly [SupportTopic, string, string])[];

export function SiteFooter({
  locale,
  viewer,
}: {
  locale: Locale;
  viewer: ViewerAccess;
}) {
  const ar = locale === "ar";

  return (
    <footer className="has-tabbar border-t border-[var(--border-subtle)] bg-[#073b36] text-white">
      <div className="page-shell grid grid-cols-2 gap-x-4 gap-y-8 py-10 lg:grid-cols-[1.3fr_0.7fr_0.7fr_0.9fr] lg:gap-10 md:py-16">
        {/* Brand Column */}
        <div className="col-span-2 lg:col-span-1">
          <Link
            href={`/${locale}`}
            className="inline-flex min-h-11 items-center text-2xl font-black tracking-[-.04em]"
            aria-label={ar ? "سكراب فايب الرئيسية" : "Scrub Vibe home"}
            dir="ltr"
          >
            SCRUB <span className="font-light text-[#81c5b8]">VIBE</span>
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/75">
            {ar
              ? "ملابس وأردية طبية عالية الجودة، مصنوعة في مصنعنا بمصر خصيصاً للأطباء وطواقم الرعاية الصحية لتوفير الراحة والثقة والتحمل في أصعب الشيفتات."
              : "Egyptian-manufactured medical scrubs and apparel, precision-tailored in our factory for healthcare practitioners demanding comfort, durability, and dignity on every shift."}
          </p>
          <div className="mt-6 flex items-center gap-2 text-xs font-semibold text-[#81c5b8]">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>
              {ar
                ? "صناعة مصرية ١٠٠٪ · استبدال واسترجاع سهل"
                : "100% Made in Egypt · Guaranteed Fit & Simple Exchange"}
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav aria-label={ar ? "روابط المتجر" : "Shop links"}>
          <p className="eyebrow text-[#81c5b8]">
            {ar ? "تسوق المتجر" : "Shop"}
          </p>
          <div className="mt-2 grid text-sm text-white/75">
            <Link
              href={`/${locale}/shop?category=women`}
              className="flex min-h-11 items-center transition-colors hover:text-white"
            >
              {ar ? "سكراب حريمي" : "Female scrubs"}
            </Link>
            <Link
              href={`/${locale}/shop?category=men`}
              className="flex min-h-11 items-center transition-colors hover:text-white"
            >
              {ar ? "سكراب رجالي" : "Male scrubs"}
            </Link>
            <Link
              href={`/${locale}/shop?q=lab+coat`}
              className="flex min-h-11 items-center transition-colors hover:text-white"
            >
              {ar ? "بالطو طبي ولاب كوت" : "Lab coats"}
            </Link>
            <Link
              href={`/${locale}/shop?sale=1`}
              className="flex min-h-11 items-center text-[#81c5b8] transition-colors hover:text-white"
            >
              {ar ? "العروض الخاصة" : "Special offers"}
            </Link>
            <Link
              href={`/${locale}/account`}
              className="flex min-h-11 items-center transition-colors hover:text-white"
            >
              {viewer.isAuthenticated
                ? ar
                  ? "حسابي"
                  : "My account"
                : ar
                  ? "تسجيل الدخول"
                  : "Sign in"}
            </Link>
            <Link
              href={`/${locale}/track` as Route}
              className="flex min-h-11 items-center transition-colors hover:text-white"
            >
              {ar ? "تتبع الطلبات" : "Track an order"}
            </Link>
            {viewer.canAccessAdmin && (
              <a
                href={adminUrl(locale)}
                className="flex min-h-11 items-center font-medium text-[#81c5b8] transition-colors hover:text-white"
              >
                {ar ? "لوحة إدارة المتجر (Admin)" : "Store Admin Dashboard"}
              </a>
            )}
          </div>
        </nav>

        {/* Help Links */}
        <nav aria-label={ar ? "روابط المساعدة" : "Help links"}>
          <p className="eyebrow text-[#81c5b8]">{ar ? "المساعدة" : "Help"}</p>
          <div className="mt-2 grid text-sm text-white/75">
            {helpLinks.map(([topic, en, arabic]) => (
              <Link
                key={topic}
                href={`/${locale}/help/${topic}` as Route}
                className="flex min-h-11 items-center transition-colors hover:text-white"
              >
                {ar ? arabic : en}
              </Link>
            ))}
          </div>
        </nav>

        {/* Contact & Support */}
        <div className="col-span-2 lg:col-span-1">
          <p className="eyebrow text-[#81c5b8]">
            {ar ? "خدمة العملاء والتواصل" : "Support"}
          </p>
          <div className="mt-4 grid gap-3 text-sm text-white/75">
            <a
              href="tel:01096733209"
              className="flex min-h-11 items-center gap-3 transition-colors hover:text-white"
            >
              <Phone
                size={16}
                className="shrink-0 text-[#81c5b8]"
                aria-hidden="true"
              />
              <span>01096733209</span>
            </a>
            <a
              href="mailto:scrubvibe30@gmail.com"
              className="flex min-h-11 items-center gap-3 transition-colors hover:text-white"
            >
              <Mail
                size={16}
                className="shrink-0 text-[#81c5b8]"
                aria-hidden="true"
              />
              <span>scrubvibe30@gmail.com</span>
            </a>
            <a
              href="https://www.instagram.com/scrubvibe_egy/"
              target="_blank"
              rel="noreferrer"
              className="flex min-h-11 items-center gap-3 transition-colors hover:text-white"
            >
              <Instagram
                size={16}
                className="shrink-0 text-[#81c5b8]"
                aria-hidden="true"
              />
              <span>@scrubvibe_egy</span>
            </a>
            <div className="flex items-center gap-3 text-xs text-white/60">
              <MapPin
                size={16}
                className="shrink-0 text-[#81c5b8]"
                aria-hidden="true"
              />
              <span>
                {ar
                  ? "توصيل لجميع محافظات مصر الـ ٢٧"
                  : "Door-to-door delivery across all 27 Egypt governorates"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-white/10 bg-[#052824]">
        <div className="page-shell flex flex-col gap-3 py-5 text-xs text-white/60 sm:flex-row sm:items-center sm:justify-between">
          <span>© 2026 SCRUB VIBE EGYPT · ALL RIGHTS RESERVED</span>
          <span>
            {ar
              ? "صُنع في مصر · مصمم لراحة الأطباء والكوادر الطبية"
              : "Made in Egypt · Designed for Healthcare Professionals"}
          </span>
        </div>
      </div>
    </footer>
  );
}
