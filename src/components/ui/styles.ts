/** Shared Tailwind class combinations to avoid repeated utility strings across UI components. */

export const UI_CARD =
  "rounded-xl border border-[var(--aw-divider)] bg-[var(--aw-surface)] p-5 sm:p-6";

export const UI_INPUT =
  "w-full min-h-[44px] rounded-lg border border-[var(--aw-border)] bg-[var(--aw-surface)] px-3 py-2 text-base text-[var(--aw-text)]";

export const UI_BUTTON_BASE =
  "inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

export const UI_NAV_BUTTON =
  "inline-flex min-h-[44px] items-center px-3 py-2 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer";

export const UI_TABLE_HEADER =
  "border-b border-[var(--aw-divider)] px-3 py-2 text-left text-xs font-semibold text-[var(--aw-text-muted)]";

export const UI_TABLE_CELL =
  "border-b border-[var(--aw-surface-muted)] px-3 py-2 text-sm text-[var(--aw-text)]";

export const UI_SECTION_HEADING =
  "text-xl font-semibold tracking-tight text-[var(--aw-text)] focus:outline-none";

export const UI_META_ROW =
  "flex flex-wrap items-center gap-2 text-xs text-[var(--aw-text-muted)]";

export const UI_ALERT_BOX =
  "rounded-lg border border-[var(--aw-danger-border)] bg-[var(--aw-danger-bg)] p-4 text-sm text-[var(--aw-danger-text)]";
