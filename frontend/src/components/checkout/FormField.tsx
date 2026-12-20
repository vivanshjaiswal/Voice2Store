import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Label + control + hint/error wiring. `children` receives the ids/aria props to spread on the input. */
export function FormField({ id, label, optional, hint, error, children }: {
  id: string;
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined }) => ReactNode;
}) {
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between text-sm font-medium text-[var(--store-text)]">
        {label}
        {optional && <span className="text-xs font-normal text-[var(--store-muted)]">Optional</span>}
      </label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": describedBy })}
      {hint && !error && <p id={`${id}-hint`} className="mt-1.5 text-xs text-[var(--store-muted)]">{hint}</p>}
      <p id={`${id}-error`} role={error ? "alert" : undefined} className={cn("mt-1.5 text-sm text-[var(--store-status-danger-fg)]", !error && "hidden")}>{error}</p>
    </div>
  );
}
