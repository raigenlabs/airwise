/** Unified registry combining all household and community interventions. */

import { ALTERNATIVE_INTERVENTIONS } from "./data/interventions.alternatives.ts";
import { COMMUNITY_INTERVENTIONS } from "./data/interventions.community.ts";
import { INDOOR_INTERVENTIONS } from "./data/interventions.indoor.ts";
import { ROUTINE_INTERVENTIONS } from "./data/interventions.routine.ts";
import type { InterventionSpec } from "./types.ts";

/** Complete ordered list of all AirWise intervention specifications. */
export const ALL_INTERVENTIONS: readonly InterventionSpec[] = [
  ...ROUTINE_INTERVENTIONS,
  ...INDOOR_INTERVENTIONS,
  ...ALTERNATIVE_INTERVENTIONS,
  ...COMMUNITY_INTERVENTIONS,
];

/** Map from intervention ID to specification for O(1) lookup. */
export const INTERVENTION_MAP: ReadonlyMap<string, InterventionSpec> = new Map(
  ALL_INTERVENTIONS.map((item) => [item.id, item]),
);
