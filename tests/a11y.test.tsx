import { describe, it } from "node:test";
import assert from "node:assert/strict";
import axe from "axe-core";
import { render } from "@testing-library/react";
import { DAYTIME_WINDOW_BOUNDS, RECOMMENDED_WINDOW_HOURS } from "@shared/constants.ts";
import { buildPlan, evaluateSelection } from "@shared/engine.ts";
import { computeRiskTier } from "@shared/risk.ts";
import type { AiContextPayload } from "@shared/validationAi.ts";
import { findWindow } from "@shared/window.ts";
import App from "../src/App.tsx";
import { AirNowSection } from "../src/components/air/AirNowSection.tsx";
import { AssistantPanel } from "../src/components/ai/AssistantPanel.tsx";
import { BriefingPanel } from "../src/components/ai/BriefingPanel.tsx";
import { PlanAndImpactView } from "../src/components/plan/PlanAndImpactView.tsx";
import { HouseholdProfileForm } from "../src/components/profile/HouseholdProfileForm.tsx";
import { ProfileProvider } from "../src/state/ProfileContext.tsx";
import { makeProfile, makeReading } from "./helpers/factories.ts";

async function assertNoAxeViolations(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      "color-contrast": { enabled: false },
    },
  });
  assert.deepEqual(
    results.violations.map((v) => `${v.id}: ${v.help}`),
    [],
  );
}

describe("Accessibility (axe-core WCAG 2.1 AA)", () => {
  it("reports zero axe violations on App shell, AirNowSection, HouseholdProfileForm, PlanAndImpactView, and AI panels", async () => {
    const appRender = render(<App />);
    await assertNoAxeViolations(appRender.container);

    const profile = makeProfile({
      sensitivities: { children: true, olderAdults: false, respiratoryOrHeart: false, pregnancy: false },
      purifier: "none",
      windowsHabit: "open",
      commuteMode: "car",
      cookingFuel: "biomass",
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

    const airRender = render(
      <AirNowSection
        geocodeResults={[reading.location]}
        geocodeStatus="success"
        geocodeError={null}
        onSearchLocations={async () => {}}
        onScheduleSearch={() => {}}
        onSelectLocation={async () => {}}
        reading={reading}
        airStatus="ready"
        airError={null}
        onApplyManualAqi={() => null}
        plan={plan}
      />,
    );
    await assertNoAxeViolations(airRender.container);

    const profileRender = render(
      <ProfileProvider initialProfile={profile}>
        <HouseholdProfileForm />
      </ProfileProvider>,
    );
    await assertNoAxeViolations(profileRender.container);

    const planRender = render(
      <PlanAndImpactView
        plan={plan}
        evaluation={evaluation}
        aiContext={aiContext}
        communitySize={profile.communitySize}
        onToggleAction={() => {}}
        onClearSelected={() => {}}
      />,
    );
    await assertNoAxeViolations(planRender.container);

    const aiRender = render(
      <div>
        <BriefingPanel aiContext={aiContext} />
        <AssistantPanel aiContext={aiContext} />
      </div>,
    );
    await assertNoAxeViolations(aiRender.container);
  });
});
