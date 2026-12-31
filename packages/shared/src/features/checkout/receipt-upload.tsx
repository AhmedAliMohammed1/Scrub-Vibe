"use client";

import Image from "next/image";
import { CheckCircle2, ImageUp, Loader2, Maximize2, RefreshCw, Trash2, X } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { prepareReceipt, RECEIPT_TYPES } from "./receipt-image";

type Props = {
  locale: Locale;
  label: string;
  file: File | null;
  onChange: (file: File | null) => void;
  /** True while the receipt is being sent with the order. */
  sending?: boolean;
};

const actionClass =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xs border border-[var(--border-subtle)] bg-white px-3 text-xs font-bold text-[#073b36] transition-colors hover:border-[#0e7468] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e7468]";

function sizeLabel(bytes: number, ar: boolean) {
  const inMegabytes = bytes >= 1024 * 1024;
  const value = inMegabytes ? bytes / (1024 * 1024) : Math.max(1, bytes / 1024);
  const number = new Intl.NumberFormat(ar ? "ar-EG" : "en", {
    maximumFractionDigits: inMegabytes ? 1 : 0,
  }).format(value);
  if (ar) return `${number} ${inMegabytes ? "ميجابايت" : "كيلوبايت"}`;
  return `${number} ${inMegabytes ? "MB" : "KB"}`;
}

export function ReceiptUpload({ locale, label, file, onChange, sending = false }: Props) {
  const ar = locale === "ar";
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const viewerRef = useRef<HTMLDialogElement>(null);
  const latestPick = useRef(0);
  const [preparing, setPreparing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState<"type" | "size" | null>(null);
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const previewUrl = file && preview?.file === file ? preview.url : null;

  useEffect(() => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPreview({ file, url: String(reader.result) });
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);

  async function pick(picked: File | null | undefined) {
    if (!picked || sending) return;
    const pickNumber = ++latestPick.current;
    setProblem(null);
    setPreparing(true);
    const result = await prepareReceipt(picked);
    if (pickNumber !== latestPick.current) return;
    setPreparing(false);
    // A rejected replacement leaves the receipt already attached in place.
    if ("problem" in result) setProblem(result.problem);
    else onChange(result.file);
  }

  // Ctrl+V of a screenshot, for shoppers who transfer from the same computer.
  const onPaste = useEffectEvent((event: ClipboardEvent) => {
    const image = Array.from(event.clipboardData?.files ?? []).find((item) =>
      item.type.startsWith("image/"),
    );
    if (!image) return;
    event.preventDefault();
    void pick(image);
  });
  useEffect(() => {
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  const openPicker = () => inputRef.current?.click();
  const describedBy = problem ? `${id}-problem` : `${id}-hint`;

  return (
    <div
      role="group"
      aria-labelledby={`${id}-label`}
      className="grid min-w-0 gap-2"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        void pick(event.dataTransfer.files?.[0]);
      }}
    >
      <span id={`${id}-label`} className="text-xs font-bold text-[var(--text-muted)]">
        {label}
      </span>
      <input
        ref={inputRef}
        type="file"
        accept={RECEIPT_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          void pick(event.target.files?.[0]);
          // Choosing the same file again must still register.
          event.target.value = "";
        }}
      />

      {!file ? (
        <button
          type="button"
          onClick={openPicker}
          aria-describedby={describedBy}
          aria-busy={preparing}
          className={`group flex w-full min-w-0 max-w-full flex-col items-center rounded-xs border-2 border-dashed px-4 py-5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e7468] ${
            dragging
              ? "border-[#073b36] bg-[#e3eeea]"
              : problem
                ? "border-[#a5472f] bg-white"
                : "border-[#0e7468]/45 bg-white hover:border-[#0e7468] hover:bg-[#f7faf9]"
          }`}
        >
          <span className="grid size-12 place-items-center rounded-full bg-[#073b36] text-white motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5">
            {preparing ? (
              <Loader2 className="animate-spin" size={22} aria-hidden="true" />
            ) : (
              <ImageUp size={22} aria-hidden="true" />
            )}
          </span>
          <span className="mt-2.5 text-sm font-bold text-[var(--text-strong)]" aria-live="polite">
            {preparing
              ? ar ? "جارٍ تجهيز الصورة…" : "Preparing your image…"
              : ar ? "اختر صورة الإيصال" : "Choose receipt screenshot"}
          </span>
          <span className="mt-1 hidden text-xs font-normal text-[var(--text-muted)] pointer-fine:block">
            {ar ? "أو اسحبها هنا، أو الصقها" : "or drag it here, or paste it"}
          </span>
        </button>
      ) : (
        <div
          className={`flex w-full min-w-0 max-w-full flex-wrap gap-3 rounded-xs border-2 bg-white p-3 ${
            dragging ? "border-dashed border-[#073b36]" : "border-[#0e7468]"
          }`}
        >
          <button
            type="button"
            onClick={() => viewerRef.current?.showModal()}
            disabled={!previewUrl}
            aria-label={ar ? "عرض الإيصال بالحجم الكامل" : "View receipt full size"}
            className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xs border border-[var(--border-subtle)] bg-[#f6f7f4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e7468]"
          >
            {previewUrl && (
              <Image src={previewUrl} alt="" fill sizes="80px" unoptimized className="object-cover object-top" />
            )}
            <span className="absolute end-1 bottom-1 grid size-6 place-items-center rounded-full bg-black/65 text-white">
              <Maximize2 size={12} aria-hidden="true" />
            </span>
          </button>
          <div className="min-w-0 flex-1 self-center">
            <p role="status" className="flex items-center gap-1.5 text-sm font-bold text-[#073b36]">
              {sending || preparing ? (
                <Loader2 className="shrink-0 animate-spin" size={16} aria-hidden="true" />
              ) : (
                <CheckCircle2 className="shrink-0 text-[#0e7468]" size={16} aria-hidden="true" />
              )}
              {sending
                ? ar ? "جارٍ إرسال الإيصال…" : "Sending your receipt…"
                : preparing
                  ? ar ? "جارٍ تجهيز الصورة…" : "Preparing your image…"
                  : ar ? "تم إرفاق الإيصال" : "Receipt added"}
            </p>
            <p className="mt-0.5 flex min-w-0 gap-1 text-xs text-[var(--text-muted)]">
              <span dir="ltr" className="truncate">{file.name}</span>
              <span className="shrink-0">· {sizeLabel(file.size, ar)}</span>
            </p>
          </div>
          {!sending && (
            <div className="grid basis-full grid-cols-2 gap-2">
              <button type="button" onClick={openPicker} className={actionClass}>
                <RefreshCw size={14} aria-hidden="true" />
                {ar ? "تغيير" : "Replace"}
              </button>
              <button
                type="button"
                onClick={() => {
                  latestPick.current += 1;
                  setPreparing(false);
                  setProblem(null);
                  onChange(null);
                }}
                className={actionClass}
              >
                <Trash2 size={14} aria-hidden="true" />
                {ar ? "حذف" : "Remove"}
              </button>
            </div>
          )}
        </div>
      )}

      {problem ? (
        <p id={`${id}-problem`} role="alert" className="text-xs font-semibold text-[#a5472f]">
          {problem === "type"
            ? ar
              ? "لا يمكن استخدام هذا الملف. اختر صورة بصيغة JPG أو PNG أو WebP."
              : "That file can’t be used. Choose a JPG, PNG or WebP image."
            : ar
              ? "هذه الصورة كبيرة جداً. التقط لقطة شاشة للإيصال وارفعها."
              : "That image is too large. Take a screenshot of the receipt and upload that."}
        </p>
      ) : (
        <p id={`${id}-hint`} className="text-xs font-normal text-[var(--text-muted)]">
          {file
            ? ar ? "تأكد أن المبلغ والتاريخ واضحان في الصورة." : "Check that the amount and date are readable."
            : ar ? "صورة JPG أو PNG أو WebP. نصغّر الصور الكبيرة تلقائياً." : "JPG, PNG or WebP. Large photos are made smaller for you."}
        </p>
      )}

      <dialog
        ref={viewerRef}
        aria-label={ar ? "صورة الإيصال" : "Receipt image"}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="m-auto w-[min(92vw,30rem)] max-w-none rounded-xs bg-white p-0 backdrop:bg-black/75"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] ps-4">
          <span className="text-sm font-bold text-[var(--text-strong)]">
            {ar ? "صورة الإيصال" : "Your receipt"}
          </span>
          <button
            type="button"
            onClick={() => viewerRef.current?.close()}
            aria-label={ar ? "إغلاق" : "Close"}
            className="grid size-12 place-items-center text-[#073b36]"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="relative h-[70dvh] bg-[#f6f7f4]">
          {previewUrl && (
            <Image src={previewUrl} alt={ar ? "صورة إيصال التحويل" : "Transfer receipt"} fill sizes="480px" unoptimized className="object-contain" />
          )}
        </div>
      </dialog>
    </div>
  );
}
