import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildPlan, evaluateSelection } from "@shared/engine.ts";
import { ALL_INTERVENTIONS } from "@shared/interventions.ts";
import type { AirContext } from "@shared/types.ts";
import { makeProfile, makeReading } from "../helpers/factories.ts";

function makeAirContext(aqi = 240, tier: AirContext["tier"] = "very_unhealthy"): AirContext {
  const reading = makeReading({ currentAqi: aqi });
  return {
    currentAqi: aqi,
    aqiDay: 160,
    tier,
    bestWindow: { startTime: "2026-11-29T12:00", endTime: "2026-11-29T14:00", meanAqi: 90 },
    worstWindow: { startTime: "2026-11-29T07:00", endTime: "2026-11-29T09:00", meanAqi: 240 },
    hourly: reading.hourly,
  };
}

describe("interventions and exposure engine", () => {
  it("contains all 16 domain interventions and tests appliesWhen/apply across profiles", () => {
    assert.equal(ALL_INTERVENTIONS.length, 16);

    const highRiskProfile = makeProfile({
      sensitivities: {
        children: true,
        olderAdults: false,
        respiratoryOrHeart: false,
        pregnancy: false,
      },
      commuteMode: "car",
      commuteMinutes: 30,
      outdoorMinutes: 45,
      windowsHabit: "open",
      purifier: "none",
      cookingFuel: "biomass",
      heating: "biomassOrCoal",
      maskType: "none",
      communitySize: 5,
    });

    const plan = buildPlan(highRiskProfile, makeAirContext(240, "hazardous"));
    assert.equal(plan.tier, "hazardous");
    assert.ok(plan.warnings.length >= 2);

    const ids = new Set(plan.actions.map((a) => a.id));
    assert.ok(ids.has("move-exercise-best-window"));
    assert.ok(ids.has("move-exercise-indoors"));
    assert.ok(ids.has("wear-n95-outdoors"));
    assert.ok(ids.has("work-learn-home-hazardous"));
    assert.ok(ids.has("ventilate-best-window-only"));
    assert.ok(ids.has("run-hepa-purifier"));
    assert.ok(ids.has("diy-box-fan-filter"));
    assert.ok(ids.has("cooking-hood-avoid-frying"));
    assert.ok(ids.has("no-indoor-burning"));
    assert.ok(ids.has("damp-mop-not-sweep"));
    assert.ok(ids.has("switch-commute-transit"));
    assert.ok(ids.has("carpool-school-run"));
    assert.ok(ids.has("switch-clean-cooking"));
    assert.ok(ids.has("switch-electric-heating"));
    assert.ok(ids.has("community-no-waste-burning"));

    // Cycling applies on Good/Moderate short car trips
    const modPlan = buildPlan(
      makeProfile({ commuteMode: "car", commuteMinutes: 20 }),
      makeAirContext(80, "moderate"),
    );
    assert.ok(modPlan.actions.some((a) => a.id === "switch-commute-cycle"));
  });

  it("enforces mutual exclusions and avoids double counting combined impact", () => {
    const profile = makeProfile({
      commuteMode: "car",
      commuteMinutes: 60,
      outdoorMinutes: 60,
      windowsHabit: "open",
      purifier: "none",
      cookingFuel: "gas",
      maskType: "none",
      communitySize: 4,
    });
    const plan = buildPlan(profile, makeAirContext(220, "very_unhealthy"));

    // Selecting both mutually exclusive purifier actions keeps only the first and flags excludedIds
    const conflictEval = evaluateSelection(plan, ["run-hepa-purifier", "diy-box-fan-filter"]);
    assert.deepEqual(conflictEval.selectedIds, ["run-hepa-purifier"]);
    assert.ok(conflictEval.excludedIds.includes("diy-box-fan-filter"));

    // Combined EI reduction of overlapping home actions != naive sum of marginals
    const ventAction = plan.actions.find((a) => a.id === "ventilate-best-window-only");
    const hepaAction = plan.actions.find((a) => a.id === "run-hepa-purifier");
    assert.ok(ventAction && hepaAction);

    const combined = evaluateSelection(plan, ["ventilate-best-window-only", "run-hepa-purifier"]);
    const naiveSum = ventAction.marginalEIReduction + hepaAction.marginalEIReduction;
    assert.notEqual(combined.eiReduction, naiveSum);
    assert.ok(combined.eiReduction < naiveSum);
  });

  it("ranks quantified actions deterministically ahead of non-quantified actions and scales community emissions", () => {
    const singlePlan = buildPlan(makeProfile({ communitySize: 1 }), makeAirContext(180, "unhealthy"));
    const tenPlan = buildPlan(makeProfile({ communitySize: 10 }), makeAirContext(180, "unhealthy"));

    const singleTransit = singlePlan.actions.find((a) => a.id === "switch-commute-transit");
    const tenTransit = tenPlan.actions.find((a) => a.id === "switch-commute-transit");
    assert.ok(singleTransit && tenTransit);
    assert.ok(Math.abs(tenTransit.marginalWeeklyKgSaved - singleTransit.marginalWeeklyKgSaved * 10) < 0.05);

    // Unquantified actions sit after quantified ones
    const firstUnquantIdx = singlePlan.actions.findIndex(
      (a) => !a.exposureQuantified && !a.emissionsQuantified,
    );
    const lastQuantIdx = singlePlan.actions.reduce(
      (last, a, idx) => (a.exposureQuantified || a.emissionsQuantified ? idx : last),
      -1,
    );
    assert.ok(firstUnquantIdx > lastQuantIdx);
  });
});
