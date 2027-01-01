"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { ImageUp, Move, Undo2 } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { positionCategoryPhotoAction, removeCategoryPhotoAction, saveCategoryPhotoAction } from "@/features/cms/actions";
import { CATEGORY_SECTIONS, type CategoryPhoto, type CategorySection, type PhotoPosition } from "@/features/cms/category-photos";
import { MAX_UPLOAD_BYTES, prepareImage } from "@/features/cms/prepare-image";
import { getBannerImageUrl } from "@/features/cms/types";

// The first box on the home page is wide and the others are tall; each preview has its box's shape.
const SECTIONS: Record<CategorySection, { ar: string; en: string; shape: string; sizeAr: string; sizeEn: string }> = {
  women: { ar: "سكراب حريمي", en: "Female scrubs", shape: "aspect-[4/3]", sizeAr: "صورة عريضة، ١٦٠٠×١٢٠٠", sizeEn: "Wide photo, 1600 × 1200" },
  men: { ar: "سكراب رجالي", en: "Male scrubs", shape: "aspect-[3/4]", sizeAr: "صورة طولية، ٩٠٠×١٢٠٠", sizeEn: "Tall photo, 900 × 1200" },
  unisex: { ar: "للجميع", en: "Unisex", shape: "aspect-[3/4]", sizeAr: "صورة طولية، ٩٠٠×١٢٠٠", sizeEn: "Tall photo, 900 × 1200" },
};

/** How many pixels of the picture are outside its box, across and down. */
function hidden(image: HTMLImageElement | null): PhotoPosition {
  const box = image?.parentElement?.getBoundingClientRect();
  if (!image?.naturalWidth || !box?.width) return { x: 0, y: 0 };
  const scale = Math.max(box.width / image.naturalWidth, box.height / image.naturalHeight);
  return { x: image.naturalWidth * scale - box.width, y: image.naturalHeight * scale - box.height };
}

// Pulling the picture down brings its upper part into view, so the percentage goes down.
const pulled = (from: number, pixels: number, room: number) =>
  room < 1 ? from : Math.round(Math.min(100, Math.max(0, from - (pixels / room) * 100)));

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** A box's photo. While moving it, it is dragged with a finger or mouse, or nudged with the arrow keys. */
function Frame({
  url,
  alt,
  position,
  moving,
  label,
  onMove,
}: {
  url: string;
  alt: string;
  position: PhotoPosition;
  moving: boolean;
  label: string;
  onMove: (position: PhotoPosition) => void;
}) {
  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; y: number; from: PhotoPosition; room: PhotoPosition } | null>(null);
  const area = useRef<HTMLDivElement>(null);
  // Ready for the arrow keys as soon as moving starts.
  useEffect(() => {
    if (moving) area.current?.focus({ preventScroll: true });
  }, [moving]);
  const move = (from: PhotoPosition, across: number, down: number, room: PhotoPosition) =>
    onMove({ x: pulled(from.x, across, room.x), y: pulled(from.y, down, room.y) });

  return (
    <>
      <Image
        ref={image}
        src={url}
        alt={alt}
        fill
        sizes="(min-width: 640px) 340px, 100vw"
        draggable={false}
        className="object-cover"
        style={{ objectPosition: `${position.x}% ${position.y}%` }}
      />
      {moving && (
        <div
          role="application"
          aria-label={label}
          ref={area}
          tabIndex={0}
          className="absolute inset-0 cursor-grab touch-none select-none rounded-2xl outline-4 -outline-offset-4 outline-[var(--brand-700)] active:cursor-grabbing"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture?.(event.pointerId);
            drag.current = { x: event.clientX, y: event.clientY, from: position, room: hidden(image.current) };
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            if (start) move(start.from, event.clientX - start.x, event.clientY - start.y, start.room);
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onKeyDown={(event) => {
            const arrow = ARROWS[event.key];
            if (!arrow) return;
            event.preventDefault();
            const room = hidden(image.current);
            // One press shows a twentieth of what is hidden.
            move(position, (arrow[0] * room.x) / 20, (arrow[1] * room.y) / 20, room);
          }}
        >
          <span className="pointer-events-none absolute inset-x-0 top-2 mx-auto flex w-fit items-center gap-1 rounded-full bg-black/70 px-3 py-1 text-xs font-bold text-white">
            <Move size={14} aria-hidden="true" />
            {label}
          </span>
        </div>
      )}
    </>
  );
}

/** The photos of the "Shop by category" boxes. Choosing a photo publishes it. */
export function CategoryPhotosCard({ locale, photos }: { locale: Locale; photos: Partial<Record<CategorySection, CategoryPhoto>> }) {
  const ar = locale === "ar";
  const [busy, setBusy] = useState<CategorySection | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  // The photo being moved, and where it has been pulled to but not yet saved.
  const [moving, setMoving] = useState<(PhotoPosition & { section: CategorySection }) | null>(null);

  function run(section: CategorySection, work: () => Promise<{ success: boolean; error?: string }>, done: string) {
    setBusy(section);
    setMessage(null);
    startTransition(async () => {
      const result = await work().catch(() => ({ success: false, error: "save_failed" }));
      // A position that could not be saved stays on screen, to be saved again.
      if (result.success) setMoving(null);
      setMessage(
        result.success
          ? { ok: true, text: done }
          : {
              ok: false,
              text:
                result.error === "invalid_image"
                  ? ar ? "اختر صورة JPG أو PNG أو WebP أقل من ٤ ميجابايت." : "Choose a JPG, PNG or WebP photo under 4 MB."
                  : ar ? "تعذر الحفظ. حاول مرة أخرى." : "Could not save. Please try again.",
            },
      );
    });
  }

  async function upload(section: CategorySection, chosen: File | undefined) {
    if (!chosen) return;
    setMessage(null);
    const ready = await prepareImage(chosen);
    if (ready.size > MAX_UPLOAD_BYTES) {
      setMessage({ ok: false, text: ar ? "الصورة أكبر من ٤ ميجابايت." : "That photo is larger than 4 MB." });
      return;
    }
    const data = new FormData();
    data.set("section", section);
    data.set("image", ready);
    run(section, () => saveCategoryPhotoAction(data), ar ? "تم نشر الصورة على الصفحة الرئيسية." : "Photo published to your home page.");
  }

  function savePosition({ section, x, y }: PhotoPosition & { section: CategorySection }) {
    run(section, () => positionCategoryPhotoAction(section, x, y), ar ? "تم حفظ مكان الصورة." : "Photo position saved.");
  }

  function reset(section: CategorySection) {
    if (!window.confirm(ar ? "تمسح الصورة دي وترجع صورة المنتج؟" : "Delete this photo and go back to the product picture?")) return;
    run(section, () => removeCategoryPhotoAction(section), ar ? "رجعت صورة المنتج." : "Back to the product picture.");
  }

  return (
    <section aria-labelledby="category-photos-heading" className="rounded-3xl border border-[var(--border-subtle)] bg-white p-4 shadow-[var(--shadow-card)] md:p-6">
      <h2 id="category-photos-heading" className="font-serif text-xl">
        {ar ? "صور «تسوق حسب القسم»" : "“Shop by category” photos"}
      </h2>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        {ar
          ? "اختر صورة لكل مربع وهتتنشر على طول. من غير صورة، يظهر المربع بصورة أحد منتجات القسم. لو الصورة مقصوصة، اضغط «ظبط الجزء الظاهر» واسحبها."
          : "Choose a photo for a box and it is published at once. A box without one shows a product picture from its section. If a photo is cut off, press “Choose what shows” and drag it."}
      </p>

      <ul className="mt-4 grid items-start gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        {CATEGORY_SECTIONS.map((section) => {
          const { shape, ...words } = SECTIONS[section];
          const name = ar ? words.ar : words.en;
          const photo = photos[section];
          const url = getBannerImageUrl(photo?.path ?? null);
          const saving = pending && busy === section;
          const draft = moving?.section === section ? moving : null;
          return (
            <li key={section} className="min-w-0">
              <h3 className="text-sm font-bold">{name}</h3>
              <div className={`relative mt-1 overflow-hidden rounded-2xl bg-neutral-100 ${shape}`}>
                {url ? (
                  <Frame
                    url={url}
                    alt={ar ? `صورة قسم ${name}` : `${name} photo`}
                    position={draft ?? photo!}
                    moving={Boolean(draft)}
                    label={ar ? "اسحب الصورة" : "Drag the photo"}
                    onMove={(position) => setMoving({ section, ...position })}
                  />
                ) : (
                  <p className="absolute inset-0 grid place-items-center p-3 text-center text-sm text-[var(--text-muted)]">
                    {ar ? "الظاهر دلوقتي صورة منتج" : "Showing a product picture"}
                  </p>
                )}
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{ar ? words.sizeAr : words.sizeEn}</p>
              {draft ? (
                <>
                  <p className="mt-2 text-sm">
                    {ar
                      ? "اسحب الصورة لحد ما الجزء اللي عايزه يبان، وبعدين احفظ. لو مش بتتحرك، فهي على قد المربع."
                      : "Drag until the part you want shows, then save. A photo that does not move already fits the box."}
                  </p>
                  <button type="button" onClick={() => savePosition(draft)} disabled={pending} className="mt-2 flex min-h-11 w-full items-center justify-center rounded-full bg-[var(--brand-950)] px-4 text-sm font-bold text-white hover:bg-[var(--brand-700)] disabled:opacity-50">
                    {saving ? (ar ? "جاري الحفظ…" : "Saving…") : ar ? "حفظ المكان" : "Save position"}
                  </button>
                  <button type="button" onClick={() => setMoving(null)} disabled={pending} className="mt-1 flex min-h-11 w-full items-center justify-center text-sm font-bold underline underline-offset-4 disabled:opacity-50">
                    {ar ? "إلغاء" : "Cancel"}
                  </button>
                </>
              ) : (
                <>
                  <label className={`mt-2 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--brand-950)] px-4 text-sm font-bold text-white hover:bg-[var(--brand-700)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--brand-700)] ${pending ? "pointer-events-none opacity-50" : ""}`}>
                    <ImageUp size={18} aria-hidden="true" />
                    {saving ? (ar ? "جاري الحفظ…" : "Saving…") : url ? (ar ? "تغيير الصورة" : "Change photo") : ar ? "رفع صورة" : "Upload photo"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      aria-label={ar ? `صورة قسم ${name}` : `Photo for ${name}`}
                      disabled={pending}
                      className="sr-only"
                      onChange={(event) => {
                        void upload(section, event.target.files?.[0]);
                        // Choosing the same file again must still count.
                        event.target.value = "";
                      }}
                    />
                  </label>
                  {url && (
                    <button type="button" onClick={() => setMoving({ section, x: photo!.x, y: photo!.y })} disabled={pending} className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[var(--border-control)] px-4 text-sm font-bold disabled:opacity-50">
                      <Move size={16} aria-hidden="true" />
                      {ar ? "ظبط الجزء الظاهر" : "Choose what shows"}
                    </button>
                  )}
                  {url && (
                    <button type="button" onClick={() => reset(section)} disabled={pending} className="mt-1 flex min-h-11 w-full items-center justify-center gap-2 text-sm font-bold underline underline-offset-4 disabled:opacity-50">
                      <Undo2 size={16} className="rtl:-scale-x-100" aria-hidden="true" />
                      {ar ? "رجوع لصورة المنتج" : "Use product picture"}
                    </button>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      <p role="status" className={`mt-2 min-h-5 text-sm font-semibold ${message?.ok ? "text-[var(--status-success)]" : "text-[var(--status-danger)]"}`}>
        {message?.text}
      </p>
    </section>
  );
}
