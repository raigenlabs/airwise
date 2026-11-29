import type { ReactElement } from "react";
import type { AiContextPayload } from "@shared/validationAi.ts";
import { useAiStream } from "../../hooks/useAiStream.ts";
import { Button } from "../ui/Button.tsx";
import { Card } from "../ui/Card.tsx";
import { AiSourceLabel } from "../ui/StatusBadge.tsx";
import { UI_ALERT_BOX } from "../ui/styles.ts";

/** Props for BriefingPanel SSE stream viewer. */
export interface BriefingPanelProps {
  aiContext: AiContextPayload;
  fetchImpl?: typeof fetch;
}

/** Printable daily household briefing streamed from /api/briefing-stream with template fallback. */
export function BriefingPanel({ aiContext, fetchImpl }: BriefingPanelProps): ReactElement {
  const stream = useAiStream(fetchImpl);
  const isStreaming = stream.status === "streaming";

  return (
    <Card as="section" ariaLabelledBy="briefing-panel-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="briefing-panel-heading" className="text-base font-semibold text-[var(--aw-text)]">
            Daily Household Briefing
          </h3>
          <p className="mt-1 text-xs text-[var(--aw-text-muted)]">
            Generates a short printable summary anchored strictly to your current AQI and chosen plan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          {stream.source ? <AiSourceLabel source={stream.source} /> : null}
          {isStreaming ? (
            <Button type="button" variant="danger" onClick={stream.stop}>
              Stop
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => void stream.start("/api/briefing-stream", { context: aiContext })}
            >
              Generate briefing
            </Button>
          )}
          {stream.text ? (
            <Button type="button" variant="secondary" onClick={() => window.print()}>
              Print briefing
            </Button>
          ) : null}
        </div>
      </div>

      {stream.error ? (
        <p role="alert" className={`mt-3 ${UI_ALERT_BOX}`}>
          {stream.error}
        </p>
      ) : null}

      <div
        role="log"
        aria-live="polite"
        aria-busy={isStreaming}
        className="mt-4 min-h-[120px] whitespace-pre-wrap rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-bg)] p-4 text-sm text-[var(--aw-text)]"
      >
        {stream.text || (isStreaming ? "Preparing your briefing..." : "Click Generate briefing to create today's printable summary.")}
      </div>
    </Card>
  );
}
