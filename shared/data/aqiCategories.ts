/** US AQI category definitions with accessible labels, thresholds, and pattern tokens. */

import type { AqiCategoryId, AqiCategoryMeta } from "../types.ts";

/** Ordered US AQI category breakpoints and plain-language summaries. */
export const AQI_CATEGORIES: readonly AqiCategoryMeta[] = [
  {
    id: "good",
    label: "Good",
    shortLabel: "Good",
    minAqi: 0,
    maxAqi: 50,
    pattern: "solid",
    summary: "Air quality poses little or no risk for most households.",
  },
  {
    id: "moderate",
    label: "Moderate",
    shortLabel: "Moderate",
    minAqi: 51,
    maxAqi: 100,
    pattern: "dots",
    summary: "Acceptable air quality, though unusually sensitive people may notice mild effects.",
  },
  {
    id: "usg",
    label: "Unhealthy for Sensitive Groups",
    shortLabel: "Sensitive Groups",
    minAqi: 101,
    maxAqi: 150,
    pattern: "stripes",
    summary: "Children, older adults, pregnant people, and those with heart or lung conditions face higher risk.",
  },
  {
    id: "unhealthy",
    label: "Unhealthy",
    shortLabel: "Unhealthy",
    minAqi: 151,
    maxAqi: 200,
    pattern: "crosshatch",
    summary: "Everyone may begin to experience effects; sensitive groups face stronger impacts.",
  },
  {
    id: "very_unhealthy",
    label: "Very Unhealthy",
    shortLabel: "Very Unhealthy",
    minAqi: 201,
    maxAqi: 300,
    pattern: "grid",
    summary: "Health alert: risk of irritation and breathing strain increases for everyone.",
  },
  {
    id: "hazardous",
    label: "Hazardous",
    shortLabel: "Hazardous",
    minAqi: 301,
    maxAqi: 500,
    pattern: "alert",
    summary: "Emergency smog conditions: everyone should minimize outdoor exposure.",
  },
];

/** Fast lookup map from category ID to metadata. */
export const AQI_CATEGORY_MAP: Record<AqiCategoryId, AqiCategoryMeta> = {
  good: AQI_CATEGORIES[0] as AqiCategoryMeta,
  moderate: AQI_CATEGORIES[1] as AqiCategoryMeta,
  usg: AQI_CATEGORIES[2] as AqiCategoryMeta,
  unhealthy: AQI_CATEGORIES[3] as AqiCategoryMeta,
  very_unhealthy: AQI_CATEGORIES[4] as AqiCategoryMeta,
  hazardous: AQI_CATEGORIES[5] as AqiCategoryMeta,
};
