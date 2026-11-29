# AirWise Architecture

## Layer Map

- `shared/` — pure TypeScript domain logic, Exposure Engine, constants, and client/server validators (zero framework, DOM, or network imports).
  - `shared/types.ts`, `shared/constants.ts`, `shared/result.ts`, `shared/sanitize.ts`
  - `shared/validation.ts`, `shared/validationAi.ts`
  - `shared/aqi.ts`, `shared/risk.ts`, `shared/window.ts`, `shared/exposure.ts`, `shared/emissions.ts`
  - `shared/data/aqiCategories.ts`, `shared/data/guidance.ts`, `shared/data/interventions.*.ts`, `shared/interventions.ts`, `shared/engine.ts`
- `server/` — Express API, security headers, token-bucket rate limiter, Open-Meteo upstream client + TTL cache, Gemini client + prompt builder + fallback templates + output validation, and route handlers (`server/app.ts`, `server.ts`).
- `src/` — React 19 UI, local-storage `ProfileContext`, abortable hooks (`src/hooks/*`), accessible UI primitives (`src/components/ui/*`), domain sections (`layout/`, `air/`, `profile/`, `plan/`, `ai/`).

## Data Flow

```text
[HouseholdProfile (localStorage) + AirQualityReading (Open-Meteo or Manual AQI)]
        |
        v
  shared/engine.ts (buildPlan / evaluateSelection)
        |--> deterministic RiskTier, Best/Worst 2h Windows, Baseline EI, Ranked Actions
        |--> live client-side Choice Impact Explorer (no network round-trips)
        v
  UI Sections (AirNowSection, RiskAndWindowsCard, ActionPlanSection, ImpactExplorerSection)

API Request --> withValidatedBody / query validation
            --> token-bucket rateLimit
            --> Open-Meteo airClient (LRU cache + 8s timeout + schema guard)
            --> OR Gemini geminiClient (30s timeout + output validator + template fallback)
            --> JSON or SSE stream (server/http/sse.ts)
```

## Dependency Rule

- `@google/genai` is imported **only** in `server/ai/geminiClient.ts`.
- `shared/` and `src/` never import `@google/genai` or Node built-ins.
- External URLs are fixed constants inside `server/data/airClient.ts` (never constructed from user input).

## Conventions

- All constants, thresholds, planning factors, and validation caps live in `shared/constants.ts`.
- Discriminated unions use `assertNever` from `shared/result.ts`.
- How to add an intervention: add a typed `InterventionSpec` entry in the matching `shared/data/interventions.*.ts` module with `appliesWhen`, `apply`, `excludes`, `rationaleTemplate`, and quantification flags.
- How to add an AI route: add payload validation in `shared/validationAi.ts`, wrap handler with `withValidatedBody` or `sse.ts`, provide a deterministic template fallback in `server/ai/fallbacks.ts`, and verify output with `server/ai/validateAiOutput.ts`.
