import type { ButtonHTMLAttributes, ReactElement } from "react";
import { UI_BUTTON_BASE } from "./styles.ts";

/** Visual button variants with accessible contrast on light canvas. */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

/** Props for the accessible AirWise Button primitive. */
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--aw-accent)] text-[var(--aw-accent-text)] hover:bg-[var(--aw-accent-hover)] border border-transparent",
  secondary:
    "bg-[var(--aw-surface)] text-[var(--aw-text)] border border-[var(--aw-border)] hover:bg-[var(--aw-surface-muted)]",
  ghost:
    "bg-transparent text-[var(--aw-text)] border border-transparent hover:bg-[var(--aw-surface-muted)]",
  danger:
    "bg-[var(--aw-danger-bg)] text-[var(--aw-danger-text)] border border-[var(--aw-danger-border)] hover:bg-red-100",
};

/** Accessible native button enforcing >=44px target size and single-line text. */
export function Button({
  variant = "primary",
  className = "",
  type = "button",
  children,
  ...rest
}: ButtonProps): ReactElement {
  const classes = `${UI_BUTTON_BASE} ${VARIANT_CLASSES[variant]} ${className}`.trim();
  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
}
