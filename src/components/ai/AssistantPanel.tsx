import { useRef, useState, type FormEvent, type ReactElement } from "react";
import { VALIDATION_LIMITS } from "@shared/constants.ts";
import type { AiOutputSource, ChatMessage } from "@shared/types.ts";
import type { AiContextPayload } from "@shared/validationAi.ts";
import { useAiStream } from "../../hooks/useAiStream.ts";
import { Button } from "../ui/Button.tsx";
import { Card } from "../ui/Card.tsx";
import { Field } from "../ui/Field.tsx";
import { AiSourceLabel } from "../ui/StatusBadge.tsx";
import { UI_ALERT_BOX, UI_INPUT } from "../ui/styles.ts";

/** Props for AssistantPanel grounded Q&A chat. */
export interface AssistantPanelProps {
  aiContext: AiContextPayload;
  fetchImpl?: typeof fetch;
}

interface UiChatTurn extends ChatMessage {
  id: string;
}

const QUICK_PROMPTS: readonly string[] = [
  "Is it OK for my kid to play outside today?",
  "Which mask should I use?",
  "What if I only change my commute?",
];

function ChatTranscript({
  turns,
  streamingText,
  isStreaming,
}: {
  turns: UiChatTurn[];
  streamingText: string;
  isStreaming: boolean;
}): ReactElement {
  return (
    <div
      role="log"
      aria-live="polite"
      aria-busy={isStreaming}
      className="mt-4 max-h-80 space-y-3 overflow-y-auto rounded-lg border border-[var(--aw-divider)] bg-[var(--aw-bg)] p-4"
    >
      {turns.length === 0 && !streamingText ? (
        <p className="text-sm text-[var(--aw-text-muted)]">
          Ask a question about today&apos;s air quality, timing outdoor play, masks, or cleaner routines.
        </p>
      ) : null}
      {turns.map((turn) => (
        <div
          key={turn.id}
          className={`rounded-lg p-3 text-sm ${
            turn.role === "user"
              ? "border border-[var(--aw-divider)] bg-[var(--aw-surface)] font-medium"
              : "bg-[var(--aw-surface-muted)]"
          }`}
        >
          <p className="text-xs font-semibold text-[var(--aw-text-muted)]">
            {turn.role === "user" ? "You" : "AirWise"}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-[var(--aw-text)]">{turn.text}</p>
        </div>
      ))}
      {isStreaming ? (
        <div className="rounded-lg bg-[var(--aw-surface-muted)] p-3 text-sm">
          <p className="text-xs font-semibold text-[var(--aw-text-muted)]">AirWise</p>
          <p className="mt-1 whitespace-pre-wrap text-[var(--aw-text)]">
            {streamingText || "Thinking..."}
          </p>
        </div>
      ) : null}
    </div>
  );
}

function QuickPromptsBar({
  disabled,
  onSelectPrompt,
}: {
  disabled: boolean;
  onSelectPrompt: (prompt: string) => void;
}): ReactElement {
  return (
    <div className="mt-3 flex flex-wrap gap-2 no-print">
      {QUICK_PROMPTS.map((prompt) => (
        <Button key={prompt} type="button" variant="secondary" disabled={disabled} onClick={() => onSelectPrompt(prompt)}>
          {prompt}
        </Button>
      ))}
    </div>
  );
}

function QuestionForm({
  question,
  setQuestion,
  inputError,
  isStreaming,
  onSubmit,
  onStop,
}: {
  question: string;
  setQuestion: (val: string) => void;
  inputError: string | null;
  isStreaming: boolean;
  onSubmit: (e: FormEvent) => void;
  onStop: () => void;
}): ReactElement {
  return (
    <form onSubmit={onSubmit} className="mt-4 flex flex-wrap items-end gap-2 no-print" noValidate>
      <div className="min-w-[240px] flex-1">
        <Field id="assistant-question-input" label="Your question" error={inputError ?? undefined}>
          {(ariaProps) => (
            <input
              {...ariaProps}
              type="text"
              maxLength={VALIDATION_LIMITS.maxChatMessageLength}
              value={question}
              placeholder="Ask about outdoor timing, masks, or indoor air..."
              onChange={(e) => setQuestion(e.target.value)}
              className={UI_INPUT}
            />
          )}
        </Field>
      </div>
      {isStreaming ? (
        <Button type="button" variant="danger" onClick={onStop}>
          Stop
        </Button>
      ) : (
        <Button type="submit">Ask</Button>
      )}
    </form>
  );
}

function AssistantHeader({ source }: { source: AiOutputSource | null }): ReactElement {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 id="assistant-panel-heading" className="text-base font-semibold text-[var(--aw-text)]">
          Ask AirWise Assistant
        </h3>
        <p className="mt-1 text-xs text-[var(--aw-text-muted)]">
          Answers use your current reading and household setup, never medical diagnosis.
        </p>
      </div>
      {source ? <AiSourceLabel source={source} /> : null}
    </div>
  );
}

/** Grounded GenAI Q&A assistant using SSE streaming and template fallbacks. */
export function AssistantPanel({ aiContext, fetchImpl }: AssistantPanelProps): ReactElement {
  const stream = useAiStream(fetchImpl);
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<UiChatTurn[]>([]);
  const [inputError, setInputError] = useState<string | null>(null);
  const seqRef = useRef(0);
  const isStreaming = stream.status === "streaming";

  const sendQuestion = async (rawText: string): Promise<void> => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setInputError("Enter a question before sending.");
      return;
    }
    setInputError(null);
    const history: ChatMessage[] = turns
      .slice(-VALIDATION_LIMITS.maxChatHistoryTurns)
      .map(({ role, text }) => ({ role, text }));
    seqRef.current += 1;
    setTurns((prev) => [...prev, { id: `u-${seqRef.current}`, role: "user", text: trimmed }]);
    setQuestion("");

    const reply = await stream.start("/api/assistant-stream", { context: aiContext, message: trimmed, history });
    if (reply.trim()) {
      seqRef.current += 1;
      setTurns((prev) => [...prev, { id: `a-${seqRef.current}`, role: "assistant", text: reply }]);
      stream.reset();
    }
  };

  return (
    <Card as="section" ariaLabelledBy="assistant-panel-heading">
      <AssistantHeader source={stream.source} />
      <QuickPromptsBar disabled={isStreaming} onSelectPrompt={(p) => void sendQuestion(p)} />
      <ChatTranscript turns={turns} streamingText={stream.text} isStreaming={isStreaming} />
      {stream.error ? (
        <p role="alert" className={`mt-3 ${UI_ALERT_BOX}`}>
          {stream.error}
        </p>
      ) : null}
      <QuestionForm
        question={question}
        setQuestion={setQuestion}
        inputError={inputError}
        isStreaming={isStreaming}
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(question);
        }}
        onStop={stream.stop}
      />
    </Card>
  );
}
