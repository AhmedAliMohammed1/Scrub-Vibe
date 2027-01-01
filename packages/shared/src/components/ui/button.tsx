import * as React from "react";
import { cn } from "@/lib/utils";

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "solid" | "outline" | "ghost" | "secondary" | "destructive";
};

/** The same look for a link that reads as a button. */
export function buttonStyles(variant: NonNullable<Props["variant"]> = "solid", className?: string) {
  return cn(
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border px-6 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0e7468] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45 active:scale-[0.99]",
    variant === "solid" &&
      "border-[#073b36] bg-[#073b36] text-white hover:border-[#0e7468] hover:bg-[#0e7468]",
    variant === "secondary" &&
      "border-[var(--border-subtle)] bg-white text-[#073b36] hover:border-[#0e7468] hover:bg-[#f0f5f3]",
    variant === "outline" &&
      "border-current bg-transparent hover:bg-black/5",
    variant === "ghost" &&
      "border-transparent bg-transparent hover:bg-black/5",
    variant === "destructive" &&
      "border-[#a5472f] bg-[#a5472f] text-white hover:bg-[#813320]",
    className,
  );
}

export function Button({ className, variant = "solid", ...props }: Props) {
  return <button className={buttonStyles(variant, className)} {...props} />;
}
