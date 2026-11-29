import { useState, type ReactElement } from "react";
import { MEDICAL_DISCLAIMER } from "@shared/constants.ts";
import { Button } from "../ui/Button.tsx";
import { UI_NAV_BUTTON } from "../ui/styles.ts";

/** Top-level AirWise workspace sections. */
export type AppSectionId = "air" | "profile" | "plan" | "ai";

/** Ordered navigation items for the header nav. */
export const APP_SECTIONS: ReadonlyArray<{ id: AppSectionId; label: string; title: string }> = [
  { id: "air", label: "Air Now", title: "Air Now — AirWise" },
  { id: "profile", label: "Household", title: "Household Profile — AirWise" },
  { id: "plan", label: "Plan & Impact", title: "Action Plan & Impact — AirWise" },
  { id: "ai", label: "Briefing & Chat", title: "Briefing & Assistant — AirWise" },
];

/** Props for HeaderNav shell bar. */
export interface HeaderNavProps {
  activeSection: AppSectionId;
  onSelectSection: (section: AppSectionId) => void;
  onClearAllData: () => void;
}

function ClearDataControl({ onClearAllData }: { onClearAllData: () => void }): ReactElement {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="flex items-center gap-2 no-print">
      {confirmClear ? (
        <>
          <Button
            variant="danger"
            onClick={() => {
              onClearAllData();
              setConfirmClear(false);
            }}
          >
            Confirm clear
          </Button>
          <Button variant="ghost" onClick={() => setConfirmClear(false)}>
            Cancel
          </Button>
        </>
      ) : (
        <Button variant="secondary" onClick={() => setConfirmClear(true)}>
          Clear my data
        </Button>
      )}
    </div>
  );
}

/** 3-zone top navigation bar with skip link and inline two-step data reset. */
export function HeaderNav({
  activeSection,
  onSelectSection,
  onClearAllData,
}: HeaderNavProps): ReactElement {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--aw-surface)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--aw-text)] focus:shadow"
      >
        Skip to main content
      </a>
      <header className="border-b border-[var(--aw-divider)] bg-[var(--aw-surface)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex flex-col">
            <span className="text-lg font-bold tracking-tight text-[var(--aw-text)]">AirWise</span>
            <span className="text-xs text-[var(--aw-text-muted)]">Urban smog & exposure guide</span>
          </div>

          <nav aria-label="AirWise sections" className="flex flex-wrap items-center gap-1">
            {APP_SECTIONS.map((item) => {
              const isCurrent = item.id === activeSection;
              const activeClass = isCurrent
                ? "border-[var(--aw-accent)] text-[var(--aw-accent)] font-semibold"
                : "border-transparent text-[var(--aw-text-muted)] hover:text-[var(--aw-text)]";
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={() => onSelectSection(item.id)}
                  className={`${UI_NAV_BUTTON} ${activeClass}`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <ClearDataControl onClearAllData={onClearAllData} />
        </div>
      </header>
    </>
  );
}

/** Persistent non-medical footer notice required on all views. */
export function PersistentDisclaimerFooter(): ReactElement {
  return (
    <footer className="mt-10 border-t border-[var(--aw-divider)] bg-[var(--aw-surface)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-5 text-xs text-[var(--aw-text-muted)] sm:px-6">
        <p className="font-semibold text-[var(--aw-text)]">{MEDICAL_DISCLAIMER}</p>
        <p>
          Household preferences stay in this browser&apos;s local storage and are never saved in a user
          account. Air-quality values show live Open-Meteo data or manual entries with timestamps.
        </p>
      </div>
    </footer>
  );
}
