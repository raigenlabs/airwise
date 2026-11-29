import type { ReactElement } from "react";
import { classifyAqi } from "@shared/aqi.ts";
import { MAX_VALID_AQI } from "@shared/constants.ts";
import type { AirQualityReading } from "@shared/types.ts";
import { Card } from "../ui/Card.tsx";
import { AqiStatusBadge } from "../ui/StatusBadge.tsx";
import { UI_META_ROW, UI_TABLE_CELL, UI_TABLE_HEADER } from "../ui/styles.ts";

function formatNumber(val: number | null): string {
  return val === null ? "—" : String(Math.round(val * 10) / 10);
}

function HourlyForecastTable({ reading }: { reading: AirQualityReading }): ReactElement {
  if (reading.hourly.length === 0) {
    return (
      <p className="mt-4 text-xs text-[var(--aw-text-muted)]">
        Hourly forecast bars are unavailable for manual AQI entries.
      </p>
    );
  }
  const rows = reading.hourly.slice(0, 24);
  return (
    <div className="mt-5 overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <caption className="mb-2 text-left text-xs font-semibold text-[var(--aw-text-muted)]">
          Next 24-hour US AQI forecast for {reading.location.name}
        </caption>
        <thead>
          <tr>
            <th scope="col" className={UI_TABLE_HEADER}>Local hour</th>
            <th scope="col" className={UI_TABLE_HEADER}>US AQI</th>
            <th scope="col" className={UI_TABLE_HEADER}>Category</th>
            <th scope="col" className={UI_TABLE_HEADER}>Level</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((point) => {
            const cat = classifyAqi(point.aqi);
            const pct =
              point.aqi === null ? 0 : Math.min(100, Math.round((point.aqi / MAX_VALID_AQI) * 100));
            return (
              <tr key={point.time}>
                <td className={`${UI_TABLE_CELL} tabular-nums`}>{point.time.slice(11, 16)}</td>
                <td className={`${UI_TABLE_CELL} font-semibold tabular-nums`}>
                  {point.aqi ?? "—"}
                </td>
                <td className={UI_TABLE_CELL}>
                  {cat ? <AqiStatusBadge category={cat} /> : <span>Unavailable</span>}
                </td>
                <td className={`${UI_TABLE_CELL} min-w-[120px]`}>
                  <div className="h-2.5 w-full rounded bg-[var(--aw-surface-muted)]" aria-hidden="true">
                    <div
                      className="h-2.5 rounded bg-[var(--aw-accent)]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Current reading, source/timestamp metadata, pollutants grid, and 24-hour forecast table. */
export function ReadingDisplayCard({ reading }: { reading: AirQualityReading }): ReactElement {
  const cat = classifyAqi(reading.currentAqi) ?? "moderate";
  const sourceLabel = reading.source === "open-meteo" ? "Open-Meteo live feed" : "Manual user entry";
  const placeTitle = [reading.location.name, reading.location.region, reading.location.country]
    .filter(Boolean)
    .join(", ");

  return (
    <Card as="section" ariaLabelledBy="current-reading-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="current-reading-heading" className="text-base font-semibold text-[var(--aw-text)]">
            {placeTitle}
          </h3>
          <div className={`mt-1 ${UI_META_ROW}`}>
            <span>Source: {sourceLabel}</span>
            <span>Observed: {reading.observedAt}</span>
            <span>Fetched: {reading.fetchedAt.slice(0, 16)} UTC</span>
          </div>
        </div>
        <AqiStatusBadge category={cat} aqiValue={reading.currentAqi} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-bg)] p-3">
          <dt className="text-xs text-[var(--aw-text-muted)]">PM2.5 (µg/m³)</dt>
          <dd className="mt-1 text-base font-semibold tabular-nums">{formatNumber(reading.pollutants.pm25)}</dd>
        </div>
        <div className="rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-bg)] p-3">
          <dt className="text-xs text-[var(--aw-text-muted)]">PM10 (µg/m³)</dt>
          <dd className="mt-1 text-base font-semibold tabular-nums">{formatNumber(reading.pollutants.pm10)}</dd>
        </div>
        <div className="rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-bg)] p-3">
          <dt className="text-xs text-[var(--aw-text-muted)]">NO₂ (µg/m³)</dt>
          <dd className="mt-1 text-base font-semibold tabular-nums">{formatNumber(reading.pollutants.no2)}</dd>
        </div>
        <div className="rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-bg)] p-3">
          <dt className="text-xs text-[var(--aw-text-muted)]">O₃ (µg/m³)</dt>
          <dd className="mt-1 text-base font-semibold tabular-nums">{formatNumber(reading.pollutants.o3)}</dd>
        </div>
      </dl>

      <HourlyForecastTable reading={reading} />
    </Card>
  );
}
