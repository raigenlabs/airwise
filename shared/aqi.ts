/** Deterministic US AQI classification and daily mean calculation helpers. */

import { HOURS_PER_DAY } from "./constants.ts";
import { AQI_CATEGORIES, AQI_CATEGORY_MAP } from "./data/aqiCategories.ts";
import type { AqiCategoryId, AqiCategoryMeta, HourlyPoint } from "./types.ts";

/** Classify a US AQI reading into a category ID, returning null for invalid or negative inputs. */
export function classifyAqi(aqi: number | null | undefined): AqiCategoryId | null {
  if (aqi === null || aqi === undefined || !Number.isFinite(aqi) || aqi < 0) {
    return null;
  }
  const rounded = Math.round(aqi);
  for (const cat of AQI_CATEGORIES) {
    if (rounded <= cat.maxAqi) {
      return cat.id;
    }
  }
  return "hazardous";
}

/** Return metadata for a validated AQI category identifier. */
export function getAqiCategoryMeta(id: AqiCategoryId): AqiCategoryMeta {
  return AQI_CATEGORY_MAP[id];
}

/** Compute mean AQI across up to the next 24 valid hourly points, falling back to current AQI. */
export function computeMeanAqi(hourly: readonly HourlyPoint[], fallbackAqi: number): number {
  const slice = hourly.slice(0, HOURS_PER_DAY);
  let sum = 0;
  let count = 0;
  for (const point of slice) {
    if (point.aqi !== null && Number.isFinite(point.aqi) && point.aqi >= 0) {
      sum += point.aqi;
      count += 1;
    }
  }
  if (count === 0) {
    return Number.isFinite(fallbackAqi) && fallbackAqi >= 0 ? Math.round(fallbackAqi) : 0;
  }
  return Math.round(sum / count);
}
