import { DEFAULT_HOUSEHOLD_PROFILE } from "@shared/constants.ts";
import type { HouseholdProfile } from "@shared/types.ts";
import { validateHouseholdProfile } from "@shared/validation.ts";

const PROFILE_STORAGE_KEY = "airwise.householdProfile.v1";
const SELECTED_IDS_KEY = "airwise.selectedActions.v1";

/** Load and validate the locally saved household profile, falling back to defaults safely. */
export function loadProfile(): HouseholdProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_HOUSEHOLD_PROFILE;
    }
    const parsed = JSON.parse(raw) as unknown;
    const validated = validateHouseholdProfile(parsed);
    return validated.ok ? validated.value : DEFAULT_HOUSEHOLD_PROFILE;
  } catch {
    return DEFAULT_HOUSEHOLD_PROFILE;
  }
}

/** Persist household profile locally; silently ignore storage quota or privacy-mode errors. */
export function saveProfile(profile: HouseholdProfile): void {
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota or restricted browser storage errors.
  }
}

/** Load locally saved Impact Explorer selected action IDs safely. */
export function loadSelectedIds(): string[] {
  try {
    const raw = window.localStorage.getItem(SELECTED_IDS_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((item): item is string => typeof item === "string" && item.length > 0);
  } catch {
    return [];
  }
}

/** Persist selected Impact Explorer action IDs locally. */
export function saveSelectedIds(ids: readonly string[]): void {
  try {
    window.localStorage.setItem(SELECTED_IDS_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota or restricted browser storage errors.
  }
}

/** Remove all AirWise household and selection data from localStorage. */
export function clearStoredData(): void {
  try {
    window.localStorage.removeItem(PROFILE_STORAGE_KEY);
    window.localStorage.removeItem(SELECTED_IDS_KEY);
  } catch {
    // Ignore storage access errors.
  }
}
