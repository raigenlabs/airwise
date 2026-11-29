import { memo, useState, type ReactElement } from "react";
import type { AiOutputSource, ExposurePlan, InterventionGroup, PlanExplainResponse, RankedAction } from "@shared/types.ts";
import type { AiContextPayload } from "@shared/validationAi.ts";
import { Button } from "../ui/Button.tsx";
import { Card } from "../ui/Card.tsx";
import { AiSourceLabel } from "../ui/StatusBadge.tsx";
import { UI_ALERT_BOX, UI_META_ROW } from "../ui/styles.ts";

/** Props for ActionPlanSection displaying the 3-group ranked action plan and optional AI rationales. */
export interface ActionPlanSectionProps {
  plan: ExposurePlan;
  aiContext: AiContextPayload;
  fetchImpl?: typeof fetch;
}

const GROUP_SECTIONS: ReadonlyArray<{ id: InterventionGroup; title: string; subtitle: string }> = [
  {
    id: "routine",
    title: "Low-emission routine",
    subtitle: "Timing shifts and mask habits that lower daily inhaled pollution.",
  },
  {
    id: "indoor",
    title: "Indoor air hacks",
    subtitle: "Filtration, sealing, and cleaner cooking/heating steps at home.",
  },
  {
    id: "alternatives",
    title: "Sustainable alternatives",
    subtitle: "Cleaner travel and shared community-scale steps that cut smog emissions.",
  },
];

const EFFORT_LABELS: Record<1 | 2 | 3, string> = {
  1: "Low effort",
  2: "Moderate effort",
  3: "High effort",
};

const COST_LABELS: Record<RankedAction["cost"], string> = {
  free: "Free",
  low: "Low cost",
  medium: "Medium cost",
  high: "High cost",
};

function formatImpactLine(action: RankedAction): string {
  const eiPart = action.exposureQuantified
    ? `-${action.marginalEIReductionPercent}% exposure`
    : "Exposure impact not quantified";
  const co2Part = action.emissionsQuantified
    ? `-${action.marginalWeeklyKgSaved} kg CO₂e/wk`
    : "Emissions impact not quantified";
  return `${eiPart} · ${co2Part}`;
}

const ActionRow = memo(function ActionRow({
  action,
  aiRationale,
}: {
  action: RankedAction;
  aiRationale?: string;
}): ReactElement {
  const scopeText = action.scope === "community" ? "Community scale" : "Household scale";
  return (
    <li className="rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-bg)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="text-sm font-semibold text-[var(--aw-text)]">{action.title}</h4>
        <span className="text-xs font-semibold tabular-nums text-[var(--aw-accent)]">
          {formatImpactLine(action)}
        </span>
      </div>
      <div className={`mt-1 ${UI_META_ROW}`}>
        <span>{scopeText}</span>
        <span>{EFFORT_LABELS[action.effort]}</span>
        <span>{COST_LABELS[action.cost]}</span>
      </div>
      <p className="mt-2 text-sm text-[var(--aw-text)]">{aiRationale ?? action.rationaleTemplate}</p>
      {action.safetyNote ? (
        <p className="mt-2 text-xs text-[var(--aw-text-muted)]">Note: {action.safetyNote}</p>
      ) : null}
    </li>
  );
});

function ActionGroupsList({
  actions,
  rationales,
}: {
  actions: RankedAction[];
  rationales: Record<string, string>;
}): ReactElement {
  return (
    <div className="mt-5 space-y-6">
      {GROUP_SECTIONS.map((group) => {
        const items = actions.filter((a) => a.group === group.id);
        return (
          <div key={group.id}>
            <h4 className="text-sm font-semibold text-[var(--aw-text)]">{group.title}</h4>
            <p className="text-xs text-[var(--aw-text-muted)]">{group.subtitle}</p>
            {items.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--aw-text-muted)]">
                No additional actions needed in this group for your current setup.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {items.map((action) => (
                  <ActionRow key={action.id} action={action} aiRationale={rationales[action.id]} />
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Ranked 3-group intervention plan with on-demand AI rationale personalization. */
export function ActionPlanSection({
  plan,
  aiContext,
  fetchImpl = fetch,
}: ActionPlanSectionProps): ReactElement {
  const [rationales, setRationales] = useState<Record<string, string>>({});
  const [source, setSource] = useState<AiOutputSource | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePersonalize = async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchImpl("/api/plan-explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context: aiContext }),
      });
      if (!res.ok) {
        setError("Could not personalize explanations right now; showing engine templates.");
        return;
      }
      const data = (await res.json()) as PlanExplainResponse;
      setRationales(data.rationales);
      setSource(data.source);
    } catch {
      setError("Could not personalize explanations right now; showing engine templates.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card as="section" ariaLabelledBy="action-plan-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="action-plan-heading" className="text-base font-semibold text-[var(--aw-text)]">
            Tailored Action Plan
          </h3>
          <p className="mt-1 text-xs text-[var(--aw-text-muted)]">
            Grouped into low-emission routine, indoor air hacks, and sustainable alternatives.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {source ? <AiSourceLabel source={source} /> : null}
          <Button type="button" variant="secondary" disabled={loading} onClick={() => void handlePersonalize()}>
            {loading ? "Personalizing..." : "Personalize reasons"}
          </Button>
        </div>
      </div>

      {error ? (
        <p role="alert" className={`mt-3 ${UI_ALERT_BOX}`}>
          {error}
        </p>
      ) : null}

      <ActionGroupsList actions={plan.actions} rationales={rationales} />
    </Card>
  );
}
