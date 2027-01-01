"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import type { Locale } from "@/lib/i18n";
import { trackStoreEvent } from "@/lib/analytics";
import { loadClient } from "@/lib/supabase/lazy";

export function Newsletter({ locale }: { locale: Locale }) {
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);
  return (
    <section className="bg-[#073b36] px-4 py-12 text-center text-white">
            <h2 className="mx-auto max-w-xl font-serif text-2xl md:text-4xl">
        {locale === "ar"
          ? "ابقَ قريباً من أحدث التصميمات."
          : "Fresh fits for your next shift."}
      </h2>
      <p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-white/80">
        {locale === "ar"
          ? "سجل لمعرفة التصميمات الجديدة والألوان والعروض الخاصة."
          : "Sign up for new scrub designs, colours and private offers."}
      </p>
      <form
        className="mx-auto mt-8 flex max-w-md border-b border-white/50 focus-within:border-white focus-within:ring-2 focus-within:ring-white/60"
        onSubmit={async (event) => {
          event.preventDefault();
          setPending(true);
          setError(false);
          const formElement = event.currentTarget;
          const form = new FormData(formElement);
          const email = String(form.get("email") ?? "");
          try {
            const { error: subscriptionError } = await (await loadClient()).rpc(
              "subscribe_newsletter",
              { p_email: email, p_locale: locale },
            );
            if (subscriptionError) throw subscriptionError;
          } catch {
            setError(true);
            return;
          } finally {
            setPending(false);
          }
          trackStoreEvent("newsletter_signup");
          setSubmitted(true);
          formElement.reset();
        }}
      >
        <label htmlFor="email" className="sr-only">
          {locale === "ar" ? "البريد الإلكتروني" : "Email"}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          placeholder={
            locale === "ar" ? "بريدك الإلكتروني" : "Your email address"
          }
          className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-white/65"
        />
        <button
          aria-label={locale === "ar" ? "اشترك" : "Subscribe"}
          disabled={pending}
          className="grid size-12 shrink-0 place-items-center rounded-full hover:bg-white/10 disabled:opacity-50"
        >
          <ArrowRight className="rtl:rotate-180" />
        </button>
      </form>
      {submitted && (
        <p className="mt-4 text-xs text-white/75" role="status">
          {locale === "ar"
            ? "شكراً! سنخبرك بأحدث التصميمات."
            : "Thank you — you’ll hear about our newest designs."}
        </p>
      )}
      {error && (
        <p className="mt-4 text-xs text-[#ffd2c7]" role="alert">
          {locale === "ar"
            ? "تعذر التسجيل الآن. يرجى المحاولة مرة أخرى."
            : "We couldn’t subscribe you just now. Please try again."}
        </p>
      )}
    </section>
  );
}
