"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { BellRing, Check, ChevronLeft, ChevronRight, Heart, Ruler, Scissors, ShoppingBag } from "lucide-react";
import type { Product } from "@/features/catalog/types";
import type { Locale } from "@/lib/i18n";
import type { ProductSizeChart, SizeCategory } from "@/features/catalog/size-guide-types";
import { chartFor, DEFAULT_SIZE_CHARTS, recommendSize, rowsForProduct, sizeLabelFor } from "@/features/catalog/size-guide";
import { useSavedFit } from "@/features/catalog/fit-profile";
import { say } from "./size-guide-text";
import { Button } from "@/components/ui/button";
import { useShop } from "./cart-provider";
import { BuyNowLink } from "./buy-now-link";
import { SleevePicker } from "./sleeve-picker";
import { defaultSleeve, isSleeve, sleeveName, withSleeve } from "@/features/catalog/sleeves";
import dynamic from "next/dynamic";
import { trackProductInteraction } from "@/lib/analytics";
import { formatMoney } from "@/lib/money";

// The dialogs are only needed after a tap, so they stay out of the first load.
const SizeGuideDialog = dynamic(() => import("./size-guide-dialog").then((m) => m.SizeGuideDialog));
const StockNotifyDialog = dynamic(() => import("./stock-notify-dialog").then((m) => m.StockNotifyDialog));

export function AddProduct({
  product: item,
  locale,
  sizeChart = { ...DEFAULT_SIZE_CHARTS, product: null },
  selectedColourCode: controlledColourCode,
  onSelectColourCode,
  initialSize,
  initialSleeve,
}: {
  product: Product;
  locale: Locale;
  sizeChart?: ProductSizeChart;
  selectedColourCode?: string;
  onSelectColourCode?: (code: string) => void;
  initialSize?: string;
  initialSleeve?: string;
}) {
  const [sleeve, setSleeve] = useState(() =>
    isSleeve(initialSleeve) && item.sleeves?.includes(initialSleeve) ? initialSleeve : defaultSleeve(item),
  );
  // Everything below sees only the chosen length: its sizes, pieces and stock.
  const product = useMemo(() => withSleeve(item, sleeve), [item, sleeve]);
  const initialColour =
    product.colors.find((colour) => colour.code === controlledColourCode) ?? product.colors.find((colour) => colour.inStock) ?? product.colors[0];
  const [internalColourCode, setInternalColourCode] = useState(
    initialColour?.code ?? "",
  );
  const colourCode =
    controlledColourCode !== undefined
      ? controlledColourCode
      : internalColourCode;
  const setColourCode = (code: string) => {
    setInternalColourCode(code);
    onSelectColourCode?.(code);
  };
  const selectedColour =
    product.colors.find((colour) => colour.code === colourCode) ??
    initialColour;

  // All sizes configured for this colourway (or product fallback)
  const allSizes = useMemo(() => {
    if (selectedColour) {
      const variantSizes = Object.keys(selectedColour.allVariants);
      if (variantSizes.length > 0) return variantSizes;
      const stockSizes = Object.keys(selectedColour.stockBySize);
      if (stockSizes.length > 0) return stockSizes;
      if (selectedColour.sizes.length > 0) return selectedColour.sizes;
    }
    return product.sizes;
  }, [selectedColour, product.sizes]);

  // What the shopper chose themselves, by tapping or through a link.
  // Until then the size follows their measurements.
  const [pickedSize, setPickedSize] = useState<string | null>(() =>
    initialSize && initialColour && Object.hasOwn(initialColour.allVariants, initialSize) ? initialSize : null,
  );
  const [defaultSize] = useState(
    () =>
      // A size that is ready to send first, when there is one.
      initialColour?.sizes.find((item) => (initialColour.stockBySize[item] ?? 0) > 0) ??
      initialColour?.sizes[0] ??
      (initialColour ? Object.keys(initialColour.allVariants)[0] : "") ??
      product.sizes[0] ??
      "",
  );
  const ownSize = pickedSize && allSizes.includes(pickedSize) ? pickedSize : null;
  const plainSize = ownSize ?? (allSizes.includes(defaultSize) ? defaultSize : (allSizes[0] ?? ""));
  // Measurements typed in the size guide since it opened, not yet written to the link.
  const measured = useRef(false);

  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);
  // Load the guide on first use, then keep it so typed measurements survive.
  const [guideUsed, setGuideUsed] = useState(false);
  if (isSizeGuideOpen && !guideUsed) setGuideUsed(true);
  const [isNotifyDialogOpen, setIsNotifyDialogOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const { addToCart, startBuyNow, toggleWishlist, wishlist } = useShop();
  const wished = wishlist.includes(product.id);
  const ar = locale === "ar";
  // On phones the purchase button follows the shopper once it scrolls away.
  const actionsRef = useRef<HTMLDivElement>(null);
  const [actionsVisible, setActionsVisible] = useState(true);
  useEffect(() => {
    const node = actionsRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setActionsVisible(entry.isIntersecting));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // A set further down has its own button, so this bar steps aside while it is on screen.
  const [setInView, setSetInView] = useState(false);
  useEffect(() => {
    const sets = document.querySelectorAll("[data-buy-set]");
    if (!sets.length || typeof IntersectionObserver === "undefined") return;
    const shown = new Set<Element>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) shown.add(entry.target);
        else shown.delete(entry.target);
      }
      setSetInView(shown.size > 0);
    });
    sets.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  // The size the shopper's saved measurements point to, on any product.
  const savedFit = useSavedFit();
  const category: SizeCategory = product.category === "women" || product.category === "men" ? product.category : "unisex";
  const fitAudience = category === "unisex" ? (savedFit.audience ?? "women") : category;
  const fit = product.availabilityPending ? null : recommendSize(rowsForProduct(chartFor(sizeChart, fitAudience), allSizes), savedFit, fitAudience);
  const fitSize = fit && !fit.beyondChart ? sizeLabelFor(fit.size, allSizes, plainSize) : null;
  const size = ownSize ?? fitSize ?? plainSize;
  const openSizeGuide = () => {
    setIsSizeGuideOpen(true);
    trackProductInteraction("view_size_guide", product.id);
  };
  const Chevron = ar ? ChevronLeft : ChevronRight;
  const sizeGuideButton = (
    <button
      type="button"
      onClick={openSizeGuide}
      aria-haspopup="dialog"
      className="mb-3 flex min-h-16 w-full items-center gap-3 rounded-xl border-2 border-[var(--brand-700)] bg-[var(--brand-surface)] p-3 text-start transition hover:bg-[var(--brand-100)]"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--brand-950)] text-white">
        <Ruler size={20} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 leading-snug">
        <strong className="block text-base font-extrabold text-[var(--brand-950)]">
          {fitSize
            ? <>{ar ? "مقاسك المقترح: " : "Your size: "}<bdi>{fitSize}</bdi></>
            : ar ? say(category, "مش متأكدة من مقاسك؟", "مش متأكد من مقاسك؟") : "Not sure of your size?"}
        </strong>
        <span className="block text-xs text-[var(--text-muted)]">
          {fitSize
            ? ar ? "من البيانات اللي كتبتها · اضغط للتعديل أو للجدول" : "From what you typed · change it or see the chart"
            : ar ? say(category, "اعرفيه من وزنك وطولك · وجدول المقاسات", "اعرفه من وزنك وطولك · وجدول المقاسات") : "Find it from your weight and height · size chart"}
        </span>
      </span>
      <Chevron size={20} aria-hidden="true" className="shrink-0 text-[var(--brand-950)]" />
    </button>
  );

  function persistSelection(colour: string, nextSize: string, chosen = true, nextSleeve = sleeve) {
    const url = new URL(window.location.href);
    url.searchParams.set("colour", colour);
    if (chosen && nextSize) url.searchParams.set("size", nextSize);
    else url.searchParams.delete("size");
    if (nextSleeve) url.searchParams.set("sleeve", nextSleeve);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    trackProductInteraction("select_item", product.id, colour, nextSize);
  }

  const isSizeInStock = (s: string) => {
    if (!selectedColour) return false;
    if (product.madeToOrder) return selectedColour.sizes.includes(s);
    if (
      selectedColour.stockBySize &&
      typeof selectedColour.stockBySize[s] === "number"
    ) {
      return selectedColour.stockBySize[s] > 0;
    }
    return selectedColour.sizes.includes(s);
  };

  const isCurrentSelectionInStock = Boolean(
    selectedColour?.inStock && size && isSizeInStock(size),
  );

  const handleAddToCart = () => {
    if (!isCurrentSelectionInStock) return;
    setIsAdding(true);
    addToCart(product, { colourCode: selectedColour?.code, size, sleeve });
    setTimeout(() => setIsAdding(false), 1200);
  };

  const handleBuyNow = () =>
    isCurrentSelectionInStock && startBuyNow([{ product, selection: { colourCode: selectedColour?.code, size, sleeve } }]);

  return (
    <div className="mt-8 border-t border-[var(--border-subtle)] pt-6">
      {/* Color Swatches */}
      <div>
        <div className="mb-3 flex items-center justify-between text-xs">
          <strong className="font-bold text-[var(--text-strong)]">
            {ar ? "اللون المختار" : "Selected colour"}:{" "}
            <span className="font-normal text-[#0e7468]">
              {selectedColour?.name[locale]}
            </span>
          </strong>
          <span className="text-xs text-[var(--text-muted)]">
            {product.availabilityPending ? product.colors.length : product.colors.filter((colour) => colour.inStock).length}{" "}
            {product.availabilityPending ? ar ? "ألوان للاستعراض" : "colours to explore"
              : product.madeToOrder ? ar ? "ألوان تقدر تطلبها" : "colours to order"
              : ar ? "ألوان متوفرة" : "colours in stock"}
          </span>
        </div>

        <div
          className="mb-8 flex flex-wrap gap-3"
          role="radiogroup"
          aria-label={ar ? "اختر اللون" : "Choose colour"}
          onKeyDown={event => {
            if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
            const choices = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
            const index = choices.indexOf(document.activeElement as HTMLButtonElement);
            if (index < 0 || !choices.length) return;
            event.preventDefault();
            const forward = event.key === "ArrowDown" || event.key === (ar ? "ArrowLeft" : "ArrowRight");
            const next = event.key === "Home" ? 0 : event.key === "End" ? choices.length - 1 : (index + (forward ? 1 : -1) + choices.length) % choices.length;
            choices[next].click(); choices[next].focus();
          }}
        >
          {product.colors.map((colour) => {
            const isSelected = colour.code === selectedColour?.code;
            return (
              <button
                key={colour.code}
                type="button"
                role="radio"
                aria-checked={isSelected}
                tabIndex={isSelected ? 0 : -1}
                aria-label={
                  colour.inStock || product.availabilityPending
                    ? colour.name[locale]
                    : `${colour.name[locale]} (${ar ? "نفد المخزون" : "Out of stock"})`
                }
                title={
                  colour.inStock || product.availabilityPending
                    ? colour.name[locale]
                    : `${colour.name[locale]} (${ar ? "نفد المخزون" : "Out of stock"})`
                }
                onClick={() => {
                  setColourCode(colour.code);
                  const newSizes =
                    Object.keys(colour.allVariants).length > 0
                      ? Object.keys(colour.allVariants)
                      : colour.sizes.length > 0
                        ? colour.sizes
                        : product.sizes;
                  const keep = pickedSize && newSizes.includes(pickedSize) ? pickedSize : null;
                  setPickedSize(keep);
                  persistSelection(colour.code, keep ?? (newSizes.includes(size) ? size : newSizes[0] ?? ""), Boolean(keep));
                }}
                className={`relative size-11 rounded-full border-2 border-white shadow-xs transition hover:scale-105 ${
                  isSelected
                    ? "ring-2 ring-[#0e7468] ring-offset-2 ring-offset-white"
                    : "shadow-[0_0_0_1px_rgba(0,0,0,.15)]"
                }`}
                style={{ backgroundColor: colour.swatch }}
              >
                {!colour.inStock && !product.availabilityPending && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 m-auto h-[2px] w-[80%] -rotate-45 bg-black/50 shadow-2xs"
                  />
                )}
                {isSelected && (
                  <Check
                    className="absolute inset-0 m-auto drop-shadow-sm"
                    size={17}
                    strokeWidth={2.6}
                    color="#ffffff"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {!product.availabilityPending && product.sleeves && (
        <div className="mb-6">
          <SleevePicker
            sleeves={product.sleeves}
            value={sleeve}
            locale={locale}
            onChange={(next) => { setSleeve(next); persistSelection(colourCode, size, Boolean(ownSize), next); }}
          />
        </div>
      )}

      {/* Size Selection */}
      {!product.availabilityPending && (<div>
        {sizeGuideButton}
        <div className="mb-3 flex items-center justify-between text-xs">
          <strong className="font-bold text-[var(--text-strong)]">
            {ar ? "المقاس" : "Size"}:{" "}
            <span className="font-normal text-[#0e7468]">{size}</span>
            {size === fitSize && (
              <span className="ms-2 font-normal text-[var(--text-muted)]">
                {ar ? "· حسب قياساتك" : "· from your measurements"}
              </span>
            )}
            {!isCurrentSelectionInStock && size && (
              <span className="ms-2 rounded-xs border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-800">
                {ar ? "غير متوفر" : "Sold out"}
              </span>
            )}
          </strong>
        </div>

        <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-6">
          {allSizes.map((s) => {
            const isSelected = s === size;
            const inStock = isSizeInStock(s);
            return (
              <button
                key={s}
                type="button"
                onClick={() => { setPickedSize(s); persistSelection(colourCode, s); }}
                aria-pressed={isSelected}
                aria-label={
                  inStock
                    ? s
                    : `${s} (${ar ? "نفد المخزون - اضغط للتنبيه" : "Out of stock - click to notify"})`
                }
                title={
                  inStock
                    ? undefined
                    : ar
                      ? "غير متوفر حالياً"
                      : "Currently out of stock"
                }
                className={`relative min-h-12 overflow-hidden rounded-xs border text-sm font-bold transition ${
                  isSelected
                    ? inStock
                      ? "border-[#073b36] bg-[#073b36] text-white shadow-xs"
                      : "border-[#0e7468] bg-[#f0f5f3] text-[#073b36] ring-2 ring-[#0e7468]/20 shadow-xs"
                    : inStock
                      ? "border-[var(--border-subtle)] bg-white text-[var(--text-strong)] hover:border-[#0e7468] hover:bg-[#f0f5f3]"
                      : "border-dashed border-neutral-300 bg-neutral-50/60 text-neutral-400 hover:border-neutral-400 hover:text-neutral-700"
                }`}
              >
                {!inStock && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-2 top-1/2 h-[1px] -rotate-12 bg-neutral-400/50"
                  />
                )}
                <span className="relative z-10">{s}</span>
                {s === fitSize && (
                  <span className="absolute inset-x-0 bottom-0 bg-emerald-700 text-[10px] leading-4 text-white">
                    {ar ? "مقاسك" : "yours"}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {product.madeToOrder && isCurrentSelectionInStock && (
          <p role="status" className="mt-3 flex items-start gap-2 text-sm font-semibold text-[#073b36]">
            {(selectedColour?.stockBySize[size] ?? 0) > 0 ? (
              <>
                <Check size={16} className="mt-0.5 shrink-0 text-[#0e7468]" aria-hidden="true" />
                {ar ? "جاهزة الآن وتُشحن مباشرة" : "Ready now, ships straight away"}
              </>
            ) : (
              <>
                <Scissors size={16} className="mt-0.5 shrink-0 text-[#0e7468]" aria-hidden="true" />
                {ar
                  ? `تُصنع خصيصًا لك خلال ${product.madeToOrder.minDays}–${product.madeToOrder.maxDays} أيام ثم تُشحن`
                  : `Made for you in ${product.madeToOrder.minDays}–${product.madeToOrder.maxDays} days, then shipped`}
              </>
            )}
          </p>
        )}
      </div>)}

      {product.availabilityPending && <div className="mt-5 text-sm">{sizeGuideButton}<p className="mt-2 text-sm text-[var(--text-muted)]">{ar ? "قياسات عامة للفئة؛ مقاسات هذا المنتج ومخزونه لم يتم تأكيدها بعد." : "General category measurements; this product’s sizes and stock are awaiting confirmation."}</p></div>}

      {/* Primary Action Buttons */}
      <div ref={actionsRef} className="mt-6 space-y-3">
        {product.availabilityPending ? <div role="status" className="surface-card p-5 text-sm"><p>{ar ? "تفاصيل المقاسات والمخزون لم تُنشر بعد. الشراء غير متاح حتى تأكيدها." : "Sizes and stock have not been published yet. Ordering is unavailable until they are confirmed."}</p><p className="mt-3">{ar ? "مقدم الدفع عند الاستلام" : "COD deposit"}: <strong>{formatMoney(product.codDeposit, locale)}</strong></p><a href="https://wa.me/201096733209" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 border-b border-current pb-1 text-sm font-bold mt-4">{ar ? "اسأل عن التوفر" : "Ask about availability"}</a></div> : isCurrentSelectionInStock ? (
          <>
          <BuyNowLink locale={locale} onBuy={handleBuyNow} className="min-h-14 w-full text-base shadow-sm">
            {ar ? "اشتري الآن" : "Buy now"}
          </BuyNowLink>
          <Button
            type="button"
            variant="secondary"
            onClick={handleAddToCart}
            className={`w-full border-2 border-[#073b36] ${
              isAdding ? "border-[#18794e] bg-[#18794e] text-white hover:border-[#18794e] hover:bg-[#18794e]" : ""
            }`}
          >
            {isAdding ? (
              <span className="flex items-center gap-2">
                <Check size={18} strokeWidth={2.5} />
                {ar ? "تمت الإضافة للحقيبة بنجاح" : "Added to your bag"}
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <ShoppingBag size={18} strokeWidth={2} />
                {ar ? "إضافة إلى حقيبة التسوق" : "Add to shopping bag"}
              </span>
            )}
          </Button>
          </>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setIsNotifyDialogOpen(true)}
              className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xs bg-[#062f2b] px-6 text-sm font-bold text-white shadow-xs transition hover:bg-[#0e7468] focus:ring-2 focus:ring-[#0e7468]/30"
            >
              <BellRing size={17} className="text-emerald-300" />
              <span>
                {ar ? "أخبرني عند توفر هذا المقاس" : "Notify me when available"}
              </span>
            </button>
            <p className="text-center text-xs text-neutral-500">
              {ar
                ? "هذا المقاس أو اللون غير متوفر حالياً. اضغط أعلاه لتصلك رسالة فور توفره."
                : "This size or colour is currently out of stock. Tap above to get alerted the moment it arrives."}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-pressed={wished}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xs border border-[var(--border-subtle)] bg-white text-sm font-bold text-[var(--text-strong)] transition hover:border-[#0e7468] hover:bg-[#f0f5f3]"
        >
          <Heart
            size={18}
            strokeWidth={1.8}
            fill={wished ? "currentColor" : "none"}
            className={wished ? "text-[#a5472f]" : "text-[var(--text-strong)]"}
            aria-hidden="true"
          />
          {wished
            ? ar
              ? "محفوظ في قائمة الأمنيات"
              : "Saved in your wishlist"
            : ar
              ? "إضافة إلى قائمة الأمنيات"
              : "Save to wishlist"}
        </button>
      </div>

      {!actionsVisible && !setInView && !product.availabilityPending && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-white px-4 pt-3 shadow-[var(--shadow-float)] lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-2">
            <p className="min-w-0 flex-1 leading-tight">
              <strong className="block text-base font-extrabold">{formatMoney(product.price, locale)}</strong>
              <span className="block truncate text-xs text-[var(--text-muted)]">
                {selectedColour?.name[locale]} · <bdi>{size}</bdi>
              </span>
              {/* Its own line, so a narrow phone never cuts it off. */}
              {sleeve && <span className="block truncate text-xs font-bold text-[var(--text-strong)]">{sleeveName(sleeve, locale)}</span>}
            </p>
            {isCurrentSelectionInStock ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleAddToCart}
                  aria-label={isAdding ? (ar ? "تمت الإضافة" : "Added") : ar ? "أضف للحقيبة" : "Add to bag"}
                  className={`size-12 shrink-0 border-2 border-[#073b36] px-0 ${isAdding ? "border-[var(--status-success)] bg-[var(--status-success)] text-white hover:bg-[var(--status-success)]" : ""}`}
                >
                  {isAdding ? <Check size={20} aria-hidden="true" /> : <ShoppingBag size={20} aria-hidden="true" />}
                </Button>
                <BuyNowLink locale={locale} onBuy={handleBuyNow} className="shrink-0 px-5">
                  {ar ? "اشتري الآن" : "Buy now"}
                </BuyNowLink>
              </>
            ) : (
              <Button type="button" onClick={() => setIsNotifyDialogOpen(true)}>
                <BellRing size={18} aria-hidden="true" />
                {ar ? "نبهني" : "Notify me"}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Size Guide Modal */}
      {guideUsed && <SizeGuideDialog
        isOpen={isSizeGuideOpen}
        onClose={() => {
          setIsSizeGuideOpen(false);
          if (measured.current && fitSize) persistSelection(colourCode, fitSize);
          measured.current = false;
        }}
        chart={sizeChart}
        category={category}
        productTitle={product.title[locale]}
        sizes={allSizes}
        locale={locale}
        currentSize={size}
        savedFit={savedFit}
        onSelectSize={product.availabilityPending ? undefined : (newSize) => { measured.current = false; setPickedSize(newSize); persistSelection(colourCode, newSize); }}
        // New measurements with a size we sell replace an earlier choice.
        onMeasured={() => { measured.current = true; setPickedSize(null); }}
      />}

      {/* Stock Notification Modal */}
      {isNotifyDialogOpen && (
        <StockNotifyDialog
          key={`${selectedColour?.code}-${size}-${sleeve}`}
          isOpen={isNotifyDialogOpen}
          onClose={() => setIsNotifyDialogOpen(false)}
          product={product}
          locale={locale}
          initialColourCode={selectedColour?.code}
          initialSize={size}
          initialSleeve={sleeve}
        />
      )}
    </div>
  );
}
