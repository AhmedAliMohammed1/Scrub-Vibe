import Link from "next/link";
import { headers } from "next/headers";

export default async function NotFound() {
  const ar = (await headers()).get("x-scrub-vibe-locale") === "ar";
  return (
    <main className="grid min-h-screen place-items-center bg-[var(--surface-canvas)] px-5 text-center">
      <div>
        <p className="eyebrow text-[#0e7468]">404</p>
        <h1 className="mt-4 font-serif text-5xl md:text-7xl">
          {ar ? "لم نجد هذه الصفحة." : "Lost, beautifully."}
        </h1>
        <Link
          href={ar ? "/ar" : "/en"}
          className="mt-8 inline-flex min-h-11 items-center border-b border-current pb-1 text-xs font-bold uppercase tracking-[.15em]"
        >
          {ar ? "العودة للرئيسية" : "Return home"}
        </Link>
      </div>
    </main>
  );
}
