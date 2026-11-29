/** Client and server validators for location queries, coordinates, AQI, and household profiles. */

import {
  HOURS_PER_DAY,
  MAX_VALID_AQI,
  MINUTES_PER_HOUR,
  MIN_VALID_AQI,
  VALIDATION_LIMITS,
} from "./constants.ts";
import { fail, ok, type ValidationResult } from "./result.ts";
import { roundCoarseCoord, sanitizeStr } from "./sanitize.ts";
import type {
  ActivityIntensity,
  CommuteMode,
  CookingFuel,
  HeatingType,
  HouseholdProfile,
  MaskType,
  PurifierType,
  SensitivityFlag,
  WindowsHabit,
} from "./types.ts";

const COMMUTE_MODES: readonly CommuteMode[] = [
  "walk",
  "cycle",
  "twoWheeler",
  "autoRickshaw",
  "bus",
  "metro",
  "car",
];
const INTENSITIES: readonly ActivityIntensity[] = ["rest", "light", "moderate", "vigorous"];
const WINDOWS_HABITS: readonly WindowsHabit[] = ["open", "closed"];
const PURIFIERS: readonly PurifierType[] = ["none", "hepa", "diy"];
const COOKING_FUELS: readonly CookingFuel[] = ["electric", "gas", "biomass"];
const HEATING_TYPES: readonly HeatingType[] = ["none", "electric", "gas", "biomassOrCoal"];
const MASK_TYPES: readonly MaskType[] = ["none", "surgical", "n95"];
const SENSITIVITY_KEYS: readonly SensitivityFlag[] = [
  "children",
  "olderAdults",
  "respiratoryOrHeart",
  "pregnancy",
];

/** Narrow unknown value to a non-array plain object record. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Validate that an unknown value is a finite number within [min, max]. */
export function parseNumberInRange(
  raw: unknown,
  min: number,
  max: number,
  label: string,
): ValidationResult<number> {
  const num = typeof raw === "number" ? raw : Number(raw);
  if (raw === "" || raw === null || raw === undefined || typeof raw === "boolean" || !Number.isFinite(num)) {
    return fail(`${label} must be a valid number.`);
  }
  if (num < min || num > max) {
    return fail(`${label} must be between ${min} and ${max}.`);
  }
  return ok(num);
}

/** Validate that a value belongs to a finite literal union list. */
export function parseEnumValue<T extends string>(
  raw: unknown,
  allowed: readonly T[],
  label: string,
): ValidationResult<T> {
  if (typeof raw !== "string" || !allowed.includes(raw as T)) {
    return fail(`${label} is not a recognized option.`);
  }
  return ok(raw as T);
}

/** Validate and sanitize a city or neighborhood geocode search query. */
export function validateGeocodeQuery(raw: unknown): ValidationResult<string> {
  const cleaned = sanitizeStr(raw, VALIDATION_LIMITS.maxQueryLength);
  if (cleaned.length < VALIDATION_LIMITS.minQueryLength) {
    return fail(`Enter at least ${VALIDATION_LIMITS.minQueryLength} characters to search.`);
  }
  return ok(cleaned);
}

/** Validate latitude and longitude and round to 2 decimal places for coarse lookup. */
export function validateCoordinates(
  latRaw: unknown,
  lonRaw: unknown,
): ValidationResult<{ lat: number; lon: number }> {
  const latRes = parseNumberInRange(latRaw, VALIDATION_LIMITS.minLat, VALIDATION_LIMITS.maxLat, "Latitude");
  if (!latRes.ok) {
    return latRes;
  }
  const lonRes = parseNumberInRange(lonRaw, VALIDATION_LIMITS.minLon, VALIDATION_LIMITS.maxLon, "Longitude");
  if (!lonRes.ok) {
    return lonRes;
  }
  return ok({
    lat: roundCoarseCoord(latRes.value),
    lon: roundCoarseCoord(lonRes.value),
  });
}

/** Validate manual US AQI entry (0-500 integer). */
export function validateManualAqi(raw: unknown): ValidationResult<number> {
  const res = parseNumberInRange(raw, MIN_VALID_AQI, MAX_VALID_AQI, "AQI");
  if (!res.ok) {
    return res;
  }
  return ok(Math.round(res.value));
}

function parseSensitivities(raw: unknown): ValidationResult<Record<SensitivityFlag, boolean>> {
  if (!isRecord(raw)) {
    return fail("Household sensitivities must be an object.");
  }
  const result: Record<SensitivityFlag, boolean> = {
    children: false,
    olderAdults: false,
    respiratoryOrHeart: false,
    pregnancy: false,
  };
  for (const key of SENSITIVITY_KEYS) {
    if (typeof raw[key] !== "boolean") {
      return fail(`Sensitivity flag "${key}" must be true or false.`);
    }
    result[key] = raw[key];
  }
  return ok(result);
}

function parseProfileEnums(raw: Record<string, unknown>): ValidationResult<{
  commuteMode: CommuteMode;
  outdoorIntensity: ActivityIntensity;
  windowsHabit: WindowsHabit;
  purifier: PurifierType;
  cookingFuel: CookingFuel;
  heating: HeatingType;
  maskType: MaskType;
}> {
  const commuteMode = parseEnumValue(raw.commuteMode, COMMUTE_MODES, "Commute mode");
  const outdoorIntensity = parseEnumValue(raw.outdoorIntensity, INTENSITIES, "Outdoor intensity");
  const windowsHabit = parseEnumValue(raw.windowsHabit, WINDOWS_HABITS, "Windows habit");
  const purifier = parseEnumValue(raw.purifier, PURIFIERS, "Air purifier");
  const cookingFuel = parseEnumValue(raw.cookingFuel, COOKING_FUELS, "Cooking fuel");
  const heating = parseEnumValue(raw.heating, HEATING_TYPES, "Heating source");
  const maskType = parseEnumValue(raw.maskType, MASK_TYPES, "Mask type");

  const checks = [commuteMode, outdoorIntensity, windowsHabit, purifier, cookingFuel, heating, maskType];
  const firstErr = checks.find((c) => !c.ok);
  if (firstErr && !firstErr.ok) {
    return firstErr;
  }
  if (
    !commuteMode.ok ||
    !outdoorIntensity.ok ||
    !windowsHabit.ok ||
    !purifier.ok ||
    !cookingFuel.ok ||
    !heating.ok ||
    !maskType.ok
  ) {
    return fail("Invalid household option.");
  }
  return ok({
    commuteMode: commuteMode.value,
    outdoorIntensity: outdoorIntensity.value,
    windowsHabit: windowsHabit.value,
    purifier: purifier.value,
    cookingFuel: cookingFuel.value,
    heating: heating.value,
    maskType: maskType.value,
  });
}

function parseProfileNumbers(raw: Record<string, unknown>): ValidationResult<{
  commuteMinutes: number;
  outdoorMinutes: number;
  hoursAtHome: number;
  communitySize: number;
}> {
  const commuteMinutes = parseNumberInRange(
    raw.commuteMinutes,
    VALIDATION_LIMITS.minMinutes,
    VALIDATION_LIMITS.maxMinutes,
    "Commute minutes",
  );
  if (!commuteMinutes.ok) return commuteMinutes;

  const outdoorMinutes = parseNumberInRange(
    raw.outdoorMinutes,
    VALIDATION_LIMITS.minMinutes,
    VALIDATION_LIMITS.maxMinutes,
    "Outdoor minutes",
  );
  if (!outdoorMinutes.ok) return outdoorMinutes;

  const hoursAtHome = parseNumberInRange(
    raw.hoursAtHome,
    VALIDATION_LIMITS.minHoursAtHome,
    VALIDATION_LIMITS.maxHoursAtHome,
    "Hours at home",
  );
  if (!hoursAtHome.ok) return hoursAtHome;

  const totalHours =
    (commuteMinutes.value + outdoorMinutes.value) / MINUTES_PER_HOUR + hoursAtHome.value;
  if (totalHours > HOURS_PER_DAY) {
    return fail("Commute, outdoor activity, and hours at home cannot exceed 24 hours per day.");
  }

  const communitySize = parseNumberInRange(
    raw.communitySize,
    VALIDATION_LIMITS.minCommunitySize,
    VALIDATION_LIMITS.maxCommunitySize,
    "Community size",
  );
  if (!communitySize.ok) return communitySize;

  return ok({
    commuteMinutes: Math.round(commuteMinutes.value),
    outdoorMinutes: Math.round(outdoorMinutes.value),
    hoursAtHome: Math.round(hoursAtHome.value * 10) / 10,
    communitySize: Math.round(communitySize.value),
  });
}

/** Validate a full household profile ensuring numeric ranges and <= 24h daily budget. */
export function validateHouseholdProfile(raw: unknown): ValidationResult<HouseholdProfile> {
  if (!isRecord(raw)) {
    return fail("Profile payload must be an object.");
  }
  const sensitivities = parseSensitivities(raw.sensitivities);
  if (!sensitivities.ok) {
    return sensitivities;
  }
  const enums = parseProfileEnums(raw);
  if (!enums.ok) {
    return enums;
  }
  const nums = parseProfileNumbers(raw);
  if (!nums.ok) {
    return nums;
  }
  return ok({
    sensitivities: sensitivities.value,
    ...enums.value,
    ...nums.value,
  });
}
