"use client";

import { useActionState, useCallback, useRef } from "react";

/**
 * React empties a form once its action finishes, errors included, so a person has
 * to type everything again. This keeps what was typed when the result is an error.
 *
 * Give the returned ref to the form. It listens on the element itself because React
 * does not promise to deliver the reset event it causes to an `onReset` prop.
 */
export function useKeptForm<S extends { status: string }>(
  action: (state: S, data: FormData) => Promise<S>,
  initial: S,
) {
  const keep = useRef(false);
  const [state, formAction, pending] = useActionState<S, FormData>(
    async (previous, data) => {
      keep.current = false;
      const next = await action(previous as S, data);
      keep.current = next.status === "error";
      return next;
    },
    initial as Awaited<S>,
  );
  const keepTyped = useCallback((form: HTMLFormElement | null) => {
    if (!form) return;
    const onReset = (event: Event) => {
      if (keep.current) event.preventDefault();
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);
  return [state as S, formAction, pending, keepTyped] as const;
}
