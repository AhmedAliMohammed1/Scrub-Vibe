"use client";

import { useId, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, Layers3, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useShop } from "@/components/store/cart-provider";
import { BuyNowLink } from "@/components/store/buy-now-link";
import { formatMoney } from "@/lib/money";
import type { Locale } from "@/lib/i18n";
import type { Product, ProductColour } from "@/features/catalog/types";
import { sleeveName, withSleeve } from "@/features/catalog/sleeves";
import { SleevePicker } from "@/components/store/sleeve-picker";
import type { ProductBundle } from "./types";

type Choice = { colourCode?: string; size?: string; sleeve?: string };

function sizesFor(product: Product, colour: ProductColour) {
  const listed = Object.keys(colour.allVariants);
  if (listed.length) return listed;
  return colour.sizes.length ? colour.sizes : product.sizes;
}

// The same test addToCart applies. A choice that fails it would be swapped for
// another colour or size there, so it must never be sent.
function canBuy(colour?: ProductColour, size?: string) {
  return Boolean(
    colour?.inStock &&
      size &&
      colour.sizes.includes(size) &&
      colour.variants[size],
  );
}

// Nothing is chosen for the shopper unless a piece only comes one way.
function resolvePiece(item: Product, choice: Choice = {}) {
  const sleeve =
    item.sleeves?.length === 1 ? item.sleeves[0] : item.sleeves?.find((length) => length === choice.sleeve);
  // Until a length is picked the sizes stay hidden, so the default view is never sold.
  const product = withSleeve(item, sleeve);
  const needsSleeve = Boolean(item.sleeves) && !sleeve;
  const colour =
    product.colors.length === 1
      ? product.colors[0]
      : product.colors.find((item) => item.code === choice.colourCode);
  const sizes = colour ? sizesFor(product, colour) : [];
  const size = sizes.length === 1 ? sizes[0] : choice.size;
  return { product, colour, sizes, size, sleeve, needsSleeve, ready: !needsSleeve && canBuy(colour, size) };
}

export function BundleCard({
  bundle,
  locale,
}: {
  bundle: ProductBundle;
  locale: Locale;
}) {
  const { addToCart, startBuyNow } = useShop();
  const [added, setAdded] = useState(false);
  const [choices, setChoices] = useState<Choice[]>([]);
  const hintId = useId();
  const ar = locale === "ar";
  const available = bundle.products.every((product) => product.inStock);
  const total = bundle.products.reduce(
    (sum, product) => sum + product.price,
    0,
  );
  const pieces = bundle.products.map((product, index) =>
    resolvePiece(product, choices[index]),
  );
  const unfinished = pieces.filter((piece) => !piece.ready).length;
  const ready = available && unfinished === 0;

  function choose(index: number, choice: Choice) {
    setChoices((current) => {
      const next = [...current];
      next[index] = choice;
      return next;
    });
    setAdded(false);
  }

  function addSet() {
    if (!ready) return;
    pieces.forEach(({ product, colour, size, sleeve }) =>
      addToCart(product, { colourCode: colour?.code, size, sleeve }),
    );
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
  }

  const buySet = () =>
    ready &&
    startBuyNow(
      pieces.map(({ product, colour, size, sleeve }) => ({ product, selection: { colourCode: colour?.code, size, sleeve } })),
    );
  const buySetLabel = ar ? "اشتري المجموعة الآن" : "Buy the set now";

  return (
    <section data-buy-set className="mt-14 border border-[#0e7468]/20 bg-[#f0f5f3] p-4 sm:p-7">
      <div className="flex items-start gap-3">
        <Layers3 className="mt-1 shrink-0 text-[#0e7468]" size={22} />
        <div>
          <p className="eyebrow text-[#0e7468]">
            {ar ? "تسوق الإطلالة" : "SHOP THE SET"}
          </p>
          <h2 className="mt-2 font-serif text-3xl">{bundle.title[locale]}</h2>
          <p className="mt-2 max-w-2xl text-sm text-[var(--text-muted)]">
            {bundle.description[locale]}
          </p>
        </div>
      </div>
      <div className="mt-6 grid items-start gap-3 md:grid-cols-2">
        {pieces.map((piece, index) => (
          <BundlePiece
            key={`${piece.product.id}-${index}`}
            {...piece}
            locale={locale}
            onChoose={(choice) => choose(index, choice)}
          />
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[#0e7468]/15 pt-5">
        <div>
          <strong>
            {ar ? "إجمالي المجموعة" : "Set total"}: {formatMoney(total, locale)}
          </strong>
          {available && unfinished > 0 && (
            <p id={hintId} className="mt-1 text-sm text-[var(--text-muted)]">
              {pieces.some((piece) => piece.product.sleeves)
                ? ar
                  ? `اختر اللون وطول الكم والمقاس لكل قطعة (المتبقي: ${unfinished})`
                  : `Choose a colour, sleeve length and size for every piece (${unfinished} left)`
                : ar
                  ? `اختر اللون والمقاس لكل قطعة (المتبقي: ${unfinished})`
                  : `Choose a colour and size for every piece (${unfinished} left)`}
            </p>
          )}
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto">
        {ready ? (
          <BuyNowLink locale={locale} onBuy={buySet} className="w-full rounded-none">
            {buySetLabel}
          </BuyNowLink>
        ) : (
          available && (
            <Button type="button" disabled className="w-full rounded-none" aria-describedby={hintId}>
              <Zap size={18} aria-hidden="true" />
              {buySetLabel}
            </Button>
          )
        )}
        <button
          type="button"
          disabled={!ready}
          onClick={addSet}
          aria-describedby={available && unfinished > 0 ? hintId : undefined}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 border-2 border-[#073b36] bg-white px-6 text-sm font-bold text-[#073b36] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {added ? <Check size={17} /> : <Layers3 size={17} />}
          {added
            ? ar
              ? "تمت إضافة المجموعة"
              : "Set added to bag"
            : available
              ? ar
                ? "أضف المجموعة"
                : "Add set to bag"
              : ar
                ? "المجموعة غير متاحة"
                : "Set unavailable"}
        </button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {added
          ? ar
            ? "تمت إضافة كل منتجات المجموعة إلى الحقيبة"
            : "All set items were added to your bag"
          : ""}
      </p>
    </section>
  );
}

function BundlePiece({
  product,
  colour,
  sizes,
  size,
  sleeve,
  needsSleeve,
  ready,
  locale,
  onChoose,
}: ReturnType<typeof resolvePiece> & {
  locale: Locale;
  onChoose: (choice: Choice) => void;
}) {
  const id = useId();
  const ar = locale === "ar";
  const soldOut = ar ? "نفد المخزون" : "Out of stock";
  const image =
    (colour &&
      product.images?.find(
        (item) => item.colourCode?.toLowerCase() === colour.code.toLowerCase(),
      )) ||
    product.image;

  function chooseColour(next: ProductColour) {
    // Keep the size only if the new colour has it. Never swap in another one.
    onChoose({
      colourCode: next.code,
      sleeve,
      size: canBuy(next, size) ? size : undefined,
    });
  }

  const status = !product.inStock
    ? soldOut
    : !colour
      ? ar
        ? "اختر اللون"
        : "Choose a colour"
      : ready
        ? [colour.name[locale], size, sleeveName(sleeve, locale)].filter(Boolean).join(" · ")
        : needsSleeve
          ? ar
            ? "اختر طول الكم"
            : "Choose a sleeve length"
          : size
          ? soldOut
          : ar
            ? "اختر المقاس"
            : "Choose a size";

  return (
    <div
      role="group"
      aria-labelledby={`${id}-title`}
      className="min-w-0 bg-white p-3 sm:p-4"
    >
      <Link
        href={`/${locale}/products/${product.slug}`}
        className="flex items-center gap-3"
      >
        <span className="relative block size-20 shrink-0 overflow-hidden bg-[#e8e5df]">
          <Image
            src={image.src}
            alt={image.alt[locale]}
            fill
            sizes="80px"
            className="object-cover"
          />
        </span>
        <span className="min-w-0">
          <strong id={`${id}-title`} className="line-clamp-2 text-sm">
            {product.title[locale]}
          </strong>
          <small className="text-[var(--text-muted)]">
            {formatMoney(product.price, locale)}
          </small>
        </span>
      </Link>

      {product.inStock && (
        <>
          <fieldset className="mt-3 min-w-0">
            <legend className="text-xs font-bold">
              {ar ? "اللون" : "Colour"}
              {colour && (
                <span className="font-normal text-[#0e7468]">
                  : {colour.name[locale]}
                </span>
              )}
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {product.colors.map((item) => (
                <label
                  key={item.code}
                  title={item.name[locale]}
                  className={`relative ${item.inStock ? "cursor-pointer" : "cursor-not-allowed"}`}
                >
                  <input
                    type="radio"
                    name={`${id}-colour`}
                    className="peer sr-only"
                    aria-label={
                      item.inStock
                        ? item.name[locale]
                        : `${item.name[locale]} (${soldOut})`
                    }
                    checked={colour?.code === item.code}
                    disabled={!item.inStock}
                    onChange={() => chooseColour(item)}
                  />
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: item.swatch }}
                    className="grid size-11 place-items-center rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.15)] peer-checked:ring-2 peer-checked:ring-[#0e7468] peer-checked:ring-offset-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[#0e7468] peer-disabled:opacity-40"
                  >
                    {!item.inStock ? (
                      <span className="h-[2px] w-[80%] -rotate-45 bg-black/60" />
                    ) : colour?.code === item.code ? (
                      <Check
                        size={17}
                        strokeWidth={2.6}
                        color="#ffffff"
                        className="drop-shadow-[0_0_2px_rgba(0,0,0,.7)]"
                      />
                    ) : null}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {colour && product.sleeves && product.sleeves.length > 1 && (
            <div className="mt-3">
              <SleevePicker
                compact
                sleeves={product.sleeves}
                value={sleeve}
                locale={locale}
                onChange={(next) => onChoose({ colourCode: colour.code, sleeve: next, size })}
              />
            </div>
          )}

          {colour && !needsSleeve && (
            <fieldset className="mt-3 min-w-0">
              <legend className="text-xs font-bold">
                {ar ? "المقاس" : "Size"}
              </legend>
              <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-5">
                {sizes.map((item) => {
                  const buyable = canBuy(colour, item);
                  return (
                    <label
                      key={item}
                      className={`relative ${buyable ? "cursor-pointer" : "cursor-not-allowed"}`}
                    >
                      <input
                        type="radio"
                        name={`${id}-size`}
                        className="peer sr-only"
                        aria-label={buyable ? item : `${item} (${soldOut})`}
                        checked={size === item}
                        disabled={!buyable}
                        onChange={() =>
                          onChoose({ colourCode: colour.code, sleeve, size: item })
                        }
                      />
                      <span
                        aria-hidden="true"
                        className="flex min-h-11 items-center justify-center rounded-xs border border-[var(--border-subtle)] bg-white text-sm font-bold peer-checked:border-[#073b36] peer-checked:bg-[#073b36] peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0e7468] peer-disabled:border-dashed peer-disabled:bg-neutral-50 peer-disabled:text-neutral-400 peer-disabled:line-through"
                      >
                        <bdi>{item}</bdi>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
        </>
      )}

      <p
        className={`mt-3 flex items-center gap-1.5 text-sm font-semibold ${ready ? "text-[#18794e]" : "text-[var(--text-muted)]"}`}
      >
        {ready && <Check size={15} aria-hidden="true" />}
        <bdi>{status}</bdi>
      </p>
    </div>
  );
}
