/** Deterministic commute CO2e emissions calculator for household and community scale. */

import {
  COMMUTE_EMISSIONS_G_PER_KM,
  COMMUTE_SPEED_KMH,
  GRAMS_PER_KG,
  MINUTES_PER_HOUR,
  WORKWEEK_DAYS,
} from "./constants.ts";
import type { CommuteMode, EmissionsResult } from "./types.ts";

/** Compute daily household grams and weekly community kg of CO2e from commute inputs. */
export function calculateEmissions(
  commuteMode: CommuteMode,
  commuteMinutes: number,
  communitySize: number,
): EmissionsResult {
  const safeMinutes = Math.max(0, Number.isFinite(commuteMinutes) ? commuteMinutes : 0);
  const safeCommunity = Math.max(1, Number.isFinite(communitySize) ? Math.round(communitySize) : 1);
  const hours = safeMinutes / MINUTES_PER_HOUR;
  const distanceKmPerDay = hours * COMMUTE_SPEED_KMH[commuteMode];
  const dailyGramsPerHousehold = distanceKmPerDay * COMMUTE_EMISSIONS_G_PER_KM[commuteMode];
  const weeklyKgCommunity =
    (dailyGramsPerHousehold * safeCommunity * WORKWEEK_DAYS) / GRAMS_PER_KG;

  return {
    dailyGramsPerHousehold: Math.round(dailyGramsPerHousehold * 10) / 10,
    weeklyKgCommunity: Math.round(weeklyKgCommunity * 100) / 100,
    distanceKmPerDay: Math.round(distanceKmPerDay * 100) / 100,
  };
}
