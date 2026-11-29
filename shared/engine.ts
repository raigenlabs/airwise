/** Pure Exposure Engine orchestrating risk tiering, action ranking, and combined impact selection. */

import { calculateEmissions } from "./emissions.ts";
import { buildBaselineInputs, calculateExposure } from "./exposure.ts";
import { ALL_INTERVENTIONS, INTERVENTION_MAP } from "./interventions.ts";
import { computeRiskTier, getTierGuidance } from "./risk.ts";
import type {
  AirContext,
  EngineInputs,
  ExposurePlan,
  HouseholdProfile,
  InterventionSpec,
  RankedAction,
  RiskTier,
  SelectionEvaluation,
} from "./types.ts";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function evaluateMarginalAction(
  spec: InterventionSpec,
  baselineInputs: EngineInputs,
  baseEI: number,
  baseWeeklyKg: number,
): RankedAction {
  const modifiedInputs = spec.apply(baselineInputs);
  const modifiedExposure = spec.exposureQuantified ? calculateExposure(modifiedInputs) : null;
  const modifiedEmissions = spec.emissionsQuantified
    ? calculateEmissions(
        modifiedInputs.commuteMode,
        modifiedInputs.commuteMinutes,
        modifiedInputs.communitySize,
      )
    : null;

  const marginalEIReduction = modifiedExposure
    ? round2(Math.max(0, baseEI - modifiedExposure.totalEI))
    : 0;
  const marginalEIReductionPercent =
    baseEI > 0 && marginalEIReduction > 0 ? round1((marginalEIReduction / baseEI) * 100) : 0;
  const marginalWeeklyKgSaved = modifiedEmissions
    ? round2(Math.max(0, baseWeeklyKg - modifiedEmissions.weeklyKgCommunity))
    : 0;

  return {
    id: spec.id,
    title: spec.title,
    group: spec.group,
    scope: spec.scope,
    effort: spec.effort,
    cost: spec.cost,
    exposureQuantified: spec.exposureQuantified,
    emissionsQuantified: spec.emissionsQuantified,
    marginalEIReduction,
    marginalEIReductionPercent,
    marginalWeeklyKgSaved,
    excludes: spec.excludes,
    rationaleTemplate: spec.rationaleTemplate,
    ...(spec.safetyNote ? { safetyNote: spec.safetyNote } : {}),
  };
}

function compareActions(a: RankedAction, b: RankedAction): number {
  const aQuant = a.exposureQuantified || a.emissionsQuantified;
  const bQuant = b.exposureQuantified || b.emissionsQuantified;
  if (aQuant !== bQuant) {
    return aQuant ? -1 : 1;
  }
  if (aQuant) {
    const scoreA = a.marginalEIReduction / a.effort;
    const scoreB = b.marginalEIReduction / b.effort;
    if (scoreB !== scoreA) {
      return scoreB - scoreA;
    }
    const emScoreA = a.marginalWeeklyKgSaved / a.effort;
    const emScoreB = b.marginalWeeklyKgSaved / b.effort;
    if (emScoreB !== emScoreA) {
      return emScoreB - emScoreA;
    }
  } else if (a.effort !== b.effort) {
    return a.effort - b.effort;
  }
  return a.id.localeCompare(b.id);
}

function buildWarnings(profile: HouseholdProfile, tier: RiskTier): string[] {
  const warnings: string[] = [];
  if (profile.sensitivities.children) {
    warnings.push("Children note: never place masks or face coverings on infants under 2 years old.");
  }
  if (profile.windowsHabit === "open" && tier !== "good" && tier !== "moderate") {
    warnings.push("Windows are currently set to open, allowing outdoor smog to infiltrate indoors.");
  }
  return warnings;
}

/** Build a complete deterministic exposure plan from a household profile and air context. */
export function buildPlan(profile: HouseholdProfile, airContext: AirContext): ExposurePlan {
  const risk = computeRiskTier(airContext.currentAqi, profile.sensitivities) ?? {
    tier: airContext.tier,
    baseCategory: airContext.tier,
    sensitiveBumped: false,
  };
  const guidance = getTierGuidance(risk.tier);
  const bestWindowAqi = airContext.bestWindow?.meanAqi ?? airContext.aqiDay;
  const baselineInputs = buildBaselineInputs(profile, airContext.aqiDay, bestWindowAqi);
  const baselineExposure = calculateExposure(baselineInputs);
  const baselineEmissions = calculateEmissions(
    baselineInputs.commuteMode,
    baselineInputs.commuteMinutes,
    baselineInputs.communitySize,
  );

  const applicable = ALL_INTERVENTIONS.filter((spec) => spec.appliesWhen(profile, airContext));
  const actions = applicable
    .map((spec) =>
      evaluateMarginalAction(
        spec,
        baselineInputs,
        baselineExposure.totalEI,
        baselineEmissions.weeklyKgCommunity,
      ),
    )
    .sort(compareActions);

  return {
    tier: risk.tier,
    baseCategory: risk.baseCategory,
    sensitiveBumped: risk.sensitiveBumped,
    guidance,
    bestWindow: airContext.bestWindow,
    worstWindow: airContext.worstWindow,
    aqiDay: airContext.aqiDay,
    baselineInputs,
    baselineExposure,
    baselineEmissions,
    actions,
    warnings: buildWarnings(profile, risk.tier),
  };
}

function resolveSelectedIds(
  availableIds: ReadonlySet<string>,
  rawSelectedIds: readonly string[],
): { selectedIds: string[]; excludedIds: string[] } {
  const selectedIds: string[] = [];
  const excludedSet = new Set<string>();

  for (const id of rawSelectedIds) {
    if (!availableIds.has(id) || selectedIds.includes(id) || excludedSet.has(id)) {
      continue;
    }
    selectedIds.push(id);
    const spec = INTERVENTION_MAP.get(id);
    for (const ex of spec?.excludes ?? []) {
      excludedSet.add(ex);
    }
  }
  return { selectedIds, excludedIds: Array.from(excludedSet) };
}

/** Evaluate combined exposure and emissions impact for a selected set of action IDs without double counting. */
export function evaluateSelection(
  plan: ExposurePlan,
  rawSelectedIds: readonly string[],
): SelectionEvaluation {
  const availableIds = new Set(plan.actions.map((a) => a.id));
  const { selectedIds, excludedIds } = resolveSelectedIds(availableIds, rawSelectedIds);

  let currentInputs = plan.baselineInputs;
  for (const id of selectedIds) {
    const spec = INTERVENTION_MAP.get(id);
    if (spec?.exposureQuantified) {
      currentInputs = spec.apply(currentInputs);
    }
  }

  const combinedExposure = calculateExposure(currentInputs);
  const combinedEmissions = calculateEmissions(
    currentInputs.commuteMode,
    currentInputs.commuteMinutes,
    currentInputs.communitySize,
  );

  const eiReduction = round2(Math.max(0, plan.baselineExposure.totalEI - combinedExposure.totalEI));
  const eiReductionPercent =
    plan.baselineExposure.totalEI > 0
      ? round1((eiReduction / plan.baselineExposure.totalEI) * 100)
      : 0;
  const weeklyKgSaved = round2(
    Math.max(0, plan.baselineEmissions.weeklyKgCommunity - combinedEmissions.weeklyKgCommunity),
  );
  const dailyGramsSaved = round1(
    Math.max(0, plan.baselineEmissions.dailyGramsPerHousehold - combinedEmissions.dailyGramsPerHousehold),
  );

  return {
    selectedIds,
    excludedIds,
    combinedExposure,
    combinedEmissions,
    eiReduction,
    eiReductionPercent,
    weeklyKgSaved,
    dailyGramsSaved,
  };
}
