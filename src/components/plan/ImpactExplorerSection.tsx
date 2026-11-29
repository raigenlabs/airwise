import type { ReactElement } from "react";
import {
  BREATHING_MULTIPLIERS,
  COMMUTE_EMISSIONS_G_PER_KM,
  COMMUTE_FACTORS,
  COOKING_SOURCE_MULTIPLIERS,
  ENVIRONMENT_FACTORS,
  HEATING_SOURCE_MULTIPLIERS,
  MASK_FACTORS,
  OTHER_INDOOR_ENVIRONMENT_FACTOR,
} from "@shared/constants.ts";
import type { ExposurePlan, SelectionEvaluation } from "@shared/types.ts";
import { Button } from "../ui/Button.tsx";
import { Card } from "../ui/Card.tsx";
import { UI_TABLE_CELL, UI_TABLE_HEADER } from "../ui/styles.ts";

/** Props for live client-side Choice Impact Explorer. */
export interface ImpactExplorerSectionProps {
  plan: ExposurePlan;
  evaluation: SelectionEvaluation;
  communitySize: number;
  onToggleAction: (id: string) => void;
  onClearSelected: () => void;
}

function ImpactSummaryStrip({
  plan,
  evaluation,
  communitySize,
}: {
  plan: ExposurePlan;
  evaluation: SelectionEvaluation;
  communitySize: number;
}): ReactElement {
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="mt-4 grid gap-3 rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-surface-muted)] p-4 sm:grid-cols-3"
    >
      <div>
        <p className="text-xs text-[var(--aw-text-muted)]">Daily Exposure Index</p>
        <p className="mt-1 text-lg font-bold tabular-nums text-[var(--aw-text)]">
          {evaluation.combinedExposure.totalEI}{" "}
          <span className="text-xs font-normal text-[var(--aw-text-muted)]">
            (from {plan.baselineExposure.totalEI})
          </span>
        </p>
      </div>
      <div>
        <p className="text-xs text-[var(--aw-text-muted)]">Exposure reduction</p>
        <p className="mt-1 text-lg font-bold tabular-nums text-[var(--aw-accent)]">
          -{evaluation.eiReductionPercent}% ({evaluation.eiReduction} EI)
        </p>
      </div>
      <div>
        <p className="text-xs text-[var(--aw-text-muted)]">
          Avoided CO₂e ({communitySize} household{communitySize === 1 ? "" : "s"}/wk)
        </p>
        <p className="mt-1 text-lg font-bold tabular-nums text-[var(--aw-accent)]">
          -{evaluation.weeklyKgSaved} kg/wk
        </p>
      </div>
    </div>
  );
}

function ActionToggleGrid({
  plan,
  evaluation,
  onToggleAction,
}: {
  plan: ExposurePlan;
  evaluation: SelectionEvaluation;
  onToggleAction: (id: string) => void;
}): ReactElement {
  return (
    <fieldset className="mt-5 space-y-2">
      <legend className="text-sm font-medium text-[var(--aw-text)]">Select actions to combine</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {plan.actions.map((action) => {
          const checked = evaluation.selectedIds.includes(action.id);
          const excluded = evaluation.excludedIds.includes(action.id);
          return (
            <label
              key={action.id}
              className={`flex min-h-[44px] items-center gap-2.5 rounded-lg border border-[var(--aw-divider)] px-3 py-2 text-sm ${
                excluded ? "cursor-not-allowed opacity-55" : "cursor-pointer hover:bg-[var(--aw-surface-muted)]"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={excluded}
                onChange={() => onToggleAction(action.id)}
              />
              <span className="flex-1 text-[var(--aw-text)]">{action.title}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function ExposureBreakdownTable({
  plan,
  evaluation,
}: {
  plan: ExposurePlan;
  evaluation: SelectionEvaluation;
}): ReactElement {
  const maxBlockEi = Math.max(1, ...plan.baselineExposure.blocks.map((b) => b.exposureIndex));
  return (
    <div className="mt-6 overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <caption className="mb-2 text-left text-xs font-semibold text-[var(--aw-text-muted)]">
          4-block daily exposure breakdown
        </caption>
        <thead>
          <tr>
            <th scope="col" className={UI_TABLE_HEADER}>Activity block</th>
            <th scope="col" className={UI_TABLE_HEADER}>Hours</th>
            <th scope="col" className={UI_TABLE_HEADER}>Baseline EI</th>
            <th scope="col" className={UI_TABLE_HEADER}>With plan EI</th>
            <th scope="col" className={UI_TABLE_HEADER}>Comparison</th>
          </tr>
        </thead>
        <tbody>
          {evaluation.combinedExposure.blocks.map((block, idx) => {
            const baseVal = plan.baselineExposure.blocks[idx]?.exposureIndex ?? block.exposureIndex;
            const widthPct = Math.min(100, Math.round((block.exposureIndex / maxBlockEi) * 100));
            return (
              <tr key={block.block}>
                <td className={UI_TABLE_CELL}>{block.label}</td>
                <td className={`${UI_TABLE_CELL} tabular-nums`}>{block.hours}h</td>
                <td className={`${UI_TABLE_CELL} tabular-nums`}>{baseVal}</td>
                <td className={`${UI_TABLE_CELL} font-semibold tabular-nums`}>{block.exposureIndex}</td>
                <td className={`${UI_TABLE_CELL} min-w-[120px]`}>
                  <div className="h-2.5 w-full rounded bg-[var(--aw-surface-muted)]" aria-hidden="true">
                    <div className="h-2.5 rounded bg-[var(--aw-accent)]" style={{ width: `${widthPct}%` }} />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function HowWeCalculateDetails(): ReactElement {
  return (
    <details className="mt-5 rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-bg)] p-4">
      <summary className="cursor-pointer text-sm font-semibold text-[var(--aw-text)]">
        How we calculate exposure and emissions
      </summary>
      <div className="mt-3 space-y-2 text-xs text-[var(--aw-text-muted)]">
        <p>
          All numbers are adjustable planning assumptions, not clinical or personal dosimetry measurements.
          Daily Exposure Index sums AQI × hours × breathing rate × protection across 4 blocks (capped at 24h):
        </p>
        <p>
          Home factors: windows open {ENVIRONMENT_FACTORS.windowsOpen}, closed {ENVIRONMENT_FACTORS.windowsClosed},
          DIY MERV-13 {ENVIRONMENT_FACTORS.closedWithDiyFilter}, HEPA {ENVIRONMENT_FACTORS.closedWithHepa}.
          Other indoor buildings use {OTHER_INDOOR_ENVIRONMENT_FACTOR}.
        </p>
        <p>
          Masks: none {MASK_FACTORS.none}, surgical/cloth {MASK_FACTORS.surgical}, N95/KN95 {MASK_FACTORS.n95}.
          Breathing rates: rest {BREATHING_MULTIPLIERS.rest}, light {BREATHING_MULTIPLIERS.light},
          moderate {BREATHING_MULTIPLIERS.moderate}, vigorous {BREATHING_MULTIPLIERS.vigorous}.
        </p>
        <p>
          Indoor sources: gas cooking {COOKING_SOURCE_MULTIPLIERS.gas}, biomass cooking {COOKING_SOURCE_MULTIPLIERS.biomass},
          biomass/coal heating {HEATING_SOURCE_MULTIPLIERS.biomassOrCoal} (combined cap 1.6).
          Commute exposure factors: car {COMMUTE_FACTORS.car}, metro {COMMUTE_FACTORS.metro}, bus {COMMUTE_FACTORS.bus},
          walk/cycle {COMMUTE_FACTORS.walk}.
        </p>
        <p>
          Commute emissions (g CO₂e/km): car {COMMUTE_EMISSIONS_G_PER_KM.car}, auto {COMMUTE_EMISSIONS_G_PER_KM.autoRickshaw},
          two-wheeler {COMMUTE_EMISSIONS_G_PER_KM.twoWheeler}, bus {COMMUTE_EMISSIONS_G_PER_KM.bus},
          metro {COMMUTE_EMISSIONS_G_PER_KM.metro}, walk/cycle {COMMUTE_EMISSIONS_G_PER_KM.walk} × 5 workdays × community households.
        </p>
      </div>
    </details>
  );
}

/** Live client-side Choice Impact Explorer with mutual exclusions and 4-block breakdown table. */
export function ImpactExplorerSection({
  plan,
  evaluation,
  communitySize,
  onToggleAction,
  onClearSelected,
}: ImpactExplorerSectionProps): ReactElement {
  return (
    <Card as="section" ariaLabelledBy="impact-explorer-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="impact-explorer-heading" className="text-base font-semibold text-[var(--aw-text)]">
            Choice Impact Explorer
          </h3>
          <p className="mt-1 text-xs text-[var(--aw-text-muted)]">
            Toggle actions together to compare combined exposure and avoided CO₂e without double counting.
          </p>
        </div>
        {evaluation.selectedIds.length > 0 ? (
          <Button variant="secondary" onClick={onClearSelected}>
            Clear selection
          </Button>
        ) : null}
      </div>

      <ImpactSummaryStrip plan={plan} evaluation={evaluation} communitySize={communitySize} />
      <ActionToggleGrid plan={plan} evaluation={evaluation} onToggleAction={onToggleAction} />
      <ExposureBreakdownTable plan={plan} evaluation={evaluation} />
      <HowWeCalculateDetails />
    </Card>
  );
}
