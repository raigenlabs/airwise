# AirWise

**AirWise** is a GenAI-powered assistant that helps **families and communities navigate severe winter smog and urban air pollution**. It suggests **low-emission daily routines, indoor air quality hacks, and sustainable alternatives**, tailored to each household's **location and lifestyle**, and **clearly explains the direct impact of their choices**.

## How AirWise Works: The Exposure Engine

At the core of AirWise is a deterministic, pure TypeScript **Exposure Engine** (`shared/engine.ts`):

`air quality data + household profile -> risk tier -> ranked interventions -> combined impact (exposure + avoided emissions)`

All thresholds, AQI categories, safety tiers, 2-hour daytime windows, and impact numbers are computed deterministically by the Exposure Engine. GenAI (`gemini-4-hydrogen` on the server) personalizes phrasing, daily briefings, and Q&A context using only the engine's outputs—never inventing numbers or making medical claims—and every AI feature automatically degrades to a clearly labeled template fallback when AI is unavailable.

## Capabilities

| Capability | Where it lives |
| --- | --- |
| **Location & Air Now** | Geocode search, live Open-Meteo AQI + pollutants + 24h forecast table, or manual US AQI fallback with source & timestamp on every reading. |
| **Household & Lifestyle Profile** | One local-only form covering sensitivity checkboxes (no names or diagnoses), commute, outdoor activity, hours at home, windows, purifier, cooking fuel, heating, mask habit, and community household count, with an inline **Clear my data** reset. |
| **Today's Risk & Best Hours** | Deterministic risk tier (elevated one level for sensitive households from Moderate upward), plain-language advice, indoor source warnings, and best/worst 2-hour daytime windows (`06:00–22:00`). |
| **Action Plan** | Ranked recommendations grouped into **Low-emission routine**, **Indoor air hacks**, and **Sustainable alternatives** (including community-scale steps) with effort, cost, and quantified impact or explicit unquantified status. |
| **Choice Impact Explorer** | Live client-side multi-select comparison showing combined Exposure Index reduction, avoided weekly `CO2e` across your community group, mutual exclusions, a 4-block exposure table, and transparent calculation assumptions. |
| **Personalized Rationale & Daily Briefing** | On-demand per-action explanations (`/api/plan-explain`) and printable streamed daily household briefings (`/api/briefing-stream`), always labeled `"AI-generated"` or `"Template-based (AI unavailable)"`. |
| **Ask AirWise Assistant** | Grounded SSE chat assistant (`/api/assistant-stream`) with quick prompts and immediate non-medical emergency redirection if breathing or chest symptoms are mentioned. |

## How Impact Is Estimated

- **Exposure Index (EI):** Daily exposure is summed across four blocks totaling up to 24 hours: **Commute**, **Outdoor**, **Indoor at home**, and **Indoor elsewhere**. Each block multiplies local AQI by duration, breathing rate multiplier (for exertion), indoor infiltration or roadway factor, mask factor, and indoor cooking/heating source multipliers (capped at `1.6`).
- **Avoided Emissions:** Commute distance is estimated from commute minutes and typical urban speed per mode, multiplied by mode emission factors (`g CO2e/km`) across a 5-day workweek and the chosen community household count.
- **Transparency:** All factors are adjustable planning assumptions defined in `shared/constants.ts` and displayed directly in the UI's **"How we calculate"** section—never personal clinical dosimetry or medical measurements. Interventions whose exposure or emissions effect cannot be reliably modeled are explicitly marked as not quantified.

## Medical & Data Notice

- AirWise provides general planning information only, not medical advice, diagnosis, or treatment.
- Household profiles stay in browser `localStorage` only; no accounts, tracking, or server profile storage exist.

## Setup & Commands

```bash
npm install
cp .env.example .env   # Optional: set GEMINI_API_KEY for live GenAI responses
npm run dev            # Development server on port 3000
npm run lint           # ESLint + TypeScript typecheck
npm test               # Automated unit, route, UI, and accessibility tests
npm run build          # Production client bundle in dist/
npm start              # Production Express server on port 3000
```
