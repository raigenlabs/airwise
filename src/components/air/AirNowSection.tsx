import { useState, type FormEvent, type ReactElement, type RefObject } from "react";
import type { AirQualityReading, ExposurePlan, LocationSummary } from "@shared/types.ts";
import type { AirStatus } from "../../hooks/useAirQuality.ts";
import type { GeocodeStatus } from "../../hooks/useGeocode.ts";
import { Button } from "../ui/Button.tsx";
import { Card } from "../ui/Card.tsx";
import { Field } from "../ui/Field.tsx";
import { UI_ALERT_BOX, UI_INPUT, UI_SECTION_HEADING } from "../ui/styles.ts";
import { ReadingDisplayCard } from "./ReadingDisplayCard.tsx";
import { RiskAndWindowsCard } from "./RiskAndWindowsCard.tsx";

/** Props for AirNowSection combining location search, manual fallback, reading, and risk windows. */
export interface AirNowSectionProps {
  headingRef?: RefObject<HTMLHeadingElement | null>;
  geocodeResults: LocationSummary[];
  geocodeStatus: GeocodeStatus;
  geocodeError: string | null;
  onSearchLocations: (query: string) => Promise<void>;
  onScheduleSearch: (query: string) => void;
  onSelectLocation: (loc: LocationSummary) => Promise<void>;
  reading: AirQualityReading | null;
  airStatus: AirStatus;
  airError: string | null;
  onApplyManualAqi: (rawAqi: string, label: string) => string | null;
  plan: ExposurePlan | null;
}

function locationKey(loc: LocationSummary): string {
  return `${loc.name}|${loc.region}|${loc.lat}|${loc.lon}`;
}

function GeocodeStatusNotice({
  status,
  count,
}: {
  status: GeocodeStatus;
  count: number;
}): ReactElement | null {
  if (status === "idle") return null;
  let msg = `${count} location${count === 1 ? "" : "s"} found`;
  if (status === "loading") msg = "Searching locations...";
  else if (status === "error") msg = "Search issue shown below.";
  return (
    <p role="status" className="mt-2 text-xs text-[var(--aw-text-muted)]">
      {msg}
    </p>
  );
}

function LocationResultsFieldset({
  results,
  selectedLocKey,
  onChoose,
}: {
  results: LocationSummary[];
  selectedLocKey: string;
  onChoose: (loc: LocationSummary, key: string) => void;
}): ReactElement | null {
  if (results.length === 0) return null;
  return (
    <fieldset className="mt-4 space-y-2">
      <legend className="text-sm font-medium text-[var(--aw-text)]">Choose a location</legend>
      {results.map((loc) => {
        const key = locationKey(loc);
        const text = [loc.name, loc.region, loc.country].filter(Boolean).join(", ");
        return (
          <label
            key={key}
            className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-[var(--aw-divider)] px-3 py-2 text-sm hover:bg-[var(--aw-surface-muted)]"
          >
            <input
              type="radio"
              name="airwise-location"
              checked={selectedLocKey === key}
              onChange={() => onChoose(loc, key)}
            />
            <span className="flex-1 text-[var(--aw-text)]">{text}</span>
            <span className="text-xs tabular-nums text-[var(--aw-text-muted)]">
              {loc.lat}, {loc.lon}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

function LocationSearchCard({
  results,
  status,
  error,
  onSearchLocations,
  onScheduleSearch,
  onSelectLocation,
}: {
  results: LocationSummary[];
  status: GeocodeStatus;
  error: string | null;
  onSearchLocations: (query: string) => Promise<void>;
  onScheduleSearch: (query: string) => void;
  onSelectLocation: (loc: LocationSummary) => Promise<void>;
}): ReactElement {
  const [query, setQuery] = useState("");
  const [selectedLocKey, setSelectedLocKey] = useState("");

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault();
    void onSearchLocations(query);
  };

  return (
    <Card>
      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <Field id="location-search-input" label="City or neighborhood" error={error ?? undefined}>
          {(ariaProps) => (
            <div className="flex flex-wrap gap-2 sm:flex-nowrap">
              <input
                {...ariaProps}
                type="search"
                value={query}
                placeholder="e.g. Delhi, Lahore, Beijing"
                onChange={(e) => {
                  setQuery(e.target.value);
                  onScheduleSearch(e.target.value);
                }}
                className={UI_INPUT}
              />
              <Button type="submit" disabled={status === "loading"}>
                {status === "loading" ? "Searching..." : "Search"}
              </Button>
            </div>
          )}
        </Field>
      </form>
      <GeocodeStatusNotice status={status} count={results.length} />
      <LocationResultsFieldset
        results={results}
        selectedLocKey={selectedLocKey}
        onChoose={(loc, key) => {
          setSelectedLocKey(key);
          void onSelectLocation(loc);
        }}
      />
    </Card>
  );
}

function ManualAqiCard({
  airError,
  onApplyManualAqi,
}: {
  airError: string | null;
  onApplyManualAqi: (rawAqi: string, label: string) => string | null;
}): ReactElement {
  const [manualAqi, setManualAqi] = useState("");
  const [manualLabel, setManualLabel] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault();
    setManualError(onApplyManualAqi(manualAqi, manualLabel));
  };

  return (
    <Card>
      <h3 className="text-base font-semibold text-[var(--aw-text)]">Manual AQI entry fallback</h3>
      <p className="mt-1 text-xs text-[var(--aw-text-muted)]">
        Use this anytime if you have a local monitor reading or if the live feed is unreachable.
      </p>
      {airError ? (
        <p role="alert" className={`mt-3 ${UI_ALERT_BOX}`}>
          {airError}
        </p>
      ) : null}
      <form onSubmit={handleSubmit} className="mt-3 space-y-3" noValidate>
        <Field id="manual-aqi-input" label="US AQI (0–500)" error={manualError ?? undefined}>
          {(ariaProps) => (
            <input
              {...ariaProps}
              type="number"
              inputMode="numeric"
              min={0}
              max={500}
              value={manualAqi}
              onChange={(e) => setManualAqi(e.target.value)}
              className={UI_INPUT}
            />
          )}
        </Field>
        <Field id="manual-label-input" label="Area label (optional)">
          {(ariaProps) => (
            <input
              {...ariaProps}
              type="text"
              value={manualLabel}
              placeholder="e.g. Neighborhood monitor"
              onChange={(e) => setManualLabel(e.target.value)}
              className={UI_INPUT}
            />
          )}
        </Field>
        <Button type="submit" variant="secondary">
          Apply manual AQI
        </Button>
      </form>
    </Card>
  );
}

/** Location search, manual AQI entry fallback, live readings, hourly table, and risk/window summary. */
export function AirNowSection({
  headingRef,
  geocodeResults,
  geocodeStatus,
  geocodeError,
  onSearchLocations,
  onScheduleSearch,
  onSelectLocation,
  reading,
  airStatus,
  airError,
  onApplyManualAqi,
  plan,
}: AirNowSectionProps): ReactElement {
  return (
    <div className="space-y-6">
      <h2 ref={headingRef} tabIndex={-1} className={UI_SECTION_HEADING}>
        Location & Air Now
      </h2>

      <div className="grid gap-6 lg:grid-cols-2">
        <LocationSearchCard
          results={geocodeResults}
          status={geocodeStatus}
          error={geocodeError}
          onSearchLocations={onSearchLocations}
          onScheduleSearch={onScheduleSearch}
          onSelectLocation={onSelectLocation}
        />
        <ManualAqiCard airError={airError} onApplyManualAqi={onApplyManualAqi} />
      </div>

      {airStatus === "loading" ? (
        <p role="status" className="text-sm text-[var(--aw-text-muted)]">
          Loading current air quality and 24-hour forecast...
        </p>
      ) : null}

      {reading ? <ReadingDisplayCard reading={reading} /> : null}
      <RiskAndWindowsCard plan={plan} />
    </div>
  );
}
