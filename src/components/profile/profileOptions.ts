import type {
  ActivityIntensity,
  CommuteMode,
  CookingFuel,
  HeatingType,
  MaskType,
  PurifierType,
  SensitivityFlag,
  WindowsHabit,
} from "@shared/types.ts";

/** Selectable household sensitivity checkboxes (no names or diagnoses). */
export const SENSITIVITY_OPTIONS: ReadonlyArray<{ key: SensitivityFlag; label: string }> = [
  { key: "children", label: "Children or infants in household" },
  { key: "olderAdults", label: "Older adults (65+)" },
  { key: "respiratoryOrHeart", label: "Anyone with asthma, lung, or heart sensitivity" },
  { key: "pregnancy", label: "Pregnant household member" },
];

export const COMMUTE_OPTIONS: ReadonlyArray<{ value: CommuteMode; label: string }> = [
  { value: "car", label: "Private car" },
  { value: "twoWheeler", label: "Two-wheeler / scooter" },
  { value: "autoRickshaw", label: "Auto-rickshaw / open cab" },
  { value: "bus", label: "City bus" },
  { value: "metro", label: "Metro / rail" },
  { value: "cycle", label: "Bicycle" },
  { value: "walk", label: "Walking" },
];

export const INTENSITY_OPTIONS: ReadonlyArray<{ value: ActivityIntensity; label: string }> = [
  { value: "rest", label: "Resting / seated" },
  { value: "light", label: "Light (stroll, errands)" },
  { value: "moderate", label: "Moderate (brisk walk, play)" },
  { value: "vigorous", label: "Vigorous (running, sports)" },
];

export const WINDOWS_OPTIONS: ReadonlyArray<{ value: WindowsHabit; label: string }> = [
  { value: "open", label: "Often keep windows open" },
  { value: "closed", label: "Keep windows closed during smog" },
];

export const PURIFIER_OPTIONS: ReadonlyArray<{ value: PurifierType; label: string }> = [
  { value: "none", label: "No air purifier" },
  { value: "hepa", label: "True HEPA purifier" },
  { value: "diy", label: "DIY box-fan MERV-13 filter" },
];

export const COOKING_OPTIONS: ReadonlyArray<{ value: CookingFuel; label: string }> = [
  { value: "electric", label: "Electric / induction" },
  { value: "gas", label: "Gas / LPG" },
  { value: "biomass", label: "Wood, dung, or crop biomass" },
];

export const HEATING_OPTIONS: ReadonlyArray<{ value: HeatingType; label: string }> = [
  { value: "none", label: "No space heating" },
  { value: "electric", label: "Electric heater / heat pump" },
  { value: "gas", label: "Gas heater" },
  { value: "biomassOrCoal", label: "Wood, coal, or charcoal stove" },
];

export const MASK_OPTIONS: ReadonlyArray<{ value: MaskType; label: string }> = [
  { value: "none", label: "No mask" },
  { value: "surgical", label: "Cloth or surgical mask" },
  { value: "n95", label: "Well-fitted N95 / KN95 / KF94" },
];
