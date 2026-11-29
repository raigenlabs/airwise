/** Shared domain types and interfaces for AirWise exposure engine, API, and UI. */

/** US AQI category identifiers from Good to Hazardous. */
export type AqiCategoryId =
  | "good"
  | "moderate"
  | "usg"
  | "unhealthy"
  | "very_unhealthy"
  | "hazardous";

/** Household risk tier aligned with US AQI categories. */
export type RiskTier = AqiCategoryId;

/** Visual pattern token paired with text and icon for accessible AQI badges. */
export type BadgePattern = "solid" | "dots" | "stripes" | "crosshatch" | "grid" | "alert";

/** Metadata describing an AQI category boundary and accessible styling. */
export interface AqiCategoryMeta {
  id: AqiCategoryId;
  label: string;
  shortLabel: string;
  minAqi: number;
  maxAqi: number;
  pattern: BadgePattern;
  summary: string;
}

/** Single hourly AQI forecast entry using naive local ISO timestamp. */
export interface HourlyPoint {
  time: string;
  aqi: number | null;
}

/** Ambient pollutant concentrations in micrograms per cubic meter. */
export interface PollutantValues {
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  o3: number | null;
}

/** Provenance of an air quality reading. */
export type AirDataSource = "open-meteo" | "manual";

/** Geocoded place summary with coarse coordinates. */
export interface LocationSummary {
  name: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  timezone: string;
}

/** Complete current and 24-hour air quality reading for a location. */
export interface AirQualityReading {
  location: LocationSummary;
  currentAqi: number;
  observedAt: string;
  fetchedAt: string;
  source: AirDataSource;
  pollutants: PollutantValues;
  hourly: HourlyPoint[];
}

/** Household sensitivity flags (checkbox booleans only, no diagnoses). */
export type SensitivityFlag =
  | "children"
  | "olderAdults"
  | "respiratoryOrHeart"
  | "pregnancy";

/** Primary daily commute transport mode. */
export type CommuteMode =
  | "walk"
  | "cycle"
  | "twoWheeler"
  | "autoRickshaw"
  | "bus"
  | "metro"
  | "car";

/** Physical exertion level for outdoor activity. */
export type ActivityIntensity = "rest" | "light" | "moderate" | "vigorous";

/** Typical home window ventilation habit during smog episodes. */
export type WindowsHabit = "open" | "closed";

/** Indoor air filtration setup. */
export type PurifierType = "none" | "hepa" | "diy";

/** Primary household cooking fuel. */
export type CookingFuel = "electric" | "gas" | "biomass";

/** Primary household space heating source. */
export type HeatingType = "none" | "electric" | "gas" | "biomassOrCoal";

/** Mask worn during outdoor activity and commuting. */
export type MaskType = "none" | "surgical" | "n95";

/** Household and lifestyle profile stored strictly in browser localStorage. */
export interface HouseholdProfile {
  sensitivities: Record<SensitivityFlag, boolean>;
  commuteMode: CommuteMode;
  commuteMinutes: number;
  outdoorMinutes: number;
  outdoorIntensity: ActivityIntensity;
  hoursAtHome: number;
  windowsHabit: WindowsHabit;
  purifier: PurifierType;
  cookingFuel: CookingFuel;
  heating: HeatingType;
  maskType: MaskType;
  communitySize: number;
}

/** Effective indoor environment category used by the exposure model. */
export type ExposureEnvironment =
  | "windowsOpen"
  | "windowsClosed"
  | "closedWithHepa"
  | "closedWithDiyFilter";

/** Normalized inputs consumed by the Exposure Index calculator. */
export interface EngineInputs {
  aqiDay: number;
  aqiOutdoorBlock: number;
  bestWindowAqi: number;
  commuteMode: CommuteMode;
  commuteMinutes: number;
  outdoorMinutes: number;
  outdoorIntensity: ActivityIntensity;
  hoursAtHome: number;
  homeEnvironment: ExposureEnvironment;
  maskType: MaskType;
  cookingFuel: CookingFuel;
  heating: HeatingType;
  communitySize: number;
}

/** Named activity blocks summing to 24 hours per day. */
export type ExposureBlockName = "commute" | "outdoor" | "indoorHome" | "indoorElsewhere";

/** Computed exposure index breakdown for a single activity block. */
export interface BlockExposure {
  block: ExposureBlockName;
  label: string;
  hours: number;
  exposureIndex: number;
  sharePercent: number;
}

/** Aggregate exposure index output across all four daily blocks. */
export interface ExposureResult {
  totalEI: number;
  blocks: BlockExposure[];
}

/** Computed commute CO2e emissions for one household and community group. */
export interface EmissionsResult {
  dailyGramsPerHousehold: number;
  weeklyKgCommunity: number;
  distanceKmPerDay: number;
}

/** Selected 2-hour forecast window result. */
export interface TimeWindow {
  startTime: string;
  endTime: string;
  meanAqi: number;
}

/** Intervention category group matching the three-part plan plus community. */
export type InterventionGroup = "routine" | "indoor" | "alternatives";

/** Household vs community action scope. */
export type InterventionScope = "household" | "community";

/** Effort scale from 1 (low) to 3 (high). */
export type EffortLevel = 1 | 2 | 3;

/** Indicative cost tier. */
export type CostLevel = "free" | "low" | "medium" | "high";

/** Deterministic air context passed into intervention applicability checks. */
export interface AirContext {
  currentAqi: number;
  aqiDay: number;
  tier: RiskTier;
  bestWindow: TimeWindow | null;
  worstWindow: TimeWindow | null;
  hourly: HourlyPoint[];
}

/** Declarative intervention rule registered in shared/data/interventions.*.ts. */
export interface InterventionSpec {
  id: string;
  title: string;
  group: InterventionGroup;
  scope: InterventionScope;
  effort: EffortLevel;
  cost: CostLevel;
  exposureQuantified: boolean;
  emissionsQuantified: boolean;
  excludes: readonly string[];
  rationaleTemplate: string;
  safetyNote?: string;
  appliesWhen: (profile: HouseholdProfile, ctx: AirContext) => boolean;
  apply: (inputs: EngineInputs) => EngineInputs;
}

/** Ranked action with marginal exposure and emissions impact. */
export interface RankedAction {
  id: string;
  title: string;
  group: InterventionGroup;
  scope: InterventionScope;
  effort: EffortLevel;
  cost: CostLevel;
  exposureQuantified: boolean;
  emissionsQuantified: boolean;
  marginalEIReduction: number;
  marginalEIReductionPercent: number;
  marginalWeeklyKgSaved: number;
  excludes: readonly string[];
  rationaleTemplate: string;
  safetyNote?: string;
}

/** Complete deterministic plan returned by buildPlan. */
export interface ExposurePlan {
  tier: RiskTier;
  baseCategory: AqiCategoryId;
  sensitiveBumped: boolean;
  guidance: TierGuidance;
  bestWindow: TimeWindow | null;
  worstWindow: TimeWindow | null;
  aqiDay: number;
  baselineInputs: EngineInputs;
  baselineExposure: ExposureResult;
  baselineEmissions: EmissionsResult;
  actions: RankedAction[];
  warnings: string[];
}

/** Combined selection evaluation computed live in the Impact Explorer. */
export interface SelectionEvaluation {
  selectedIds: string[];
  excludedIds: string[];
  combinedExposure: ExposureResult;
  combinedEmissions: EmissionsResult;
  eiReduction: number;
  eiReductionPercent: number;
  weeklyKgSaved: number;
  dailyGramsSaved: number;
}

/** Plain-language guidance associated with a risk tier. */
export interface TierGuidance {
  tier: RiskTier;
  headline: string;
  outdoorAdvice: string;
  indoorAdvice: string;
  maskAdvice: string;
}

/** Standardized API error payload. */
export interface ApiErrorPayload {
  error: string;
  code: string;
}

/** Source indicator for AI endpoints. */
export type AiOutputSource = "ai" | "fallback";

/** Response shape for /api/plan-explain. */
export interface PlanExplainResponse {
  rationales: Record<string, string>;
  source: AiOutputSource;
}

/** Chat turn passed to /api/assistant-stream. */
export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}
