/** Deterministic Exposure Index (EI) calculator across four daily activity blocks. */

import {
  BREATHING_MULTIPLIERS,
  COMMUTE_BREATHING_INTENSITY,
  COMMUTE_FACTORS,
  COOKING_SOURCE_MULTIPLIERS,
  ENVIRONMENT_FACTORS,
  HEATING_SOURCE_MULTIPLIERS,
  HOURS_PER_DAY,
  MASK_FACTORS,
  MAX_INDOOR_SOURCE_MULTIPLIER,
  MINUTES_PER_HOUR,
  OTHER_INDOOR_ENVIRONMENT_FACTOR,
} from "./constants.ts";
import type {
  BlockExposure,
  CookingFuel,
  EngineInputs,
  ExposureEnvironment,
  ExposureResult,
  HeatingType,
  HouseholdProfile,
  PurifierType,
  WindowsHabit,
} from "./types.ts";

/** Derive indoor environment factor key from window habit and purifier selection. */
export function resolveHomeEnvironment(
  windowsHabit: WindowsHabit,
  purifier: PurifierType,
): ExposureEnvironment {
  if (windowsHabit === "open") {
    return "windowsOpen";
  }
  if (purifier === "hepa") {
    return "closedWithHepa";
  }
  if (purifier === "diy") {
    return "closedWithDiyFilter";
  }
  return "windowsClosed";
}

/** Compute capped indoor pollution source multiplier from cooking fuel and heating. */
export function getIndoorSourceMultiplier(
  cookingFuel: CookingFuel,
  heating: HeatingType,
): number {
  const raw = COOKING_SOURCE_MULTIPLIERS[cookingFuel] * HEATING_SOURCE_MULTIPLIERS[heating];
  return Math.min(MAX_INDOOR_SOURCE_MULTIPLIER, raw);
}

/** Build baseline Exposure Engine inputs from a household profile and day AQI context. */
export function buildBaselineInputs(
  profile: HouseholdProfile,
  aqiDay: number,
  bestWindowAqi: number,
): EngineInputs {
  const cleanDayAqi = Math.max(0, aqiDay);
  const cleanBestAqi = Math.max(0, bestWindowAqi);
  return {
    aqiDay: cleanDayAqi,
    aqiOutdoorBlock: cleanDayAqi,
    bestWindowAqi: cleanBestAqi,
    commuteMode: profile.commuteMode,
    commuteMinutes: Math.max(0, profile.commuteMinutes),
    outdoorMinutes: Math.max(0, profile.outdoorMinutes),
    outdoorIntensity: profile.outdoorIntensity,
    hoursAtHome: Math.max(0, profile.hoursAtHome),
    homeEnvironment: resolveHomeEnvironment(profile.windowsHabit, profile.purifier),
    maskType: profile.maskType,
    cookingFuel: profile.cookingFuel,
    heating: profile.heating,
    communitySize: Math.max(1, profile.communitySize),
  };
}

/** Compute unitless Exposure Index (EI) and block-level shares summing to 24h. */
export function calculateExposure(inputs: EngineInputs): ExposureResult {
  const aqiDay = Math.max(0, inputs.aqiDay);
  const aqiOutdoor = Math.max(0, inputs.aqiOutdoorBlock);

  const commuteHours = Math.min(HOURS_PER_DAY, Math.max(0, inputs.commuteMinutes) / MINUTES_PER_HOUR);
  const remainingAfterCommute = Math.max(0, HOURS_PER_DAY - commuteHours);
  const outdoorHours = Math.min(remainingAfterCommute, Math.max(0, inputs.outdoorMinutes) / MINUTES_PER_HOUR);
  const remainingAfterOutdoor = Math.max(0, remainingAfterCommute - outdoorHours);
  const homeHours = Math.min(remainingAfterOutdoor, Math.max(0, inputs.hoursAtHome));
  const elsewhereHours = Math.max(0, HOURS_PER_DAY - commuteHours - outdoorHours - homeHours);

  const maskFactor = MASK_FACTORS[inputs.maskType];
  const commuteBreath = BREATHING_MULTIPLIERS[COMMUTE_BREATHING_INTENSITY[inputs.commuteMode]];
  const commuteEI = commuteHours * aqiDay * COMMUTE_FACTORS[inputs.commuteMode] * maskFactor * commuteBreath;

  const outdoorBreath = BREATHING_MULTIPLIERS[inputs.outdoorIntensity];
  const outdoorEI = outdoorHours * aqiOutdoor * maskFactor * outdoorBreath;

  const indoorSource = getIndoorSourceMultiplier(inputs.cookingFuel, inputs.heating);
  const homeEI = homeHours * aqiDay * ENVIRONMENT_FACTORS[inputs.homeEnvironment] * indoorSource;

  const elsewhereEI = elsewhereHours * aqiDay * OTHER_INDOOR_ENVIRONMENT_FACTOR;

  const totalEI = commuteEI + outdoorEI + homeEI + elsewhereEI;
  const toShare = (val: number): number => (totalEI > 0 ? Math.round((val / totalEI) * 1000) / 10 : 0);

  const blocks: BlockExposure[] = [
    { block: "commute", label: "Daily commute", hours: round2(commuteHours), exposureIndex: round2(commuteEI), sharePercent: toShare(commuteEI) },
    { block: "outdoor", label: "Outdoor activity", hours: round2(outdoorHours), exposureIndex: round2(outdoorEI), sharePercent: toShare(outdoorEI) },
    { block: "indoorHome", label: "Indoor at home", hours: round2(homeHours), exposureIndex: round2(homeEI), sharePercent: toShare(homeEI) },
    { block: "indoorElsewhere", label: "Indoor elsewhere", hours: round2(elsewhereHours), exposureIndex: round2(elsewhereEI), sharePercent: toShare(elsewhereEI) },
  ];

  return { totalEI: round2(totalEI), blocks };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
