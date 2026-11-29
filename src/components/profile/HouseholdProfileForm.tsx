import { useRef, useState, type FormEvent, type ReactElement, type RefObject } from "react";
import { DEFAULT_HOUSEHOLD_PROFILE } from "@shared/constants.ts";
import { validateHouseholdProfile } from "@shared/validation.ts";
import type { HouseholdProfile } from "@shared/types.ts";
import { useProfileDispatch, useProfileState } from "../../state/ProfileContext.tsx";
import { Button } from "../ui/Button.tsx";
import { Card } from "../ui/Card.tsx";
import { UI_ALERT_BOX, UI_SECTION_HEADING } from "../ui/styles.ts";
import { ProfileNumberField, ProfileSelectField, SensitivityFieldset } from "./ProfileFields.tsx";
import {
  COMMUTE_OPTIONS,
  COOKING_OPTIONS,
  HEATING_OPTIONS,
  INTENSITY_OPTIONS,
  MASK_OPTIONS,
  PURIFIER_OPTIONS,
  WINDOWS_OPTIONS,
} from "./profileOptions.ts";

/** Props for HouseholdProfileForm section. */
export interface HouseholdProfileFormProps {
  headingRef?: RefObject<HTMLHeadingElement | null>;
}

interface ProfileDraftState {
  profile: HouseholdProfile;
  commuteMinText: string;
  outdoorMinText: string;
  hoursHomeText: string;
  communityText: string;
}

function buildDraftFromProfile(profile: HouseholdProfile): ProfileDraftState {
  return {
    profile,
    commuteMinText: String(profile.commuteMinutes),
    outdoorMinText: String(profile.outdoorMinutes),
    hoursHomeText: String(profile.hoursAtHome),
    communityText: String(profile.communitySize),
  };
}

function OutdoorCommuteFields({
  state,
  setState,
  updateProfile,
}: {
  state: ProfileDraftState;
  setState: React.Dispatch<React.SetStateAction<ProfileDraftState>>;
  updateProfile: (patch: Partial<HouseholdProfile>) => void;
}): ReactElement {
  return (
    <>
      <ProfileSelectField
        id="profile-commute-mode"
        label="Primary commute mode"
        value={state.profile.commuteMode}
        options={COMMUTE_OPTIONS}
        onChange={(commuteMode) => updateProfile({ commuteMode })}
      />
      <ProfileNumberField
        id="profile-commute-minutes"
        label="Daily commute (minutes)"
        min={0}
        max={1440}
        value={state.commuteMinText}
        onChange={(commuteMinText) => setState((prev) => ({ ...prev, commuteMinText }))}
      />
      <ProfileNumberField
        id="profile-outdoor-minutes"
        label="Daily outdoor activity (minutes)"
        min={0}
        max={1440}
        value={state.outdoorMinText}
        onChange={(outdoorMinText) => setState((prev) => ({ ...prev, outdoorMinText }))}
      />
      <ProfileSelectField
        id="profile-outdoor-intensity"
        label="Outdoor exertion level"
        value={state.profile.outdoorIntensity}
        options={INTENSITY_OPTIONS}
        onChange={(outdoorIntensity) => updateProfile({ outdoorIntensity })}
      />
      <ProfileSelectField
        id="profile-mask"
        label="Outdoor mask habit"
        value={state.profile.maskType}
        options={MASK_OPTIONS}
        onChange={(maskType) => updateProfile({ maskType })}
      />
      <ProfileNumberField
        id="profile-community-size"
        label="Community households acting together"
        hint="Set 1 for household only, or up to 500 households."
        min={1}
        max={500}
        value={state.communityText}
        onChange={(communityText) => setState((prev) => ({ ...prev, communityText }))}
      />
    </>
  );
}

function HomeAndCommunityFields({
  state,
  setState,
  updateProfile,
}: {
  state: ProfileDraftState;
  setState: React.Dispatch<React.SetStateAction<ProfileDraftState>>;
  updateProfile: (patch: Partial<HouseholdProfile>) => void;
}): ReactElement {
  return (
    <>
      <ProfileNumberField
        id="profile-hours-home"
        label="Hours at home per day"
        hint="Commute + outdoor + home hours must total 24 or less."
        min={0}
        max={24}
        step={0.5}
        value={state.hoursHomeText}
        onChange={(hoursHomeText) => setState((prev) => ({ ...prev, hoursHomeText }))}
      />
      <ProfileSelectField
        id="profile-windows"
        label="Home window habit"
        value={state.profile.windowsHabit}
        options={WINDOWS_OPTIONS}
        onChange={(windowsHabit) => updateProfile({ windowsHabit })}
      />
      <ProfileSelectField
        id="profile-purifier"
        label="Indoor air purifier"
        value={state.profile.purifier}
        options={PURIFIER_OPTIONS}
        onChange={(purifier) => updateProfile({ purifier })}
      />
      <ProfileSelectField
        id="profile-cooking"
        label="Cooking fuel"
        value={state.profile.cookingFuel}
        options={COOKING_OPTIONS}
        onChange={(cookingFuel) => updateProfile({ cookingFuel })}
      />
      <ProfileSelectField
        id="profile-heating"
        label="Space heating"
        value={state.profile.heating}
        options={HEATING_OPTIONS}
        onChange={(heating) => updateProfile({ heating })}
      />
    </>
  );
}

function ProfileSubmitActions({
  savedNotice,
  onReset,
}: {
  savedNotice: boolean;
  onReset: () => void;
}): ReactElement {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit">Save household profile</Button>
      <Button type="button" variant="secondary" onClick={onReset}>
        Reset defaults
      </Button>
      {savedNotice ? (
        <span role="status" className="text-xs font-medium text-[var(--aw-accent)]">
          Profile saved locally.
        </span>
      ) : null}
    </div>
  );
}

function validateDraftState(draftState: ProfileDraftState): ReturnType<typeof validateHouseholdProfile> {
  return validateHouseholdProfile({
    ...draftState.profile,
    commuteMinutes: draftState.commuteMinText,
    outdoorMinutes: draftState.outdoorMinText,
    hoursAtHome: draftState.hoursHomeText,
    communitySize: draftState.communityText,
  });
}

/** Single-form household and lifestyle editor backed by validated ProfileContext. */
export function HouseholdProfileForm({ headingRef }: HouseholdProfileFormProps): ReactElement {
  const savedProfile = useProfileState();
  const dispatch = useProfileDispatch();
  const [draftState, setDraftState] = useState<ProfileDraftState>(() => buildDraftFromProfile(savedProfile));
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const errorBannerRef = useRef<HTMLDivElement>(null);

  const updateProfile = (patch: Partial<HouseholdProfile>): void => {
    setDraftState((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
  };

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault();
    setSavedNotice(false);
    const check = validateDraftState(draftState);
    if (!check.ok) {
      setFormError(check.error);
      requestAnimationFrame(() => errorBannerRef.current?.focus());
      return;
    }
    setFormError(null);
    dispatch({ type: "REPLACE_PROFILE", profile: check.value });
    setSavedNotice(true);
  };

  return (
    <div className="space-y-6">
      <h2 ref={headingRef} tabIndex={-1} className={UI_SECTION_HEADING}>
        Household & Lifestyle Profile
      </h2>
      <Card>
        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          {formError ? (
            <div ref={errorBannerRef} role="alert" tabIndex={-1} className={UI_ALERT_BOX}>
              {formError}
            </div>
          ) : null}
          <SensitivityFieldset
            draft={draftState.profile}
            onToggle={(key, checked) =>
              updateProfile({ sensitivities: { ...draftState.profile.sensitivities, [key]: checked } })
            }
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <OutdoorCommuteFields state={draftState} setState={setDraftState} updateProfile={updateProfile} />
            <HomeAndCommunityFields state={draftState} setState={setDraftState} updateProfile={updateProfile} />
          </div>
          <ProfileSubmitActions
            savedNotice={savedNotice}
            onReset={() => {
              setFormError(null);
              setSavedNotice(false);
              dispatch({ type: "RESET_PROFILE" });
              setDraftState(buildDraftFromProfile(DEFAULT_HOUSEHOLD_PROFILE));
            }}
          />
        </form>
      </Card>
    </div>
  );
}
