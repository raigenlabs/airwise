import type { ReactElement, ReactNode } from "react";

/** Props for Field wrapper wiring label, hint, and error accessibility attributes. */
export interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: (ariaProps: {
    id: string;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
  }) => ReactNode;
}

/** Accessible form field wrapper linking label, optional hint, and inline validation error. */
export function Field({ id, label, hint, error, children }: FieldProps): ReactElement {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-[var(--aw-text)]">
        {label}
      </label>
      {children({
        id,
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
        ...(error ? { "aria-invalid": true as const } : {}),
      })}
      {hint ? (
        <p id={hintId} className="text-xs text-[var(--aw-text-muted)]">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-[var(--aw-danger-text)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
