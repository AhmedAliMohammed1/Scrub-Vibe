"use client";

import { useEffect, useRef, useState } from "react";
import { useDialogFocus } from "@/components/ui/use-dialog-focus";
import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import {
  ChevronRight,
  CircleHelp,
  Heart,
  Home,
  LayoutGrid,
  Instagram,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Search,
  Shield,
  ShoppingBag,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import { copy, type Locale } from "@/lib/i18n";
import { adminUrl } from "@/lib/application-urls";
import { useShop } from "./cart-provider";
import { LocaleSwitch } from "./locale-switch";
import { trackStoreEvent } from "@/lib/analytics";
import { signOutAction } from "@/features/auth/actions";
import type { ViewerAccess } from "@/server/auth/roles";

export function Header({
  locale,
  viewer,
}: {
  locale: Locale;
  viewer: ViewerAccess;
}) {
  const pathname = usePathname();
  const t = copy[locale];
  const { cart, wishlist } = useShop();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const other = locale === "en" ? "ar" : "en";
  const ar = locale === "ar";

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setMobileNavOpen(false);
  }

  const drawerRef = useRef<HTMLElement>(null);
  useDialogFocus(drawerRef, mobileNavOpen);

  // Lock body scroll and handle Escape key
  useEffect(() => {
    if (!mobileNavOpen) return;
    const originalStyle = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalStyle;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileNavOpen]);

  const labels = ar
    ? {
        menu: "فتح القائمة الرئيسية",
        close: "إغلاق القائمة",
        home: "الصفحة الرئيسية لسكراب فايب",
        search: "بحث في المتجر",
        account: "حسابي والطلبات",
        signIn: "تسجيل الدخول",
        signOut: "تسجيل الخروج",
        admin: "لوحة الإدارة",
        wishlist: `قائمة الأمنيات: ${wishlist.length}`,
        cart: `حقيبة التسوق: ${cart}`,
        categories: "الأقسام",
        support: "المساعدة والتواصل",
        whatsapp: "محادثة عبر واتساب",
        track: "تتبع طلبك",
        help: "المساعدة",
      }
    : {
        menu: "Open navigation menu",
        close: "Close menu",
        home: "Scrub Vibe home",
        search: "Search catalog",
        account: "My account",
        signIn: "Sign In",
        signOut: "Sign Out",
        admin: "Admin Dashboard",
        wishlist: `Wishlist (${wishlist.length})`,
        cart: `Bag (${cart})`,
        categories: "Collections",
        support: "Help & Inquiries",
        whatsapp: "Chat on WhatsApp",
        track: "Track order",
        help: "Help",
      };

  const navLinks = [
    { label: t.nav[0], href: `/${locale}/shop?category=new` },
    { label: t.nav[1], href: `/${locale}/shop?category=women` },
    { label: t.nav[2], href: `/${locale}/shop?category=men` },
    { label: t.nav[3], href: `/${locale}/shop?q=lab+coat` },
    { label: t.nav[6], href: `/${locale}/shop?sale=1` },
  ];

  // Product, bag and checkout pages show their own bottom action instead.
  const showTabBar = !/\/(products|cart|checkout)(\/|$)/.test(pathname);
  const tabs = [
    { label: ar ? "الرئيسية" : "Home", href: `/${locale}`, Icon: Home, count: 0 },
    { label: ar ? "المتجر" : "Shop", href: `/${locale}/shop`, Icon: LayoutGrid, count: 0 },
    { label: ar ? "المفضلة" : "Saved", href: `/${locale}/wishlist`, Icon: Heart, count: wishlist.length },
    { label: ar ? "الحقيبة" : "Bag", href: `/${locale}/cart`, Icon: ShoppingBag, count: cart },
    { label: ar ? "حسابي" : "Account", href: `/${locale}/account`, Icon: UserRound, count: 0 },
  ];

  const iconButton =
    "relative size-11 place-items-center rounded-full text-[var(--text-strong)] transition-colors hover:bg-[var(--brand-surface)]";

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-1 px-2 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className={`grid xl:hidden ${iconButton}`}
            aria-label={labels.menu}
            aria-expanded={mobileNavOpen}
          >
            <Menu size={22} strokeWidth={1.8} aria-hidden="true" />
          </button>

          <Link
            href={`/${locale}`}
            className="inline-flex min-h-11 items-center whitespace-nowrap ps-1 text-lg font-black tracking-[-.04em] sm:text-xl"
            aria-label={labels.home}
            dir="ltr"
          >
            <span className="text-[var(--brand-950)]">SCRUB</span>
            <span className="ms-1.5 font-light text-[var(--brand-700)]">VIBE</span>
          </Link>

          <nav className="ms-6 hidden items-center gap-1 xl:flex" aria-label="Primary navigation">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href as Route}
                className="flex min-h-11 items-center rounded-full px-3.5 text-sm font-semibold text-[var(--text-strong)] transition-colors hover:bg-[var(--brand-surface)] hover:text-[var(--brand-950)]"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="ms-auto flex items-center gap-0.5 sm:gap-1">
            <Link
              href={`/${locale}/track` as Route}
              className="me-2 hidden min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--brand-950)] 2xl:flex"
            >
              <Truck size={17} aria-hidden="true" />
              {labels.track}
            </Link>

            <Link href={`/${locale}/shop#catalog-search`} className={`grid ${iconButton}`} aria-label={labels.search}>
              <Search size={20} strokeWidth={1.8} aria-hidden="true" />
            </Link>

            <Link
              href={`/${locale}/account` as Route}
              className="hidden min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[var(--text-strong)] hover:bg-[var(--brand-surface)] lg:flex"
              aria-label={viewer.isAuthenticated ? labels.account : labels.signIn}
              title={viewer.isAuthenticated ? labels.account : labels.signIn}
            >
              <UserRound size={19} strokeWidth={1.8} aria-hidden="true" />
              <span className="hidden xl:inline">
                {viewer.isAuthenticated ? labels.account : labels.signIn}
              </span>
            </Link>

            {viewer.isAuthenticated && (
              <form action={signOutAction} className="hidden lg:block">
                <input type="hidden" name="locale" value={locale} />
                <button type="submit" className={`grid ${iconButton}`} aria-label={labels.signOut} title={labels.signOut}>
                  <LogOut size={18} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </form>
            )}

            {viewer.canAccessAdmin && (
              <a
                href={adminUrl(locale)}
                className="hidden min-h-11 items-center gap-1.5 rounded-full bg-[var(--brand-950)] px-4 text-sm font-semibold text-white hover:bg-[var(--brand-700)] lg:flex"
                title={labels.admin}
              >
                <LayoutDashboard size={16} strokeWidth={2} aria-hidden="true" />
                <span className="hidden 2xl:inline">{labels.admin}</span>
                <span className="2xl:hidden">{ar ? "الإدارة" : "Admin"}</span>
              </a>
            )}

            <Link href={`/${locale}/wishlist`} className={`hidden sm:grid ${iconButton}`} aria-label={labels.wishlist}>
              <Heart size={20} strokeWidth={1.8} aria-hidden="true" />
              {wishlist.length > 0 && <span className="counter">{wishlist.length}</span>}
            </Link>

            <Link href={`/${locale}/cart`} className={`grid ${iconButton}`} aria-label={labels.cart}>
              <ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />
              {cart > 0 && <span className="counter">{cart}</span>}
            </Link>

            <LocaleSwitch
              locale={locale}
              className="ms-1 hidden min-h-11 items-center rounded-full border border-[var(--border-subtle)] px-3.5 text-sm font-semibold text-[var(--text-strong)] hover:border-[var(--brand-700)] lg:flex"
            >
              {other === "ar" ? "العربية" : "EN"}
            </LocaleSwitch>
          </div>
        </div>
      </header>

      {showTabBar && (
        <nav
          aria-label={ar ? "التنقل السريع" : "Quick navigation"}
          className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border-subtle)] bg-white/85 pt-1 backdrop-blur-xl lg:hidden"
        >
          {tabs.map(({ label, href, Icon, count }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href as Route}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-13 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                  active ? "text-[var(--brand-700)]" : "text-[var(--text-muted)]"
                }`}
              >
                <span className="relative">
                  <Icon size={21} strokeWidth={active ? 2.2 : 1.7} aria-hidden="true" />
                  {count > 0 && <span className="counter">{count}</span>}
                </span>
                {label}
              </Link>
            );
          })}
        </nav>
      )}

      {/* Mobile Drawer Overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs transition-opacity xl:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile Drawer Content */}
      <aside
        ref={drawerRef}
        className={`fixed inset-y-0 start-0 z-50 flex w-[85%] max-w-sm flex-col bg-white shadow-2xl transition-transform duration-300 ease-out xl:hidden ${
          mobileNavOpen
            ? "translate-x-0"
            : ar
              ? "translate-x-full"
              : "-translate-x-full"
        }`}
        role="dialog"
        aria-modal="true"
        aria-label={ar ? "القائمة" : "Mobile navigation"}
        aria-hidden={!mobileNavOpen}
        inert={!mobileNavOpen}
      >
        {/* Drawer Header */}
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-5">
          <Link
            href={`/${locale}`}
            onClick={() => setMobileNavOpen(false)}
            className="inline-flex min-h-11 items-center text-lg font-black tracking-[-.04em]"
            dir="ltr"
          >
            <span className="text-[#073b36]">SCRUB</span>
            <span className="ms-1.5 font-light text-[#0e7468]">VIBE</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="grid size-11 place-items-center rounded-sm hover:bg-black/5"
            aria-label={labels.close}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {/* Drawer Links */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {/* Account access */}
          <div className="mb-6 space-y-2.5 border-b border-[var(--border-subtle)] pb-5">
            <Link
              href={`/${locale}/account` as Route}
              onClick={() => setMobileNavOpen(false)}
              className="flex items-center justify-between rounded-xs border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3 transition-colors hover:border-[#0e7468]"
            >
              <div className="flex items-center gap-3">
                <div className="grid size-9 place-items-center rounded-xs bg-[#073b36] text-white">
                  <UserRound size={17} strokeWidth={2} />
                </div>
                <div>
                  <strong className="block text-xs font-bold text-[var(--text-primary)]">
                    {viewer.isAuthenticated
                      ? labels.account
                      : ar
                        ? "تسجيل الدخول / حسابي"
                        : "Sign In / My Account"}
                  </strong>
                  <span className="text-xs text-[var(--text-muted)]">
                    {ar
                      ? "متابعة الطلبات وتفاصيل الحساب"
                      : "Orders, addresses & profile"}
                  </span>
                </div>
              </div>
              <ChevronRight
                size={16}
                className="text-neutral-400 rtl:rotate-180"
              />
            </Link>

            {viewer.isAuthenticated && (
              <form action={signOutAction}>
                <input type="hidden" name="locale" value={locale} />
                <button
                  type="submit"
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-xs border border-[var(--border-subtle)] bg-white px-3 text-sm font-bold tracking-wider text-[var(--text-strong)] hover:border-[#0e7468] hover:text-[#0e7468]"
                >
                  <LogOut size={16} aria-hidden="true" />
                  {labels.signOut}
                </button>
              </form>
            )}

            {viewer.canAccessAdmin && (
              <a
                href={adminUrl(locale)}
                onClick={() => setMobileNavOpen(false)}
                className="group flex items-center justify-between rounded-xs border border-[#073b36]/25 bg-[#073b36]/5 p-3 transition-colors hover:bg-[#073b36] hover:text-white"
              >
                <div className="flex items-center gap-2.5">
                  <LayoutDashboard
                    size={16}
                    className="text-[#073b36] group-hover:text-white"
                  />
                  <span className="text-xs font-bold tracking-wider text-[#073b36] group-hover:text-white">
                    {ar ? "لوحة الإدارة والتحكم" : "Admin Dashboard"}
                  </span>
                </div>
                <span className="rounded-xs bg-[#073b36]/15 px-1.5 py-0.5 text-xs font-bold tracking-wider text-[#073b36] group-hover:bg-white group-hover:text-[#073b36]">
                  {ar ? "المشرفين" : "Staff"}
                </span>
              </a>
            )}
          </div>

          <p className="eyebrow text-[#0e7468]">{labels.categories}</p>
          <nav className="mt-4 grid gap-1">
            {t.nav.slice(0, 4).map((item, i) => (
              <Link
                key={item}
                href={
                  (i === 0
                    ? `/${locale}/shop?category=new`
                    : i === 1
                      ? `/${locale}/shop?category=women`
                      : i === 2
                        ? `/${locale}/shop?category=men`
                        : `/${locale}/shop?q=lab+coat`) as Route
                }
                onClick={() => setMobileNavOpen(false)}
                className="flex min-h-12 items-center border-b border-black/5 text-sm font-bold text-[var(--text-strong)] hover:text-[#0e7468]"
              >
                {item}
              </Link>
            ))}
            <Link
              href={`/${locale}/shop?sale=1` as Route}
              onClick={() => setMobileNavOpen(false)}
              className="flex min-h-12 items-center border-b border-black/5 text-sm font-bold text-[#0e7468]"
            >
              {t.nav[6]}
            </Link>
            <Link
              href={`/${locale}#quality` as Route}
              onClick={() => setMobileNavOpen(false)}
              className="flex min-h-12 items-center border-b border-black/5 text-sm font-bold text-[var(--text-strong)] hover:text-[#0e7468]"
            >
              {t.nav[5]}
            </Link>
          </nav>

          <p className="eyebrow mt-8 text-[#0e7468]">{labels.support}</p>
          <div className="mt-4 grid gap-2">
            <Link
              href={`/${locale}/track` as Route}
              onClick={() => setMobileNavOpen(false)}
              className="flex min-h-11 items-center gap-3 text-sm font-semibold text-[var(--text-strong)] hover:text-[#0e7468]"
            >
              <Truck size={17} strokeWidth={1.8} aria-hidden="true" />
              {labels.track}
            </Link>
            <Link
              href={`/${locale}/account/returns` as Route}
              onClick={() => setMobileNavOpen(false)}
              className="flex min-h-11 items-center gap-3 text-sm font-semibold text-[var(--text-strong)] hover:text-[#0e7468]"
            >
              <Shield size={17} strokeWidth={1.8} aria-hidden="true" />
              {ar ? "الاسترجاع والاستبدال" : "Returns & Exchanges"}
            </Link>
            <Link
              href={`/${locale}/help/contact` as Route}
              onClick={() => setMobileNavOpen(false)}
              className="flex min-h-11 items-center gap-3 text-sm font-semibold text-[var(--text-strong)] hover:text-[#0e7468]"
            >
              <CircleHelp size={17} strokeWidth={1.8} aria-hidden="true" />
              {labels.help}
            </Link>
            <Link
              href={`/${locale}/shop#catalog-search` as Route}
              onClick={() => setMobileNavOpen(false)}
              className="flex min-h-11 items-center gap-3 text-sm font-semibold text-[var(--text-strong)] hover:text-[#0e7468]"
            >
              <Search size={17} strokeWidth={1.8} aria-hidden="true" />
              {labels.search}
            </Link>
            <a
              href="https://wa.me/201096733209"
              target="_blank"
              rel="noreferrer"
              className="flex min-h-11 items-center gap-3 text-sm font-semibold text-[#073b36] hover:text-[#0e7468]"
            >
              <MessageCircle size={17} strokeWidth={1.8} aria-hidden="true" />
              {labels.whatsapp}
            </a>
            <a
              href="https://www.instagram.com/scrubvibe_egy/"
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                trackStoreEvent("instagram_click");
                setMobileNavOpen(false);
              }}
              className="flex min-h-11 items-center gap-3 text-sm font-semibold text-[var(--text-strong)] hover:text-[#0e7468]"
            >
              <Instagram size={17} strokeWidth={1.8} aria-hidden="true" />
              {t.nav[4]}
            </a>
          </div>
        </div>

        {/* Drawer Footer with Language Selector */}
        <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-5">
          <LocaleSwitch
            locale={locale}
            className="flex min-h-12 w-full items-center justify-center rounded-xs border border-[var(--border-subtle)] bg-white text-sm font-bold text-[var(--text-strong)] hover:border-[#0e7468]"
          >
            {other === "ar" ? "تغيير إلى اللغة العربية" : "Switch to English"}
          </LocaleSwitch>
        </div>
      </aside>
    </>
  );
}
