import type { ReactElement } from "react";
import type { ExposurePlan, TimeWindow } from "@shared/types.ts";
import { Card } from "../ui/Card.tsx";
import { AqiStatusBadge } from "../ui/StatusBadge.tsx";

/** Props for RiskAndWindowsCard displaying deterministic risk tier and 2-hour windows. */
export interface RiskAndWindowsCardProps {
  plan: ExposurePlan | null;
}

function formatWindowRange(win: TimeWindow | null): string {
  if (!win) {
    return "Not available without 24-hour forecast data.";
  }
  const startHour = win.startTime.slice(11, 16);
  const endHour = win.endTime.slice(11, 16);
  return `${startHour}–${endHour} (mean AQI ${win.meanAqi})`;
}

function WindowSummaryGrid({ plan }: { plan: ExposurePlan }): ReactElement {
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <div className="rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-surface-muted)] p-3">
        <p className="text-xs font-semibold text-[var(--aw-text-muted)]">
          Best 2-hour window (06:00–22:00)
        </p>
        <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--aw-text)]">
          {formatWindowRange(plan.bestWindow)}
        </p>
      </div>
      <div className="rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-surface-muted)] p-3">
        <p className="text-xs font-semibold text-[var(--aw-text-muted)]">
          Worst 2-hour window (06:00–22:00)
        </p>
        <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--aw-text)]">
          {formatWindowRange(plan.worstWindow)}
        </p>
      </div>
    </div>
  );
}

/** Deterministic risk tier, household guidance, warnings, and best/worst 2-hour daytime windows. */
export function RiskAndWindowsCard({ plan }: RiskAndWindowsCardProps): ReactElement {
  if (!plan) {
    return (
      <Card as="section" ariaLabelledBy="risk-windows-heading">
        <h3 id="risk-windows-heading" className="text-base font-semibold text-[var(--aw-text)]">
          Today&apos;s Risk & Best Hours
        </h3>
        <p className="mt-2 text-sm text-[var(--aw-text-muted)]">
          Search for your location or enter an AQI reading above to see your household risk tier,
          guidance, and best daytime hours for ventilation or errands.
        </p>
      </Card>
    );
  }

  return (
    <Card as="section" ariaLabelledBy="risk-windows-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="risk-windows-heading" className="text-base font-semibold text-[var(--aw-text)]">
          Today&apos;s Risk & Best Hours
        </h3>
        <AqiStatusBadge category={plan.tier} />
      </div>

      {plan.sensitiveBumped ? (
        <p className="mt-2 text-xs font-medium text-[var(--aw-text-muted)]">
          Elevated one tier above ambient air category because sensitive household members are selected.
        </p>
      ) : null}

      <p className="mt-3 text-sm font-medium text-[var(--aw-text)]">{plan.guidance.headline}</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-bg)] p-3">
          <p className="text-xs font-semibold text-[var(--aw-text-muted)]">Outdoor routine</p>
          <p className="mt-1 text-sm text-[var(--aw-text)]">{plan.guidance.outdoorAdvice}</p>
        </div>
        <div className="rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-bg)] p-3">
          <p className="text-xs font-semibold text-[var(--aw-text-muted)]">Indoor air</p>
          <p className="mt-1 text-sm text-[var(--aw-text)]">{plan.guidance.indoorAdvice}</p>
        </div>
        <div className="rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-bg)] p-3">
          <p className="text-xs font-semibold text-[var(--aw-text-muted)]">Mask guidance</p>
          <p className="mt-1 text-sm text-[var(--aw-text)]">{plan.guidance.maskAdvice}</p>
        </div>
      </div>

      <WindowSummaryGrid plan={plan} />

      {plan.warnings.length > 0 ? (
        <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-[var(--aw-danger-text)]">
          {plan.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
