import { ChevronDown } from "lucide-react";

/** One plain heading per screen, with at most one main action beside it. */
export function PageHeader({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-serif text-2xl md:text-3xl">{title}</h1>
        {hint && <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

/** Keeps less-used controls one tap away instead of on the screen. */
export function Fold({
  title,
  hint,
  badge,
  open,
  id,
  className = "",
  children,
}: {
  title: React.ReactNode;
  hint?: React.ReactNode;
  badge?: React.ReactNode;
  open?: boolean;
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <details
      id={id}
      open={open}
      className={`min-w-0 scroll-mt-24 rounded-xs border border-[var(--border-subtle)] bg-white ${className}`}
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold">{title}</span>
          {hint && <span className="block text-sm text-[var(--text-muted)]">{hint}</span>}
        </span>
        {badge}
        <ChevronDown size={20} aria-hidden="true" className="shrink-0 [[open]>summary>&]:rotate-180" />
      </summary>
      <div className="border-t border-[var(--border-subtle)] p-4">{children}</div>
    </details>
  );
}
