import { useCallback, useEffect, useMemo, useState } from "react";
import { computeMeanAqi } from "@shared/aqi.ts";
import { DAYTIME_WINDOW_BOUNDS, RECOMMENDED_WINDOW_HOURS } from "@shared/constants.ts";
import { buildPlan, evaluateSelection } from "@shared/engine.ts";
import { computeRiskTier } from "@shared/risk.ts";
import type {
  AirContext,
  AirQualityReading,
  ExposurePlan,
  HouseholdProfile,
  SelectionEvaluation,
} from "@shared/types.ts";
import { findWindow } from "@shared/window.ts";
import type { AiContextPayload } from "@shared/validationAi.ts";
import { loadSelectedIds, saveSelectedIds } from "../state/storage.ts";

/** Combined memoized engine outputs and client-side selection controls. */
export interface UseEngineResult {
  plan: ExposurePlan | null;
  evaluation: SelectionEvaluation | null;
  selectedIds: string[];
  toggleAction: (id: string) => void;
  clearSelected: () => void;
  aiContext: AiContextPayload | null;
}

function deriveExposurePlan(
  profile: HouseholdProfile,
  reading: AirQualityReading | null,
): ExposurePlan | null {
  if (!reading) {
    return null;
  }
  const risk = computeRiskTier(reading.currentAqi, profile.sensitivities);
  if (!risk) {
    return null;
  }
  const aqiDay = computeMeanAqi(reading.hourly, reading.currentAqi);
  const bestWindow = findWindow(
    reading.hourly,
    RECOMMENDED_WINDOW_HOURS,
    DAYTIME_WINDOW_BOUNDS,
    "best",
  );
  const worstWindow = findWindow(
    reading.hourly,
    RECOMMENDED_WINDOW_HOURS,
    DAYTIME_WINDOW_BOUNDS,
    "worst",
  );
  const ctx: AirContext = {
    currentAqi: reading.currentAqi,
    aqiDay,
    tier: risk.tier,
    bestWindow,
    worstWindow,
    hourly: reading.hourly,
  };
  return buildPlan(profile, ctx);
}

function deriveAiContext(
  plan: ExposurePlan | null,
  reading: AirQualityReading | null,
  profile: HouseholdProfile,
  selectedIds: string[],
): AiContextPayload | null {
  if (!plan || !reading) {
    return null;
  }
  const locationLabel =
    [reading.location.name, reading.location.country].filter(Boolean).join(", ") || "Selected area";
  return {
    locationLabel,
    currentAqi: reading.currentAqi,
    tier: plan.tier,
    bestWindow: plan.bestWindow,
    worstWindow: plan.worstWindow,
    sensitivities: profile.sensitivities,
    actions: plan.actions.map((a) => ({ id: a.id, title: a.title, group: a.group })),
    selectedIds,
  };
}

/** Derive deterministic ExposurePlan, windows, and live Impact Explorer evaluation. */
export function useEngine(
  profile: HouseholdProfile,
  reading: AirQualityReading | null,
): UseEngineResult {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => loadSelectedIds());

  useEffect(() => {
    saveSelectedIds(selectedIds);
  }, [selectedIds]);

  const plan = useMemo(() => deriveExposurePlan(profile, reading), [profile, reading]);

  const evaluation = useMemo(
    () => (plan ? evaluateSelection(plan, selectedIds) : null),
    [plan, selectedIds],
  );

  const toggleAction = useCallback((id: string): void => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }, []);

  const clearSelected = useCallback((): void => {
    setSelectedIds([]);
  }, []);

  const activeSelectedIds = evaluation ? evaluation.selectedIds : selectedIds;
  const aiContext = useMemo(
    () => deriveAiContext(plan, reading, profile, activeSelectedIds),
    [plan, reading, profile, activeSelectedIds],
  );

  return {
    plan,
    evaluation,
    selectedIds: activeSelectedIds,
    toggleAction,
    clearSelected,
    aiContext,
  };
}
