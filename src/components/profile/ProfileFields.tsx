import type { ReactElement } from "react";
import type { HouseholdProfile } from "@shared/types.ts";
import { Field } from "../ui/Field.tsx";
import { UI_INPUT } from "../ui/styles.ts";
import { SENSITIVITY_OPTIONS } from "./profileOptions.ts";

/** Accessible select field wrapper for HouseholdProfileForm. */
export function ProfileSelectField<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (next: T) => void;
}): ReactElement {
  return (
    <Field id={id} label={label}>
      {(ariaProps) => (
        <select
          {...ariaProps}
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          className={UI_INPUT}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

/** Accessible numeric field wrapper for HouseholdProfileForm. */
export function ProfileNumberField({
  id,
  label,
  hint,
  min,
  max,
  step = 1,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  min: number;
  max: number;
  step?: number;
  value: string;
  onChange: (next: string) => void;
}): ReactElement {
  return (
    <Field id={id} label={label} hint={hint}>
      {(ariaProps) => (
        <input
          {...ariaProps}
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={UI_INPUT}
        />
      )}
    </Field>
  );
}

/** Checkbox group for household sensitivity flags (no names or diagnoses). */
export function SensitivityFieldset({
  draft,
  onToggle,
}: {
  draft: HouseholdProfile;
  onToggle: (key: keyof HouseholdProfile["sensitivities"], checked: boolean) => void;
}): ReactElement {
  return (
    <fieldset className="space-y-2 rounded-lg border border-[var(--aw-divider)] p-4">
      <legend className="px-1 text-sm font-semibold text-[var(--aw-text)]">
        Household sensitivity flags
      </legend>
      <p className="text-xs text-[var(--aw-text-muted)]">
        Checkboxes only. Never enter names, ages, or medical diagnoses.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {SENSITIVITY_OPTIONS.map((item) => (
          <label key={item.key} className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              autoComplete="off"
              checked={draft.sensitivities[item.key]}
              onChange={(e) => onToggle(item.key, e.target.checked)}
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
