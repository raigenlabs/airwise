/** Indoor air quality interventions for ventilation, filtration, cooking, and dust control. */

import type { AirContext, EngineInputs, HouseholdProfile, InterventionSpec } from "../types.ts";

const ID_RUN_HEPA = "run-hepa-purifier";
const ID_DIY_FILTER = "diy-box-fan-filter";
const ID_CLEAN_COOKING = "switch-clean-cooking";

/** Indoor air quality hacks registry. */
export const INDOOR_INTERVENTIONS: readonly InterventionSpec[] = [
  {
    id: "ventilate-best-window-only",
    title: "Ventilate only in the cleanest 2-hour window and keep windows closed otherwise",
    group: "indoor",
    scope: "household",
    effort: 1,
    cost: "free",
    exposureQuantified: true,
    emissionsQuantified: false,
    excludes: [],
    rationaleTemplate:
      "Closing windows during smog peaks prevents outdoor haze from building up indoors while preserving short clean-air airing.",
    appliesWhen: (profile: HouseholdProfile, ctx: AirContext): boolean =>
      profile.windowsHabit === "open" && ctx.tier !== "good",
    apply: (inputs: EngineInputs): EngineInputs => ({
      ...inputs,
      homeEnvironment: inputs.homeEnvironment === "windowsOpen" ? "windowsClosed" : inputs.homeEnvironment,
    }),
  },
  {
    id: ID_RUN_HEPA,
    title: "Run a properly sized HEPA air purifier in main living spaces",
    group: "indoor",
    scope: "household",
    effort: 2,
    cost: "high",
    exposureQuantified: true,
    emissionsQuantified: false,
    excludes: [ID_DIY_FILTER],
    rationaleTemplate:
      "True HEPA filtration continuously traps fine indoor particles when windows remain closed.",
    safetyNote: "Match room CADR size and avoid ionizers or ozone-generating air cleaners.",
    appliesWhen: (profile: HouseholdProfile, ctx: AirContext): boolean =>
      profile.purifier !== "hepa" && ctx.tier !== "good",
    apply: (inputs: EngineInputs): EngineInputs => ({
      ...inputs,
      homeEnvironment: "closedWithHepa",
    }),
  },
  {
    id: ID_DIY_FILTER,
    title: "Build and run a MERV-13 DIY box-fan air filter",
    group: "indoor",
    scope: "household",
    effort: 2,
    cost: "low",
    exposureQuantified: true,
    emissionsQuantified: false,
    excludes: [ID_RUN_HEPA],
    rationaleTemplate:
      "A sealed MERV-13 filter taped to a modern box fan offers an affordable way to reduce indoor PM2.5.",
    safetyNote: "Use a safety-fused modern fan and never leave DIY units running unattended overnight.",
    appliesWhen: (profile: HouseholdProfile, ctx: AirContext): boolean =>
      profile.purifier === "none" && ctx.tier !== "good",
    apply: (inputs: EngineInputs): EngineInputs => ({
      ...inputs,
      homeEnvironment: "closedWithDiyFilter",
    }),
  },
  {
    id: "cooking-hood-avoid-frying",
    title: "Use a vented cooking hood and skip high-smoke frying on smog days",
    group: "indoor",
    scope: "household",
    effort: 1,
    cost: "free",
    exposureQuantified: true,
    emissionsQuantified: false,
    excludes: [ID_CLEAN_COOKING],
    rationaleTemplate:
      "Vented exhaust and lower-temperature cooking cut indoor combustion particles and cooking fumes.",
    appliesWhen: (profile: HouseholdProfile): boolean =>
      profile.cookingFuel !== "electric",
    apply: (inputs: EngineInputs): EngineInputs => ({
      ...inputs,
      cookingFuel: "electric",
    }),
  },
  {
    id: "no-indoor-burning",
    title: "Eliminate indoor burning such as incense, candles, and smoke sticks",
    group: "indoor",
    scope: "household",
    effort: 1,
    cost: "free",
    exposureQuantified: false,
    emissionsQuantified: false,
    excludes: [],
    rationaleTemplate:
      "Even brief indoor burning releases fine soot that lingers for hours when winter windows stay shut.",
    appliesWhen: (_profile: HouseholdProfile, ctx: AirContext): boolean => ctx.tier !== "good",
    apply: (inputs: EngineInputs): EngineInputs => inputs,
  },
  {
    id: "damp-mop-not-sweep",
    title: "Damp-mop hard floors instead of dry sweeping",
    group: "indoor",
    scope: "household",
    effort: 1,
    cost: "free",
    exposureQuantified: false,
    emissionsQuantified: false,
    excludes: [],
    rationaleTemplate:
      "Dry brooms kick settled ash and dust back into breathing height; damp mopping captures particles without resuspension.",
    appliesWhen: (_profile: HouseholdProfile, ctx: AirContext): boolean => ctx.tier !== "good",
    apply: (inputs: EngineInputs): EngineInputs => inputs,
  },
];
