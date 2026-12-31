"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

/** A form that cannot be sent twice by a double tap, so nothing is recorded twice. */
export function OnceForm({
  action,
  className,
  children,
}: {
  action: (data: FormData) => Promise<void>;
  className?: string;
  children: React.ReactNode;
}) {
  const busy = useRef(false);
  return (
    <form
      className={className}
      onSubmit={(event) => {
        if (busy.current) event.preventDefault();
        else busy.current = true;
      }}
      action={async (data) => {
        try {
          await action(data);
        } finally {
          busy.current = false;
        }
      }}
    >
      {children}
    </form>
  );
}

export function PendingButton({
  className,
  name,
  value,
  children,
}: {
  className: string;
  name?: string;
  value?: string;
  children: React.ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} className={`${className} disabled:cursor-wait disabled:opacity-60`}>
      {pending && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
