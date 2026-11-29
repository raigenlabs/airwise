import type { ReactElement, RefObject } from "react";
import type { ExposurePlan, SelectionEvaluation } from "@shared/types.ts";
import type { AiContextPayload } from "@shared/validationAi.ts";
import { Card } from "../ui/Card.tsx";
import { UI_SECTION_HEADING } from "../ui/styles.ts";
import { ActionPlanSection } from "./ActionPlanSection.tsx";
import { ImpactExplorerSection } from "./ImpactExplorerSection.tsx";

/** Props for combined Plan & Impact section. */
export interface PlanAndImpactViewProps {
  headingRef?: RefObject<HTMLHeadingElement | null>;
  plan: ExposurePlan | null;
  evaluation: SelectionEvaluation | null;
  aiContext: AiContextPayload | null;
  communitySize: number;
  onToggleAction: (id: string) => void;
  onClearSelected: () => void;
  fetchImpl?: typeof fetch;
}

/** Combined Action Plan and live Choice Impact Explorer view. */
export function PlanAndImpactView({
  headingRef,
  plan,
  evaluation,
  aiContext,
  communitySize,
  onToggleAction,
  onClearSelected,
  fetchImpl,
}: PlanAndImpactViewProps): ReactElement {
  return (
    <div className="space-y-6">
      <h2 ref={headingRef} tabIndex={-1} className={UI_SECTION_HEADING}>
        Action Plan & Choice Impact
      </h2>

      {!plan || !evaluation || !aiContext ? (
        <Card>
          <p className="text-sm text-[var(--aw-text-muted)]">
            Select a location or enter a manual AQI reading in Air Now first to rank interventions
            and explore your combined exposure and emissions impact.
          </p>
        </Card>
      ) : (
        <>
          <ActionPlanSection plan={plan} aiContext={aiContext} fetchImpl={fetchImpl} />
          <ImpactExplorerSection
            plan={plan}
            evaluation={evaluation}
            communitySize={communitySize}
            onToggleAction={onToggleAction}
            onClearSelected={onClearSelected}
          />
        </>
      )}
    </div>
  );
}
