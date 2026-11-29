/** Sustainable low-emission alternatives for commuting, cooking, and home heating. */

import type { AirContext, EngineInputs, HouseholdProfile, InterventionSpec } from "../types.ts";

const ID_TRANSIT = "switch-commute-transit";
const ID_CYCLE = "switch-commute-cycle";
const ID_WORK_HOME = "work-learn-home-hazardous";
const ID_CARPOOL = "carpool-school-run";
const ID_COOK_HOOD = "cooking-hood-avoid-frying";

/** Sustainable alternatives registry. */
export const ALTERNATIVE_INTERVENTIONS: readonly InterventionSpec[] = [
  {
    id: ID_TRANSIT,
    title: "Shift daily commute from private vehicle to metro or bus",
    group: "alternatives",
    scope: "household",
    effort: 2,
    cost: "low",
    exposureQuantified: true,
    emissionsQuantified: true,
    excludes: [ID_WORK_HOME, ID_CARPOOL, ID_CYCLE],
    rationaleTemplate:
      "Public transit reduces per-person roadway emissions and lowers cabin exposure compared with open two-wheelers.",
    appliesWhen: (profile: HouseholdProfile): boolean =>
      profile.commuteMinutes > 0 &&
      (profile.commuteMode === "car" ||
        profile.commuteMode === "twoWheeler" ||
        profile.commuteMode === "autoRickshaw"),
    apply: (inputs: EngineInputs): EngineInputs => ({
      ...inputs,
      commuteMode: "metro",
    }),
  },
  {
    id: ID_CYCLE,
    title: "Replace short car trips with cycling on cleaner air days",
    group: "alternatives",
    scope: "household",
    effort: 2,
    cost: "free",
    exposureQuantified: true,
    emissionsQuantified: true,
    excludes: [ID_TRANSIT, ID_WORK_HOME, ID_CARPOOL],
    rationaleTemplate:
      "When air quality is Good or Moderate, swapping short car drives for cycling cuts tailpipe emissions to zero.",
    appliesWhen: (profile: HouseholdProfile, ctx: AirContext): boolean =>
      profile.commuteMinutes > 0 &&
      profile.commuteMinutes <= 30 &&
      profile.commuteMode === "car" &&
      (ctx.tier === "good" || ctx.tier === "moderate"),
    apply: (inputs: EngineInputs): EngineInputs => ({
      ...inputs,
      commuteMode: "cycle",
    }),
  },
  {
    id: "switch-clean-cooking",
    title: "Switch to electric or induction cooking",
    group: "alternatives",
    scope: "household",
    effort: 3,
    cost: "medium",
    exposureQuantified: true,
    emissionsQuantified: false,
    excludes: [ID_COOK_HOOD],
    rationaleTemplate:
      "Induction and electric burners eliminate indoor combustion nitrogen dioxide and fine soot at the source (emission benefit not quantified).",
    appliesWhen: (profile: HouseholdProfile): boolean =>
      profile.cookingFuel !== "electric",
    apply: (inputs: EngineInputs): EngineInputs => ({
      ...inputs,
      cookingFuel: "electric",
    }),
  },
  {
    id: "switch-electric-heating",
    title: "Replace biomass or coal space heating with electric heating",
    group: "alternatives",
    scope: "household",
    effort: 3,
    cost: "high",
    exposureQuantified: true,
    emissionsQuantified: false,
    excludes: [],
    rationaleTemplate:
      "Removing solid-fuel indoor heating prevents heavy indoor smoke buildup during cold winter nights (emission benefit not quantified).",
    appliesWhen: (profile: HouseholdProfile): boolean =>
      profile.heating === "biomassOrCoal",
    apply: (inputs: EngineInputs): EngineInputs => ({
      ...inputs,
      heating: "electric",
    }),
  },
];
