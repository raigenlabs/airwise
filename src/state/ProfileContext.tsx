import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  type Dispatch,
  type ReactElement,
  type ReactNode,
} from "react";
import type { HouseholdProfile } from "@shared/types.ts";
import { profileReducer, type ProfileAction } from "./profileReducer.ts";
import { loadProfile, saveProfile } from "./storage.ts";

const ProfileStateContext = createContext<HouseholdProfile | null>(null);
const ProfileDispatchContext = createContext<Dispatch<ProfileAction> | null>(null);

const SAVE_DEBOUNCE_MS = 250;

/** Props for ProfileProvider wrapping the AirWise application. */
export interface ProfileProviderProps {
  children: ReactNode;
  initialProfile?: HouseholdProfile;
}

/** Provides separated state and dispatch contexts for household profile updates. */
export function ProfileProvider({ children, initialProfile }: ProfileProviderProps): ReactElement {
  const [state, dispatch] = useReducer(profileReducer, initialProfile ?? loadProfile());

  useEffect(() => {
    const timer = setTimeout(() => {
      saveProfile(state);
    }, SAVE_DEBOUNCE_MS);
    return (): void => clearTimeout(timer);
  }, [state]);

  return (
    <ProfileStateContext.Provider value={state}>
      <ProfileDispatchContext.Provider value={dispatch}>{children}</ProfileDispatchContext.Provider>
    </ProfileStateContext.Provider>
  );
}

/** Read current HouseholdProfile state; must be called inside ProfileProvider. */
export function useProfileState(): HouseholdProfile {
  const ctx = useContext(ProfileStateContext);
  if (!ctx) {
    throw new Error("useProfileState must be used within ProfileProvider.");
  }
  return ctx;
}

/** Read HouseholdProfile dispatch function; must be called inside ProfileProvider. */
export function useProfileDispatch(): Dispatch<ProfileAction> {
  const ctx = useContext(ProfileDispatchContext);
  if (!ctx) {
    throw new Error("useProfileDispatch must be used within ProfileProvider.");
  }
  return ctx;
}
