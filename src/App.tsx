import { lazy, Suspense, useEffect, useRef, useState, type ReactElement, type RefObject } from "react";
import { AirNowSection } from "./components/air/AirNowSection.tsx";
import {
  APP_SECTIONS,
  HeaderNav,
  PersistentDisclaimerFooter,
  type AppSectionId,
} from "./components/layout/HeaderNav.tsx";
import { Card } from "./components/ui/Card.tsx";
import { ErrorBoundary } from "./components/ui/ErrorBoundary.tsx";
import { UI_SECTION_HEADING } from "./components/ui/styles.ts";
import { useAirQuality } from "./hooks/useAirQuality.ts";
import { useEngine } from "./hooks/useEngine.ts";
import { useGeocode } from "./hooks/useGeocode.ts";
import { ProfileProvider, useProfileDispatch, useProfileState } from "./state/ProfileContext.tsx";
import { clearStoredData } from "./state/storage.ts";

const HouseholdProfileForm = lazy(() =>
  import("./components/profile/HouseholdProfileForm.tsx").then((m) => ({
    default: m.HouseholdProfileForm,
  })),
);
const PlanAndImpactView = lazy(() =>
  import("./components/plan/PlanAndImpactView.tsx").then((m) => ({
    default: m.PlanAndImpactView,
  })),
);
const BriefingPanel = lazy(() =>
  import("./components/ai/BriefingPanel.tsx").then((m) => ({ default: m.BriefingPanel })),
);
const AssistantPanel = lazy(() =>
  import("./components/ai/AssistantPanel.tsx").then((m) => ({ default: m.AssistantPanel })),
);

function SectionLoadingNotice(): ReactElement {
  return (
    <p role="status" className="text-sm text-[var(--aw-text-muted)]">
      Loading section...
    </p>
  );
}

function AiSectionContent({
  headingRef,
  aiContext,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  aiContext: ReturnType<typeof useEngine>["aiContext"];
}): ReactElement {
  return (
    <div className="space-y-6">
      <h2 ref={headingRef} tabIndex={-1} className={UI_SECTION_HEADING}>
        Daily Briefing & Assistant
      </h2>
      {!aiContext ? (
        <Card>
          <p className="text-sm text-[var(--aw-text-muted)]">
            Select a location or enter a manual AQI reading in Air Now first to unlock personalized
            daily briefings and assistant Q&A.
          </p>
        </Card>
      ) : (
        <Suspense fallback={<SectionLoadingNotice />}>
          <BriefingPanel aiContext={aiContext} />
          <AssistantPanel aiContext={aiContext} />
        </Suspense>
      )}
    </div>
  );
}

interface WorkspaceContentProps {
  section: AppSectionId;
  headingRef: RefObject<HTMLHeadingElement | null>;
  resetRevision: number;
  geocode: ReturnType<typeof useGeocode>;
  air: ReturnType<typeof useAirQuality>;
  engine: ReturnType<typeof useEngine>;
  communitySize: number;
}

function WorkspaceMainContent({
  section,
  headingRef,
  resetRevision,
  geocode,
  air,
  engine,
  communitySize,
}: WorkspaceContentProps): ReactElement {
  if (section === "profile") {
    return (
      <Suspense fallback={<SectionLoadingNotice />}>
        <HouseholdProfileForm key={resetRevision} headingRef={headingRef} />
      </Suspense>
    );
  }
  if (section === "plan") {
    return (
      <Suspense fallback={<SectionLoadingNotice />}>
        <PlanAndImpactView
          headingRef={headingRef}
          plan={engine.plan}
          evaluation={engine.evaluation}
          aiContext={engine.aiContext}
          communitySize={communitySize}
          onToggleAction={engine.toggleAction}
          onClearSelected={engine.clearSelected}
        />
      </Suspense>
    );
  }
  if (section === "ai") {
    return <AiSectionContent headingRef={headingRef} aiContext={engine.aiContext} />;
  }
  return (
    <AirNowSection
      headingRef={headingRef}
      geocodeResults={geocode.results}
      geocodeStatus={geocode.status}
      geocodeError={geocode.error}
      onSearchLocations={geocode.searchNow}
      onScheduleSearch={geocode.scheduleSearch}
      onSelectLocation={air.fetchForLocation}
      reading={air.reading}
      airStatus={air.status}
      airError={air.error}
      onApplyManualAqi={air.applyManualAqi}
      plan={engine.plan}
    />
  );
}

function AirWiseWorkspace(): ReactElement {
  const [section, setSection] = useState<AppSectionId>("air");
  const [resetRevision, setResetRevision] = useState(0);
  const profile = useProfileState();
  const dispatch = useProfileDispatch();
  const geocode = useGeocode();
  const air = useAirQuality();
  const engine = useEngine(profile, air.reading);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const hasNavigatedRef = useRef(false);

  useEffect(() => {
    const meta = APP_SECTIONS.find((s) => s.id === section);
    if (meta) document.title = meta.title;
    if (hasNavigatedRef.current) headingRef.current?.focus();
  }, [section]);

  const handleSelectSection = (next: AppSectionId): void => {
    hasNavigatedRef.current = true;
    setSection(next);
  };

  const handleClearAllData = (): void => {
    clearStoredData();
    dispatch({ type: "RESET_PROFILE" });
    engine.clearSelected();
    setResetRevision((n) => n + 1);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--aw-bg)] text-[var(--aw-text)]">
      <HeaderNav activeSection={section} onSelectSection={handleSelectSection} onClearAllData={handleClearAllData} />
      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <WorkspaceMainContent
          section={section}
          headingRef={headingRef}
          resetRevision={resetRevision}
          geocode={geocode}
          air={air}
          engine={engine}
          communitySize={profile.communitySize}
        />
      </main>
      <PersistentDisclaimerFooter />
    </div>
  );
}

/** Root AirWise application wrapped in ErrorBoundary and ProfileProvider. */
export default function App(): ReactElement {
  return (
    <ErrorBoundary>
      <ProfileProvider>
        <AirWiseWorkspace />
      </ProfileProvider>
    </ErrorBoundary>
  );
}
