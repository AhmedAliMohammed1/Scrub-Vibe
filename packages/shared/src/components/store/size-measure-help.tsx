import type { Locale } from "@/lib/i18n";
import type { Audience } from "@/features/catalog/size-guide-types";
import { say } from "./size-guide-text";

// Heights of the five tape lines on the drawing, top to bottom.
const lines = [
  { y: 62, x1: 62, x2: 138, dashed: false },
  { y: 90, x1: 68, x2: 132, dashed: true },
  { y: 124, x1: 76, x2: 124, dashed: true },
  { y: 148, x1: 70, x2: 130, dashed: true },
  { y: 190, x1: 71, x2: 98, dashed: true },
];

export function SizeMeasureHelp({ locale, audience }: { locale: Locale; audience: Audience }) {
  const ar = locale === "ar";
  const steps = [
    {
      name: ar ? "عرض الكتف" : "Shoulder width",
      text: ar ? "من عظمة الكتف للتانية على الضهر. عرض بس، مش محيط." : "From one shoulder bone to the other across the back. A width only.",
    },
    {
      name: ar ? "محيط الصدر" : "Chest",
      text: ar ? say(audience, "لفي المازورة حوالين أعرض جزء في الصدر وهي مستقيمة.", "لف المازورة حوالين أعرض جزء في الصدر وهي مستقيمة.") : "Around the fullest part of the chest, with the tape level.",
    },
    {
      name: ar ? "محيط الوسط" : "Waist",
      text: ar ? say(audience, "حوالين أضيق جزء في الوسط، من غير ما تشدي.", "حوالين أضيق جزء في الوسط، من غير ما تشد.") : "Around the narrowest part of the waist, without pulling tight.",
    },
    {
      name: ar ? "محيط الأرداف" : "Hips",
      text: ar ? "حوالين أعرض جزء في الأرداف." : "Around the widest part of the hips.",
    },
    {
      name: ar ? "محيط الفخذ" : "Thigh",
      text: ar ? "حوالين أعرض جزء في فخذ واحد." : "Around the widest part of one thigh.",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-[180px_1fr] sm:items-start">
      <svg viewBox="0 0 200 290" className="mx-auto h-56 w-auto sm:h-72" aria-hidden="true">
        <g fill="none" stroke="var(--border-subtle)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="100" cy="28" r="17" />
          <path d="M91 44v10l-29 8-16 74 10 3 15-58 5 39-8 28-2 52 4 76h18l5-70 7-28 7 28 5 70h18l4-76-2-52-8-28 5-39 15 58 10-3-16-74-29-8V44" />
        </g>
        {lines.map((line, index) => (
          <g key={line.y}>
            <line x1={line.x1} x2={line.x2} y1={line.y} y2={line.y} stroke="var(--brand-700)" strokeWidth="2.5" strokeDasharray={line.dashed ? "5 4" : undefined} />
            <circle cx="168" cy={line.y} r="10" fill="var(--brand-950)" />
            <text x="168" y={line.y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">{index + 1}</text>
            <line x1={line.x2 + 3} x2="156" y1={line.y} y2={line.y} stroke="var(--brand-highlight)" strokeWidth="1" />
          </g>
        ))}
      </svg>
      <div className="grid gap-3">
        <ol className="grid gap-3">
          {steps.map((step, index) => (
            <li key={step.name} className="flex gap-3 text-sm">
              <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--brand-950)] text-xs font-bold text-white">{index + 1}</span>
              <span><strong className="block">{step.name}</strong><span className="text-[var(--text-muted)]">{step.text}</span></span>
            </li>
          ))}
        </ol>
        <p className="rounded-xl bg-[var(--brand-surface)] p-3 text-sm">
          <strong>{ar ? "مفيش مازورة؟ " : "No tape measure? "}</strong>
          {ar
            ? say(audience, "اكتبي وزنك وطولك بس، أو ابعتيلنا على الواتساب ونساعدك.", "اكتب وزنك وطولك بس، أو ابعتلنا على الواتساب ونساعدك.")
            : "Just type your weight and height, or ask us on WhatsApp."}
        </p>
      </div>
    </div>
  );
}
