/** Shared constants, planning assumptions, limits, and defaults for AirWise. */

import type {
  ActivityIntensity,
  CommuteMode,
  CookingFuel,
  ExposureEnvironment,
  HeatingType,
  HouseholdProfile,
  MaskType,
} from "./types.ts";

/** Total hours in a day used to bound activity blocks (hours). */
export const HOURS_PER_DAY = 24;

/** Minutes per hour conversion constant (minutes). */
export const MINUTES_PER_HOUR = 60;

/** Days per workweek for community commute emission scaling (days). */
export const WORKWEEK_DAYS = 5;

/** Grams per kilogram conversion constant (grams). */
export const GRAMS_PER_KG = 1000;

/** Maximum allowed AQI value for manual entry or clamping (US AQI). */
export const MAX_VALID_AQI = 500;

/** Minimum allowed AQI value (US AQI). */
export const MIN_VALID_AQI = 0;

/** Default daytime window bounds for best/worst 2-hour window search (local hour 0-23). */
export const DAYTIME_WINDOW_BOUNDS = {
  fromHour: 6,
  toHour: 22,
} as const;

/** Default window duration for ventilation and exercise recommendations (hours). */
export const RECOMMENDED_WINDOW_HOURS = 2;

/** Maximum combined indoor source multiplier cap (unitless). */
export const MAX_INDOOR_SOURCE_MULTIPLIER = 1.6;

/** Fixed environment factor for indoor locations outside the home (unitless, adjustable planning assumption, not a measurement). */
export const OTHER_INDOOR_ENVIRONMENT_FACTOR = 0.6;

/** Indoor infiltration factors by environment setup (unitless, adjustable planning assumption, not a measurement). */
export const ENVIRONMENT_FACTORS: Record<ExposureEnvironment, number> = {
  windowsOpen: 0.9,
  windowsClosed: 0.6,
  closedWithHepa: 0.3,
  closedWithDiyFilter: 0.45,
};

/** Mask transmission multipliers for outdoor/commute blocks (unitless, adjustable planning assumption, not a measurement). */
export const MASK_FACTORS: Record<MaskType, number> = {
  none: 1.0,
  surgical: 0.8,
  n95: 0.4,
};

/** Commute cabin/roadway exposure multipliers (unitless, adjustable planning assumption, not a measurement). */
export const COMMUTE_FACTORS: Record<CommuteMode, number> = {
  walk: 1.0,
  cycle: 1.0,
  twoWheeler: 1.0,
  autoRickshaw: 0.9,
  bus: 0.85,
  metro: 0.6,
  car: 0.55,
};

/** Breathing rate multipliers by exertion intensity (unitless, adjustable planning assumption, not a measurement). */
export const BREATHING_MULTIPLIERS: Record<ActivityIntensity, number> = {
  rest: 1.0,
  light: 1.5,
  moderate: 2.5,
  vigorous: 4.0,
};

/** Breathing intensity assumed per commute mode (adjustable planning assumption, not a measurement). */
export const COMMUTE_BREATHING_INTENSITY: Record<CommuteMode, ActivityIntensity> = {
  walk: "light",
  cycle: "moderate",
  twoWheeler: "rest",
  autoRickshaw: "rest",
  bus: "rest",
  metro: "rest",
  car: "rest",
};

/** Indoor source multipliers for cooking fuel (unitless, adjustable planning assumption, not a measurement). */
export const COOKING_SOURCE_MULTIPLIERS: Record<CookingFuel, number> = {
  electric: 1.0,
  gas: 1.1,
  biomass: 1.3,
};

/** Indoor source multipliers for space heating (unitless, adjustable planning assumption, not a measurement). */
export const HEATING_SOURCE_MULTIPLIERS: Record<HeatingType, number> = {
  none: 1.0,
  electric: 1.0,
  gas: 1.0,
  biomassOrCoal: 1.25,
};

/** Typical urban commute travel speeds used for distance estimation (km/h, adjustable planning assumption, not a measurement). */
export const COMMUTE_SPEED_KMH: Record<CommuteMode, number> = {
  walk: 5,
  cycle: 14,
  twoWheeler: 22,
  autoRickshaw: 20,
  bus: 15,
  metro: 30,
  car: 20,
};

/** Lifecycle commute emissions factors (g CO2e/km, adjustable planning assumption, not a measurement). */
export const COMMUTE_EMISSIONS_G_PER_KM: Record<CommuteMode, number> = {
  walk: 0,
  cycle: 0,
  twoWheeler: 70,
  autoRickshaw: 90,
  bus: 60,
  metro: 35,
  car: 170,
};

/** Input validation caps shared across client and server. */
export const VALIDATION_LIMITS = {
  minMinutes: 0,
  maxMinutes: 1440,
  minHoursAtHome: 0,
  maxHoursAtHome: 24,
  minCommunitySize: 1,
  maxCommunitySize: 500,
  minQueryLength: 2,
  maxQueryLength: 80,
  minLat: -90,
  maxLat: 90,
  minLon: -180,
  maxLon: 180,
  maxChatMessageLength: 500,
  maxChatHistoryTurns: 10,
  maxSelectedIds: 25,
  maxActionTitleLength: 140,
  maxRationaleLength: 320,
} as const;

/** Server runtime limits for payloads, timeouts, caching, and rate limiting. */
export const SERVER_LIMITS = {
  jsonBodyLimit: "20kb",
  upstreamTimeoutMs: 8000,
  aiTimeoutMs: 30000,
  cacheTtlMs: 10 * 60 * 1000,
  cacheMaxEntries: 200,
  rateLimitMaxBuckets: 1000,
  aiBucketCapacity: 15,
  aiBucketRefillPerMinute: 1,
  dataBucketCapacity: 60,
  dataBucketRefillPerMinute: 30,
} as const;

/** Default household profile used before customization or after clearing data. */
export const DEFAULT_HOUSEHOLD_PROFILE: HouseholdProfile = {
  sensitivities: {
    children: false,
    olderAdults: false,
    respiratoryOrHeart: false,
    pregnancy: false,
  },
  commuteMode: "car",
  commuteMinutes: 45,
  outdoorMinutes: 45,
  outdoorIntensity: "moderate",
  hoursAtHome: 14,
  windowsHabit: "open",
  purifier: "none",
  cookingFuel: "gas",
  heating: "none",
  maskType: "none",
  communitySize: 1,
};

/** Persistent non-medical disclaimer required across UI and AI fallbacks. */
export const MEDICAL_DISCLAIMER =
  "General information, not medical advice. If anyone has trouble breathing, chest pain, or severe symptoms, seek medical help.";

/** Safe medical emergency redirect message returned when symptoms are mentioned. */
export const EMERGENCY_REDIRECT_MESSAGE =
  "AirWise cannot provide medical advice, diagnosis, or treatment. If anyone is having trouble breathing, chest pain, wheezing, dizziness, or severe symptoms, seek emergency or professional medical help immediately.";
