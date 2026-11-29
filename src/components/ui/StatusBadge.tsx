import type { ReactElement } from "react";
import { getAqiCategoryMeta } from "@shared/aqi.ts";
import type { AiOutputSource, AqiCategoryId, BadgePattern } from "@shared/types.ts";

/** Props for accessible AQI StatusBadge combining color, text label, icon, and pattern. */
export interface AqiBadgeProps {
  category: AqiCategoryId;
  aqiValue?: number;
}

interface CategoryVisual {
  bgVar: string;
  textVar: string;
  borderVar: string;
  patternLabel: string;
}

const CATEGORY_VISUALS: Record<AqiCategoryId, CategoryVisual> = {
  good: {
    bgVar: "var(--aw-aqi-good-bg)",
    textVar: "var(--aw-aqi-good-text)",
    borderVar: "var(--aw-aqi-good-border)",
    patternLabel: "Clear ring",
  },
  moderate: {
    bgVar: "var(--aw-aqi-moderate-bg)",
    textVar: "var(--aw-aqi-moderate-text)",
    borderVar: "var(--aw-aqi-moderate-border)",
    patternLabel: "Dotted band",
  },
  usg: {
    bgVar: "var(--aw-aqi-usg-bg)",
    textVar: "var(--aw-aqi-usg-text)",
    borderVar: "var(--aw-aqi-usg-border)",
    patternLabel: "Diagonal stripe",
  },
  unhealthy: {
    bgVar: "var(--aw-aqi-unhealthy-bg)",
    textVar: "var(--aw-aqi-unhealthy-text)",
    borderVar: "var(--aw-aqi-unhealthy-border)",
    patternLabel: "Crosshatch",
  },
  very_unhealthy: {
    bgVar: "var(--aw-aqi-very-unhealthy-bg)",
    textVar: "var(--aw-aqi-very-unhealthy-text)",
    borderVar: "var(--aw-aqi-very-unhealthy-border)",
    patternLabel: "Dense grid",
  },
  hazardous: {
    bgVar: "var(--aw-aqi-hazardous-bg)",
    textVar: "var(--aw-aqi-hazardous-text)",
    borderVar: "var(--aw-aqi-hazardous-border)",
    patternLabel: "High alert",
  },
};

function CategoryPatternIcon({ pattern }: { pattern: BadgePattern }): ReactElement {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="shrink-0"
    >
      {pattern === "solid" && <circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" strokeWidth="2" />}
      {pattern === "dots" && (
        <>
          <circle cx="5" cy="5" r="1.5" fill="currentColor" />
          <circle cx="11" cy="5" r="1.5" fill="currentColor" />
          <circle cx="8" cy="11" r="1.5" fill="currentColor" />
        </>
      )}
      {pattern === "stripes" && (
        <path d="M2 12L12 2M5 14L14 5M2 7L7 2" stroke="currentColor" strokeWidth="1.75" />
      )}
      {pattern === "crosshatch" && (
        <path d="M3 3L13 13M13 3L3 13" stroke="currentColor" strokeWidth="2" />
      )}
      {pattern === "grid" && (
        <path d="M5 2V14M11 2V14M2 5H14M2 11H14" stroke="currentColor" strokeWidth="1.5" />
      )}
      {pattern === "alert" && (
        <>
          <polygon points="8,1.5 14.5,13.5 1.5,13.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
          <line x1="8" y1="5.5" x2="8" y2="9.5" stroke="currentColor" strokeWidth="1.75" />
          <circle cx="8" cy="11.5" r="1" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

/** Accessible AQI badge rendering color, text label, SVG icon, and pattern indicator. */
export function AqiStatusBadge({ category, aqiValue }: AqiBadgeProps): ReactElement {
  const meta = getAqiCategoryMeta(category);
  const visual = CATEGORY_VISUALS[category];

  return (
    <span
      className="inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs font-semibold"
      style={{
        backgroundColor: visual.bgVar,
        color: visual.textVar,
        borderColor: visual.borderVar,
      }}
    >
      <CategoryPatternIcon pattern={meta.pattern} />
      <span>{meta.label}</span>
      {aqiValue !== undefined ? <span className="tabular-nums">({aqiValue})</span> : null}
      <span className="sr-only">Pattern: {visual.patternLabel}</span>
    </span>
  );
}

/** Plain-text AI provenance indicator distinguishing AI output from template fallbacks. */
export function AiSourceLabel({ source }: { source: AiOutputSource }): ReactElement {
  const label = source === "ai" ? "AI-generated" : "Template-based (AI unavailable)";
  return <span className="text-xs font-medium text-[var(--aw-text-muted)]">{label}</span>;
}
