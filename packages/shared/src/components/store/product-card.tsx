"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Check, Flame, Heart, Plus, Star, X } from "lucide-react";
import type { Product } from "@/features/catalog/types";
import { discountPercent, formatMoney } from "@/lib/money";
import type { Locale } from "@/lib/i18n";
import { useShop } from "./cart-provider";
import { SleevePicker } from "./sleeve-picker";
import { defaultSleeve, withSleeve, type Sleeve } from "@/features/catalog/sleeves";

export function ProductCard({
  product: item,
  locale,
  priority = false,
  bestSeller = false,
}: {
  product: Product;
  locale: Locale;
  priority?: boolean;
  bestSeller?: boolean;
}) {
  const { addToCart, toggleWishlist, wishlist } = useShop();
  const [added, setAdded] = useState(false);
  const [pickingSize, setPickingSize] = useState(false);
  const [sleeve, setSleeve] = useState<Sleeve | undefined>(() => defaultSleeve(item));
  // Colours and sizes of the sleeve length picked in the quick-add sheet.
  const product = withSleeve(item, sleeve);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quickButtonRef = useRef<HTMLButtonElement>(null);
  const wished = wishlist.includes(product.id);
  const discount = discountPercent(product.price, product.compareAt);
  const ar = locale === "ar";
  const [selectedColourCode, setSelectedColourCode] = useState<string | null>(
    null,
  );
  const selectedColour = product.colors.find(
    (colour) => colour.code === selectedColourCode,
  );
  // Until a swatch is chosen, quick add uses the first colour in stock.
  const quickColour = selectedColour
    ? selectedColour.inStock
      ? selectedColour
      : undefined
    : product.colors.find((colour) => colour.inStock);
  const cardImage =
    (selectedColour &&
      product.images?.find(
        (image) =>
          image.colourCode?.toLowerCase() === selectedColour.code.toLowerCase(),
      )) ||
    product.image;
  const productHref = `/${locale}/products/${product.slug}${
    selectedColour ? `?colour=${encodeURIComponent(selectedColour.code)}` : ""
  }`;

  useEffect(
    () => () => {
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    },
    [],
  );

  // The picker's buttons unmount on close, so focus goes back to the "+" first.
  const closePicker = () => {
    quickButtonRef.current?.focus();
    setPickingSize(false);
  };

  const add = (size?: string) => {
    addToCart(product, { colourCode: quickColour?.code, sleeve, ...(size && { size }) });
    closePicker();
    setAdded(true);
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    feedbackTimer.current = setTimeout(() => setAdded(false), 1800);
  };

  // Ask whenever there is more than one size or sleeve length to choose from.
  const twoLengths = (product.sleeves?.length ?? 0) > 1;
  const handleQuickAdd = () => {
    const sizes = quickColour?.sizes ?? [];
    if (sizes.length > 1 || twoLengths) setPickingSize(true);
    else add(sizes[0]);
  };

  const quickAddLabel = ar ? "إضافة سريعة" : "Quick add";
  const addedLabel = ar ? "تمت الإضافة للحقيبة" : "Added to bag";

  return (
    <article className="group flex min-w-0 flex-col">
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-3xl bg-[#ebe9e4]">
        <Link href={productHref} tabIndex={-1} className="relative block size-full">
          <Image
            src={cardImage.src}
            alt={cardImage.alt[locale]}
            fill
            preload={priority}
            sizes="(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw"
            className="object-cover transition duration-500 ease-out group-hover:scale-[1.03]"
          />
        </Link>

        {/* A full-width strip, so the words are never cut on a two-column phone. */}
        {bestSeller && (
          <p className="pointer-events-none absolute inset-x-0 top-0 flex h-8 items-center justify-center gap-1.5 bg-[var(--brand-950)] text-xs font-bold text-white">
            <Flame size={14} fill="currentColor" className="shrink-0 text-[#ffb454]" aria-hidden="true" />
            {ar ? "الأكثر مبيعاً" : "Best seller"}
          </p>
        )}

        <div className={`pointer-events-none absolute start-2 flex flex-col items-start gap-1 ${bestSeller ? "top-10" : "top-2"}`}>
          {product.badge === "sale" && discount ? (
            <span className="rounded-full bg-[var(--accent-warm)] px-2.5 py-1 text-xs font-bold text-white">
              <bdi>-{discount}%</bdi>
            </span>
          ) : product.badge === "low" ? (
            <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-[var(--accent-warm)]">
              {ar ? "كمية محدودة" : "Low stock"}
            </span>
          ) : product.badge === "new" && !bestSeller ? (
            <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-[var(--brand-950)]">
              {ar ? "جديد" : "New"}
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          className={`absolute end-2 grid size-11 place-items-center rounded-full bg-white/95 transition hover:scale-105 ${bestSeller ? "top-10" : "top-2"} ${
            wished ? "text-[var(--accent-warm)]" : "text-[var(--text-strong)]"
          }`}
          aria-label={
            wished
              ? ar
                ? "إزالة من قائمة الأمنيات"
                : "Remove from wishlist"
              : ar
                ? "إضافة إلى قائمة الأمنيات"
                : "Add to wishlist"
          }
        >
          <Heart size={19} strokeWidth={1.8} fill={wished ? "currentColor" : "none"} aria-hidden="true" />
        </button>

        <button
          ref={quickButtonRef}
          type="button"
          onClick={handleQuickAdd}
          disabled={!quickColour}
          aria-label={added ? addedLabel : quickAddLabel}
          aria-expanded={pickingSize}
          className={`absolute bottom-2 end-2 flex size-11 items-center justify-center gap-2 rounded-full shadow-[var(--shadow-float)] transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 lg:w-auto lg:min-w-11 lg:px-3 ${
            added
              ? "bg-[var(--status-success)] text-white"
              : "bg-[var(--brand-950)] text-white hover:bg-[var(--brand-700)]"
          }`}
        >
          {added ? <Check size={20} strokeWidth={2.5} aria-hidden="true" /> : <Plus size={20} aria-hidden="true" />}
          <span className="hidden text-sm font-semibold lg:inline" aria-hidden="true">
            {added ? addedLabel : quickAddLabel}
          </span>
        </button>

        {pickingSize && quickColour && (
          <div
            role="group"
            aria-label={ar ? "اختر المقاس" : "Choose a size"}
            onKeyDown={(event) => event.key === "Escape" && closePicker()}
            className="absolute inset-x-0 bottom-0 z-10 flex max-h-full flex-col rounded-t-xl bg-white p-2.5 shadow-[var(--shadow-float)]"
          >
            <div className="flex items-center justify-between ps-1">
              <p className="text-sm font-bold">{ar ? "اختر المقاس" : "Choose a size"}</p>
              <button
                type="button"
                onClick={closePicker}
                className="grid size-11 place-items-center rounded-full text-[var(--text-muted)] hover:bg-[var(--brand-surface)]"
                aria-label={ar ? "إغلاق" : "Close"}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 overflow-y-auto">
            {twoLengths && (
              <div className="mb-2">
                <SleevePicker tight autoFocus sleeves={product.sleeves!} value={sleeve} onChange={setSleeve} locale={locale} />
              </div>
            )}
            <div className="grid grid-cols-3 gap-1.5">
              {quickColour.sizes.map((size, index) => (
                <button
                  key={size}
                  type="button"
                  autoFocus={!twoLengths && index === 0}
                  onClick={() => add(size)}
                  className="min-h-11 rounded-xs border border-[var(--border-subtle)] text-sm font-bold hover:border-[var(--brand-950)] hover:bg-[var(--brand-950)] hover:text-white"
                >
                  <bdi>{size}</bdi>
                </button>
              ))}
            </div>
            </div>
          </div>
        )}
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {added
            ? ar
              ? `تمت إضافة ${product.title.ar} إلى الحقيبة`
              : `${product.title.en} added to bag`
            : ""}
        </span>
      </div>

      <div className="flex flex-col gap-1 pt-3">
        <Link
          href={productHref}
          className="line-clamp-2 text-sm font-semibold leading-snug text-[var(--text-strong)] hover:text-[var(--brand-700)] sm:text-base"
        >
          {product.title[locale]}
        </Link>

        <div className="flex flex-wrap items-baseline gap-x-2">
          <strong className="text-base font-extrabold text-[var(--text-strong)]">
            {formatMoney(product.price, locale)}
          </strong>
          {product.compareAt && (
            <span className="text-sm text-[var(--text-muted)] line-through">
              {formatMoney(product.compareAt, locale)}
            </span>
          )}
        </div>

        {product.rating && product.rating.count > 0 && (
          <Link
            href={`${productHref}#reviews`}
            aria-label={
              ar
                ? `${product.rating.average} من 5، ${product.rating.count} تقييم`
                : `${product.rating.average} out of 5, ${product.rating.count} reviews`
            }
            className="flex min-h-6 w-fit items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]"
          >
            <Star size={14} fill="currentColor" className="text-[#bd6b2c]" aria-hidden="true" />
            <span>{product.rating.average.toFixed(1)}</span>
            <span>({product.rating.count})</span>
          </Link>
        )}

        {product.availabilityPending && (
          <p className="text-xs text-[var(--text-muted)]">
            {ar ? "المقاسات والتوفر في انتظار التأكيد" : "Sizes and availability to be confirmed"}
          </p>
        )}

        <div
          role="group"
          className="flex min-h-8 flex-wrap items-center"
          aria-label={`${product.colors.length} ${ar ? "ألوان" : "colours"}`}
        >
          {product.colors.slice(0, 4).map((colour) => (
            <button
              key={colour.code}
              type="button"
              onClick={() => {
                setSelectedColourCode(colour.code);
                setPickingSize(false);
              }}
              aria-pressed={selectedColour?.code === colour.code}
              aria-label={
                colour.inStock
                  ? colour.name[locale]
                  : `${colour.name[locale]} (${ar ? "نفد المخزون" : "Out of stock"})`
              }
              title={colour.name[locale]}
              className="grid h-11 w-8 place-items-center rounded-full first:-ms-1.5"
            >
              <span
                aria-hidden="true"
                className={`size-4 rounded-full border border-black/25 ${colour.inStock ? "" : "opacity-30"} ${
                  selectedColour?.code === colour.code ? "ring-2 ring-[var(--brand-700)] ring-offset-2" : ""
                }`}
                style={{ backgroundColor: colour.swatch }}
              />
            </button>
          ))}
          {product.colors.length > 4 && (
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              <bdi>+{product.colors.length - 4}</bdi>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
