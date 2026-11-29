/** Household risk tier computation applying sensitivity escalation and template guidance. */

import { classifyAqi } from "./aqi.ts";
import { TIER_GUIDANCE } from "./data/guidance.ts";
import type { AqiCategoryId, RiskTier, SensitivityFlag, TierGuidance } from "./types.ts";

const TIER_ORDER: readonly RiskTier[] = [
  "good",
  "moderate",
  "usg",
  "unhealthy",
  "very_unhealthy",
  "hazardous",
];

/** Result of evaluating effective household risk tier from AQI and sensitivity flags. */
export interface RiskEvaluation {
  tier: RiskTier;
  baseCategory: AqiCategoryId;
  sensitiveBumped: boolean;
}

/** Return true if any household sensitivity flag is enabled. */
export function hasSensitiveHouseholdMember(
  sensitivities: Record<SensitivityFlag, boolean>,
): boolean {
  return (
    sensitivities.children ||
    sensitivities.olderAdults ||
    sensitivities.respiratoryOrHeart ||
    sensitivities.pregnancy
  );
}

/** Compute effective risk tier, escalating one tier from Moderate+ for sensitive households. */
export function computeRiskTier(
  aqi: number | null | undefined,
  sensitivities: Record<SensitivityFlag, boolean>,
): RiskEvaluation | null {
  const baseCategory = classifyAqi(aqi);
  if (baseCategory === null) {
    return null;
  }
  const sensitive = hasSensitiveHouseholdMember(sensitivities);
  const idx = TIER_ORDER.indexOf(baseCategory);
  const shouldBump = sensitive && idx >= 1 && idx < TIER_ORDER.length - 1;
  const effectiveIdx = shouldBump ? idx + 1 : idx;
  const tier = TIER_ORDER[effectiveIdx] ?? baseCategory;
  return {
    tier,
    baseCategory,
    sensitiveBumped: tier !== baseCategory,
  };
}

/** Look up deterministic guidance text for a risk tier. */
export function getTierGuidance(tier: RiskTier): TierGuidance {
  return TIER_GUIDANCE[tier];
}
