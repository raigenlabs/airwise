/** Routine-based protective interventions for daily exercise, masks, and commuting schedules. */

import { HOURS_PER_DAY, MINUTES_PER_HOUR } from "../constants.ts";
import type { AirContext, EngineInputs, HouseholdProfile, InterventionSpec } from "../types.ts";

const ID_MOVE_WINDOW = "move-exercise-best-window";
const ID_MOVE_INDOORS = "move-exercise-indoors";
const ID_WORK_HOME = "work-learn-home-hazardous";
const ID_TRANSIT = "switch-commute-transit";
const ID_CARPOOL = "carpool-school-run";

function shiftOutdoorToHome(inputs: EngineInputs): EngineInputs {
  const commuteHours = inputs.commuteMinutes / MINUTES_PER_HOUR;
  const outdoorHours = inputs.outdoorMinutes / MINUTES_PER_HOUR;
  const maxHome = Math.max(0, HOURS_PER_DAY - commuteHours);
  return {
    ...inputs,
    outdoorMinutes: 0,
    hoursAtHome: Math.min(maxHome, inputs.hoursAtHome + outdoorHours),
  };
}

function shiftCommuteToHome(inputs: EngineInputs): EngineInputs {
  const commuteHours = inputs.commuteMinutes / MINUTES_PER_HOUR;
  const outdoorHours = inputs.outdoorMinutes / MINUTES_PER_HOUR;
  const maxHome = Math.max(0, HOURS_PER_DAY - outdoorHours);
  return {
    ...inputs,
    commuteMinutes: 0,
    hoursAtHome: Math.min(maxHome, inputs.hoursAtHome + commuteHours),
  };
}

/** Daily routine interventions registry. */
export const ROUTINE_INTERVENTIONS: readonly InterventionSpec[] = [
  {
    id: ID_MOVE_WINDOW,
    title: "Move outdoor exercise to the cleanest 2-hour window",
    group: "routine",
    scope: "household",
    effort: 1,
    cost: "free",
    exposureQuantified: true,
    emissionsQuantified: false,
    excludes: [ID_MOVE_INDOORS],
    rationaleTemplate:
      "Scheduling outdoor exercise during the cleanest daytime window lowers inhaled particulate load without giving up movement.",
    appliesWhen: (profile: HouseholdProfile, ctx: AirContext): boolean =>
      profile.outdoorMinutes > 0 &&
      ctx.bestWindow !== null &&
      ctx.bestWindow.meanAqi < ctx.aqiDay,
    apply: (inputs: EngineInputs): EngineInputs => ({
      ...inputs,
      aqiOutdoorBlock: Math.min(inputs.aqiOutdoorBlock, inputs.bestWindowAqi),
    }),
  },
  {
    id: ID_MOVE_INDOORS,
    title: "Move vigorous outdoor activity indoors today",
    group: "routine",
    scope: "household",
    effort: 1,
    cost: "free",
    exposureQuantified: true,
    emissionsQuantified: false,
    excludes: [ID_MOVE_WINDOW],
    rationaleTemplate:
      "Heavy breathing outdoors multiplies particle intake; shifting workouts inside filtered rooms cuts peak exposure.",
    appliesWhen: (profile: HouseholdProfile, ctx: AirContext): boolean =>
      profile.outdoorMinutes > 0 && ctx.tier !== "good",
    apply: shiftOutdoorToHome,
  },
  {
    id: "wear-n95-outdoors",
    title: "Wear a snug N95/FFP2 mask outdoors and on open commutes",
    group: "routine",
    scope: "household",
    effort: 1,
    cost: "low",
    exposureQuantified: true,
    emissionsQuantified: false,
    excludes: [],
    rationaleTemplate:
      "A well-sealed N95/FFP2 respirator filters fine PM2.5 far better than cloth or surgical masks during winter smog.",
    safetyNote: "Fit and seal matter; never place masks or face coverings on infants under 2 years old.",
    appliesWhen: (profile: HouseholdProfile, ctx: AirContext): boolean =>
      profile.maskType !== "n95" &&
      (profile.outdoorMinutes > 0 || profile.commuteMinutes > 0) &&
      ctx.tier !== "good",
    apply: (inputs: EngineInputs): EngineInputs => ({
      ...inputs,
      maskType: "n95",
    }),
  },
  {
    id: ID_WORK_HOME,
    title: "Work or learn from home during severe smog alerts",
    group: "routine",
    scope: "household",
    effort: 2,
    cost: "free",
    exposureQuantified: true,
    emissionsQuantified: true,
    excludes: [ID_TRANSIT, ID_CARPOOL],
    rationaleTemplate:
      "Skipping the daily commute eliminates roadside exposure and avoids tailpipe emissions on hazardous air days.",
    appliesWhen: (profile: HouseholdProfile, ctx: AirContext): boolean =>
      profile.commuteMinutes > 0 &&
      (ctx.tier === "very_unhealthy" || ctx.tier === "hazardous"),
    apply: shiftCommuteToHome,
  },
];
