/** Community-scale interventions scaled across participating neighborhood households. */

import { HOURS_PER_DAY, MINUTES_PER_HOUR } from "../constants.ts";
import type { EngineInputs, HouseholdProfile, InterventionSpec } from "../types.ts";

function halveCarCommute(inputs: EngineInputs): EngineInputs {
  const savedMinutes = Math.floor(inputs.commuteMinutes / 2);
  const savedHours = savedMinutes / MINUTES_PER_HOUR;
  const remainingMinutes = inputs.commuteMinutes - savedMinutes;
  const maxHome = Math.max(0, HOURS_PER_DAY - (remainingMinutes + inputs.outdoorMinutes) / MINUTES_PER_HOUR);
  return {
    ...inputs,
    commuteMinutes: remainingMinutes,
    hoursAtHome: Math.min(maxHome, inputs.hoursAtHome + savedHours),
  };
}

/** Community-scale actions registry. */
export const COMMUNITY_INTERVENTIONS: readonly InterventionSpec[] = [
  {
    id: "carpool-school-run",
    title: "Organize a neighborhood carpool or shared school-run cluster",
    group: "alternatives",
    scope: "community",
    effort: 2,
    cost: "free",
    exposureQuantified: true,
    emissionsQuantified: true,
    excludes: ["switch-commute-transit", "work-learn-home-hazardous", "switch-commute-cycle"],
    rationaleTemplate:
      "Rotating school and office carpools cuts total vehicle trips across participating households on smog-prone mornings.",
    appliesWhen: (profile: HouseholdProfile): boolean =>
      profile.commuteMinutes > 0 && profile.commuteMode === "car",
    apply: halveCarCommute,
  },
  {
    id: "community-no-waste-burning",
    title: "Join a neighborhood pledge against burning leaves, trash, or yard waste",
    group: "alternatives",
    scope: "community",
    effort: 2,
    cost: "free",
    exposureQuantified: false,
    emissionsQuantified: false,
    excludes: [],
    rationaleTemplate:
      "Open waste and leaf fires spike neighborhood PM2.5; composting or municipal collection prevents localized winter smoke plumes (emission benefit not quantified).",
    appliesWhen: (): boolean => true,
    apply: (inputs: EngineInputs): EngineInputs => inputs,
  },
];
