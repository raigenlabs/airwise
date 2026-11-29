import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "../../src/App.tsx";
import { AssistantPanel } from "../../src/components/ai/AssistantPanel.tsx";
import { BriefingPanel } from "../../src/components/ai/BriefingPanel.tsx";
import { ReadingDisplayCard } from "../../src/components/air/ReadingDisplayCard.tsx";
import { ActionPlanSection } from "../../src/components/plan/ActionPlanSection.tsx";
import { PlanAndImpactView } from "../../src/components/plan/PlanAndImpactView.tsx";
import { HouseholdProfileForm } from "../../src/components/profile/HouseholdProfileForm.tsx";
import { ErrorBoundary } from "../../src/components/ui/ErrorBoundary.tsx";
import { AqiStatusBadge } from "../../src/components/ui/StatusBadge.tsx";
import { ProfileProvider } from "../../src/state/ProfileContext.tsx";
import { buildPlan, evaluateSelection } from "@shared/engine.ts";
import { computeRiskTier } from "@shared/risk.ts";
import { findWindow } from "@shared/window.ts";
import { DAYTIME_WINDOW_BOUNDS, MEDICAL_DISCLAIMER, RECOMMENDED_WINDOW_HOURS } from "@shared/constants.ts";
import type { AqiCategoryId } from "@shared/types.ts";
import type { AiContextPayload } from "@shared/validationAi.ts";
import { makeProfile, makeReading } from "../helpers/factories.ts";

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeSseResponse(chunks: string[], status = 200): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status,
    headers: { "Content-Type": "text/event-stream" },
  });
}

function buildEngineFixtures() {
  const profile = makeProfile({
    sensitivities: { children: true, olderAdults: false, respiratoryOrHeart: false, pregnancy: false },
    purifier: "none",
    windowsHabit: "open",
    maskType: "none",
    commuteMode: "car",
    cookingFuel: "biomass",
    communitySize: 10,
  });
  const reading = makeReading();
  const risk = computeRiskTier(reading.currentAqi, profile.sensitivities);
  assert.ok(risk);
  const bestWindow = findWindow(reading.hourly, RECOMMENDED_WINDOW_HOURS, DAYTIME_WINDOW_BOUNDS, "best");
  const worstWindow = findWindow(reading.hourly, RECOMMENDED_WINDOW_HOURS, DAYTIME_WINDOW_BOUNDS, "worst");
  const plan = buildPlan(profile, {
    currentAqi: reading.currentAqi,
    aqiDay: 185,
    tier: risk.tier,
    bestWindow,
    worstWindow,
    hourly: reading.hourly,
  });
  const evaluation = evaluateSelection(plan, ["run-hepa-purifier"]);
  const aiContext: AiContextPayload = {
    locationLabel: "Delhi, India",
    currentAqi: reading.currentAqi,
    tier: plan.tier,
    bestWindow: plan.bestWindow,
    worstWindow: plan.worstWindow,
    sensitivities: profile.sensitivities,
    actions: plan.actions.map((a) => ({ id: a.id, title: a.title, group: a.group })),
    selectedIds: evaluation.selectedIds,
  };
  return { profile, reading, plan, evaluation, aiContext };
}

describe("ErrorBoundary and StatusBadges", () => {
  it("catches render errors, recovers, and renders all AQI category badge variants", () => {
    let shouldThrow = true;
    function Bomb() {
      if (shouldThrow) throw new Error("Render crash");
      return <p>Recovered UI</p>;
    }
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );
    assert.match(screen.getByRole("alert").textContent ?? "", /Something went wrong/);
    shouldThrow = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    assert.ok(screen.getByText("Recovered UI"));

    const cats: AqiCategoryId[] = ["good", "moderate", "usg", "unhealthy", "very_unhealthy", "hazardous"];
    render(
      <div>
        {cats.map((c) => (
          <AqiStatusBadge key={c} category={c} aqiValue={100} />
        ))}
      </div>,
    );
    assert.ok(screen.getByText("Good"));
    assert.ok(screen.getByText("Hazardous"));
  });
});

describe("App end-to-end UI flows", () => {
  it("navigates empty and populated sections, searches locations, clears data, and uses manual AQI", async () => {
    const sampleReading = makeReading();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/geocode")) return makeJsonResponse({ results: [sampleReading.location] });
      if (url.startsWith("/api/air-quality")) return makeJsonResponse(sampleReading);
      return makeJsonResponse({}, 404);
    }) as typeof fetch;

    try {
      render(<App />);
      assert.ok(screen.getByRole("link", { name: "Skip to main content" }));
      assert.ok(screen.getByText(MEDICAL_DISCLAIMER));

      // Check empty Plan & AI states before reading is loaded
      fireEvent.click(screen.getByRole("button", { name: "Plan & Impact" }));
      await waitFor(() => {
        assert.ok(screen.getByText(/Select a location or enter a manual AQI reading in Air Now first/));
      });
      fireEvent.click(screen.getByRole("button", { name: "Briefing & Chat" }));
      await waitFor(() => {
        assert.ok(screen.getByText(/unlock personalized daily briefings/));
      });
      fireEvent.click(screen.getByRole("button", { name: "Air Now" }));

      // Search location & select radio
      fireEvent.change(screen.getByLabelText("City or neighborhood"), { target: { value: "Delhi" } });
      fireEvent.click(screen.getByRole("button", { name: "Search" }));
      await waitFor(() => {
        assert.ok(screen.getByRole("radio", { name: /Delhi, Delhi, India/ }));
      });
      fireEvent.click(screen.getByRole("radio", { name: /Delhi, Delhi, India/ }));
      await waitFor(() => {
        assert.ok(screen.getByText(/Open-Meteo live feed/));
        assert.ok(screen.getByRole("table", { name: /Next 24-hour US AQI forecast/ }));
      });

      // Manual AQI validation error & success
      fireEvent.change(screen.getByLabelText("US AQI (0–500)"), { target: { value: "900" } });
      fireEvent.click(screen.getByRole("button", { name: "Apply manual AQI" }));
      assert.ok(screen.getByText(/AQI must be between 0 and 500/));

      fireEvent.change(screen.getByLabelText("US AQI (0–500)"), { target: { value: "215" } });
      fireEvent.change(screen.getByLabelText("Area label (optional)"), { target: { value: "Park Monitor" } });
      fireEvent.click(screen.getByRole("button", { name: "Apply manual AQI" }));
      assert.ok(screen.getByText(/Manual user entry/));

      // Navigate to Household, Plan & Impact, and Briefing & Chat with active reading
      fireEvent.click(screen.getByRole("button", { name: "Household" }));
      await waitFor(() => {
        assert.ok(screen.getByRole("heading", { name: "Household & Lifestyle Profile" }));
      });
      fireEvent.click(screen.getByRole("button", { name: "Plan & Impact" }));
      await waitFor(() => {
        assert.ok(screen.getByRole("heading", { name: "Action Plan & Choice Impact" }));
      });
      fireEvent.click(screen.getByRole("button", { name: "Briefing & Chat" }));
      await waitFor(() => {
        assert.ok(screen.getByRole("heading", { name: "Daily Household Briefing" }));
        assert.ok(screen.getByRole("heading", { name: "Ask AirWise Assistant" }));
      });

      // Inline two-step Clear my data
      fireEvent.click(screen.getByRole("button", { name: "Clear my data" }));
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      fireEvent.click(screen.getByRole("button", { name: "Clear my data" }));
      fireEvent.click(screen.getByRole("button", { name: "Confirm clear" }));
      assert.ok(screen.getByRole("button", { name: "Clear my data" }));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe("HouseholdProfileForm and ReadingDisplayCard", () => {
  it("edits all profile controls, validates 24h budget, resets defaults, and handles null pollutants", () => {
    render(
      <ProfileProvider>
        <HouseholdProfileForm />
      </ProfileProvider>,
    );
    fireEvent.change(screen.getByLabelText("Primary commute mode"), { target: { value: "metro" } });
    fireEvent.change(screen.getByLabelText("Daily commute (minutes)"), { target: { value: "30" } });
    fireEvent.change(screen.getByLabelText("Daily outdoor activity (minutes)"), { target: { value: "30" } });
    fireEvent.change(screen.getByLabelText("Outdoor exertion level"), { target: { value: "light" } });
    fireEvent.change(screen.getByLabelText("Outdoor mask habit"), { target: { value: "n95" } });
    fireEvent.change(screen.getByLabelText("Home window habit"), { target: { value: "closed" } });
    fireEvent.change(screen.getByLabelText("Indoor air purifier"), { target: { value: "hepa" } });
    fireEvent.change(screen.getByLabelText("Cooking fuel"), { target: { value: "electric" } });
    fireEvent.change(screen.getByLabelText("Space heating"), { target: { value: "gas" } });
    fireEvent.change(screen.getByLabelText("Community households acting together"), { target: { value: "5" } });
    fireEvent.click(screen.getByLabelText("Children or infants in household"));

    fireEvent.change(screen.getByLabelText("Hours at home per day"), { target: { value: "24" } });
    fireEvent.click(screen.getByRole("button", { name: "Save household profile" }));
    assert.ok(screen.getByRole("alert"));

    fireEvent.change(screen.getByLabelText("Hours at home per day"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Save household profile" }));
    assert.ok(screen.getByText("Profile saved locally."));

    fireEvent.click(screen.getByRole("button", { name: "Reset defaults" }));
    assert.equal((screen.getByLabelText("Primary commute mode") as HTMLSelectElement).value, "car");

    const manualReading = makeReading({
      source: "manual",
      pollutants: { pm25: null, pm10: null, no2: null, o3: null },
      hourly: [{ time: "2026-11-29T08:00", aqi: null }],
    });
    render(<ReadingDisplayCard reading={manualReading} />);
    assert.ok(screen.getByText("Unavailable"));
  });
});

describe("ActionPlanSection and ImpactExplorerSection", () => {
  it("personalizes rationales, handles personalize errors, toggles actions, and handles empty groups", async () => {
    const { plan, evaluation, aiContext } = buildEngineFixtures();
    const toggled: string[] = [];
    let cleared = false;

    const okFetch: typeof fetch = async () =>
      makeJsonResponse({
        rationales: { "run-hepa-purifier": "HEPA keeps your child's indoor air much cleaner." },
        source: "ai",
      });

    render(
      <PlanAndImpactView
        plan={plan}
        evaluation={evaluation}
        aiContext={aiContext}
        communitySize={10}
        onToggleAction={(id) => toggled.push(id)}
        onClearSelected={() => {
          cleared = true;
        }}
        fetchImpl={okFetch}
      />,
    );

    assert.ok(screen.getByText("Low-emission routine"));
    assert.ok(screen.getByText("Indoor air hacks"));
    assert.ok(screen.getByText("Sustainable alternatives"));
    assert.ok(screen.getAllByText(/Community scale/).length > 0);
    assert.ok(screen.getByRole("table", { name: /4-block daily exposure breakdown/ }));

    fireEvent.click(screen.getByRole("button", { name: "Personalize reasons" }));
    await waitFor(() => {
      assert.ok(screen.getByText("AI-generated"));
      assert.ok(screen.getByText("HEPA keeps your child's indoor air much cleaner."));
    });

    const diyCheckbox = screen.getByRole("checkbox", { name: /MERV-13 DIY box-fan air filter/i }) as HTMLInputElement;
    assert.equal(diyCheckbox.disabled, true);

    const n95Checkbox = screen.getByRole("checkbox", { name: /Wear a snug N95/i });
    fireEvent.click(n95Checkbox);
    assert.equal(toggled.length, 1);

    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    assert.equal(cleared, true);

    const emptyEval = evaluateSelection(plan, []);
    render(
      <PlanAndImpactView
        plan={plan}
        evaluation={emptyEval}
        aiContext={aiContext}
        communitySize={1}
        onToggleAction={() => {}}
        onClearSelected={() => {}}
        fetchImpl={okFetch}
      />,
    );
    assert.ok(screen.getByText(/1 household\/wk/));

    const failFetch: typeof fetch = async () => makeJsonResponse({ error: "down" }, 502);
    const emptyPlan = { ...plan, actions: [] };
    render(<ActionPlanSection plan={emptyPlan} aiContext={aiContext} fetchImpl={failFetch} />);
    assert.ok(screen.getAllByText(/No additional actions needed/).length > 0);
    const buttons = screen.getAllByRole("button", { name: "Personalize reasons" });
    fireEvent.click(buttons[buttons.length - 1] as HTMLElement);
    await waitFor(() => {
      assert.ok(screen.getByRole("alert"));
    });

    const throwFetch: typeof fetch = async () => {
      throw new Error("net");
    };
    render(<ActionPlanSection plan={emptyPlan} aiContext={aiContext} fetchImpl={throwFetch} />);
    const buttons2 = screen.getAllByRole("button", { name: "Personalize reasons" });
    fireEvent.click(buttons2[buttons2.length - 1] as HTMLElement);
    await waitFor(() => {
      assert.ok(screen.getAllByRole("alert").length >= 2);
    });
  });
});

describe("BriefingPanel and AssistantPanel", () => {
  it("streams daily briefing, supports print trigger, fallback labels, and assistant Q&A", async () => {
    const { aiContext } = buildEngineFixtures();
    const originalPrint = window.print;
    let printCalls = 0;
    window.print = () => {
      printCalls += 1;
    };

    try {
      const briefingFetch: typeof fetch = async () =>
        makeSseResponse([
          "event: meta\ndata: {\"source\":\"fallback\"}\n\n",
          "event: chunk\ndata: {\"text\":\"Keep indoor air sealed today.\"}\n\n",
          "event: done\ndata: {\"ok\":true}\n\n",
        ]);

      render(<BriefingPanel aiContext={aiContext} fetchImpl={briefingFetch} />);
      fireEvent.click(screen.getByRole("button", { name: "Generate briefing" }));
      await waitFor(() => {
        assert.ok(screen.getByText("Keep indoor air sealed today."));
        assert.ok(screen.getByText("Template-based (AI unavailable)"));
      });
      fireEvent.click(screen.getByRole("button", { name: "Print briefing" }));
      assert.equal(printCalls, 1);

      const chatFetch: typeof fetch = async () =>
        makeSseResponse([
          "event: meta\ndata: {\"source\":\"ai\"}\n\n",
          "event: chunk\ndata: {\"text\":\"Use the 12:00-14:00 window with an N95.\"}\n\n",
          "event: done\ndata: {\"ok\":true}\n\n",
        ]);

      render(<AssistantPanel aiContext={aiContext} fetchImpl={chatFetch} />);
      fireEvent.click(screen.getByRole("button", { name: "Ask" }));
      assert.ok(screen.getByText("Enter a question before sending."));

      fireEvent.change(screen.getByLabelText("Your question"), { target: { value: "Is outdoor jog safe?" } });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Ask" }));
      });
      await waitFor(() => {
        assert.ok(screen.getByText("Use the 12:00-14:00 window with an N95."));
      });

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Which mask should I use?" }));
      });
    } finally {
      window.print = originalPrint;
    }
  });
});
