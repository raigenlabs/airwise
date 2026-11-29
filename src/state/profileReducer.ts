import { DEFAULT_HOUSEHOLD_PROFILE } from "@shared/constants.ts";
import { assertNever } from "@shared/result.ts";
import type { HouseholdProfile, SensitivityFlag } from "@shared/types.ts";

/** Discriminated actions handled by profileReducer. */
export type ProfileAction =
  | { type: "SET_SENSITIVITY"; flag: SensitivityFlag; value: boolean }
  | { type: "UPDATE_PROFILE"; patch: Partial<Omit<HouseholdProfile, "sensitivities">> }
  | { type: "REPLACE_PROFILE"; profile: HouseholdProfile }
  | { type: "RESET_PROFILE" };

/** Pure exhaustive reducer updating household profile state immutably. */
export function profileReducer(state: HouseholdProfile, action: ProfileAction): HouseholdProfile {
  switch (action.type) {
    case "SET_SENSITIVITY":
      return {
        ...state,
        sensitivities: {
          ...state.sensitivities,
          [action.flag]: action.value,
        },
      };
    case "UPDATE_PROFILE":
      return {
        ...state,
        ...action.patch,
      };
    case "REPLACE_PROFILE":
      return {
        ...action.profile,
        sensitivities: { ...action.profile.sensitivities },
      };
    case "RESET_PROFILE":
      return {
        ...DEFAULT_HOUSEHOLD_PROFILE,
        sensitivities: { ...DEFAULT_HOUSEHOLD_PROFILE.sensitivities },
      };
    default:
      return assertNever(action);
  }
}
