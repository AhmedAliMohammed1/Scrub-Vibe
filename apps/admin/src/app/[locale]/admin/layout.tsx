import type { Route } from "next";
import Link from "next/link";
import {
  BadgePercent,
  FolderTree,
  ImageIcon,
  LayoutDashboard,
  MessageSquareText,
  Package,
  Ruler,
  Scissors,
  ShoppingBag,
  ShieldCheck,
  TrendingUp,
  Truck,
  Wallet,
} from "lucide-react";
import { notFound } from "next/navigation";
import { storefrontUrl } from "@/lib/application-urls";
import { requireRoles } from "@/server/auth/roles";
import { isLocale } from "@/lib/i18n";
import { signOutAction } from "@/features/auth/actions";
import { canManageUserRoles } from "@/server/auth/policy";
import { AdminLanguageSwitch, AdminMobileNav, AdminNav } from "@/features/admin/admin-nav";

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { roles } = await requireRoles(["support", "warehouse", "content_editor", "product_manager", "analyst", "admin", "super_admin"]);
  const elevated = roles.includes("admin") || roles.includes("super_admin");
  const ar = locale === "ar";
  // [icon, label, path, everyday screen, roles besides admins that may open it]
  const screens = ([
    [LayoutDashboard, ar ? "الرئيسية" : "Home", "", true, []],
    [ShoppingBag, ar ? "الطلبات" : "Orders", "/orders", true, ["support", "warehouse"]],
    [Scissors, ar ? "الورشة" : "Workshop", "/workshop", true, ["support", "warehouse"]],
    [Wallet, ar ? "الحسابات" : "Money", "/money", true, []],
    // First under "More": the phone bar has room for five.
    [Package, ar ? "المنتجات" : "Products", "/products", false, ["product_manager"]],
    [ImageIcon, ar ? "الواجهة" : "Shop page", "/banners", false, []],
    [MessageSquareText, ar ? "التقييمات" : "Reviews", "/reviews", false, ["content_editor", "product_manager"]],
    [TrendingUp, ar ? "المرتجعات والعروض" : "Returns & offers", "/commercial", false, "all"],
    [BadgePercent, ar ? "أكواد الخصم" : "Discounts", "/discounts", false, []],
    [Truck, ar ? "أسعار التوصيل" : "Delivery prices", "/shipping", false, []],
    [FolderTree, ar ? "الأقسام" : "Categories", "/categories", false, ["product_manager"]],
    [Ruler, ar ? "جدول المقاسات" : "Size guide", "/sizes", false, []],
    ...(canManageUserRoles(roles) ? [[ShieldCheck, ar ? "صلاحيات الفريق" : "Team access", "/users", false, []] as const] : []),
  ] as const).filter(([, , , , allowed]) => elevated || allowed === "all" || roles.some((role) => (allowed as readonly string[]).includes(role)));
  const toItem = ([Icon, label, path]: (typeof screens)[number]) => ({
    href: `/${locale}/admin${path}`,
    label,
    icon: <Icon size={18} aria-hidden="true" />,
  });
  const everyday = screens.filter((screen) => screen[3]).map(toItem);
  const others = screens.filter((screen) => !screen[3]).map(toItem);
  // Staff without the everyday screens see their own ones directly.
  const main = everyday.length ? everyday : others;
  const more = everyday.length ? others : [];
  const moreLabel = ar ? "المزيد" : "More";
  const home = `/${locale}/admin${elevated ? "" : "/commercial"}` as Route;
  const brand = (
    <Link href={home} dir="ltr" className="flex min-h-11 shrink-0 items-center text-base font-black tracking-[-.04em]">
      SCRUB <span className="ms-1 font-light text-[#81c5b8]">VIBE</span>
    </Link>
  );

  return (
    <div className="admin-shell min-h-screen bg-[var(--surface-canvas)] lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="hidden bg-[#052c28] text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:gap-3 lg:p-3">
        <div className="px-3">{brand}</div>
        <AdminNav main={main} more={more} moreLabel={moreLabel} label={ar ? "تنقل لوحة الإدارة" : "Admin navigation"} />
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-40 bg-[#052c28] text-white lg:border-b lg:border-[var(--border-subtle)] lg:bg-white lg:text-[var(--text-strong)]">
          <div className="flex min-h-14 items-center gap-1 px-3 sm:gap-2 sm:px-4 lg:px-8">
            <div className="lg:hidden">{brand}</div>
            <div className="ms-auto">
              <AdminLanguageSwitch locale={locale} />
            </div>
            <Link
              href={storefrontUrl(locale) as Route}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full px-2 text-sm font-semibold hover:underline sm:px-3"
            >
              {ar ? "عرض المتجر" : "View store"}
            </Link>
            <form action={signOutAction} className="shrink-0">
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className="min-h-11 rounded-full px-2 text-sm font-semibold opacity-85 hover:opacity-100 sm:px-3">
                {ar ? "خروج" : "Sign out"}
              </button>
            </form>
          </div>
        </header>
        <div className="pb-20 lg:pb-0">{children}</div>
        <AdminMobileNav main={main} more={more} moreLabel={moreLabel} label={ar ? "تنقل لوحة الإدارة للموبايل" : "Admin mobile navigation"} />
      </div>
    </div>
  );
}
