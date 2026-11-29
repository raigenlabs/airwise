import { useCallback, useEffect, useRef, useState } from "react";
import type { AiOutputSource } from "@shared/types.ts";

/** SSE stream lifecycle status. */
export type StreamStatus = "idle" | "streaming" | "done" | "error";

/** Return contract for useAiStream hook. */
export interface UseAiStreamResult {
  text: string;
  source: AiOutputSource | null;
  status: StreamStatus;
  error: string | null;
  start: (url: string, body: unknown) => Promise<string>;
  stop: () => void;
  reset: () => void;
}

interface ParsedSseEvent {
  event: string;
  data: Record<string, unknown>;
}

interface StreamHandlers {
  onChunk: (chunk: string) => void;
  onSource: (source: AiOutputSource) => void;
  onError: (message: string) => void;
}

interface StreamPostParams {
  fetchImpl: typeof fetch;
  url: string;
  body: unknown;
  signal: AbortSignal;
  handlers: StreamHandlers;
}

function parseSseBlock(rawBlock: string): ParsedSseEvent | null {
  const lines = rawBlock.split("\n");
  let eventName = "message";
  let dataStr = "";
  for (const line of lines) {
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataStr += line.slice(5).trim();
    }
  }
  if (!dataStr) return null;
  try {
    const parsed = JSON.parse(dataStr) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    return { event: eventName, data: parsed as Record<string, unknown> };
  } catch {
    return null;
  }
}

function applyParsedEvent(evt: ParsedSseEvent, handlers: StreamHandlers): void {
  if (evt.event === "chunk" && typeof evt.data.text === "string") {
    handlers.onChunk(evt.data.text);
  } else if (evt.event === "meta" && (evt.data.source === "ai" || evt.data.source === "fallback")) {
    handlers.onSource(evt.data.source);
  } else if (evt.event === "error" && typeof evt.data.error === "string") {
    handlers.onError(evt.data.error);
  }
}

async function consumeSseStream(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  signal: AbortSignal,
  handlers: StreamHandlers,
): Promise<{ sawError: boolean; fullText: string }> {
  const decoder = new TextDecoder();
  let buffer = "";
  let sawError = false;
  let fullText = "";

  while (!signal.aborted) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      const parsed = parseSseBlock(block);
      if (!parsed) continue;
      applyParsedEvent(parsed, {
        onChunk: (chunk) => {
          fullText += chunk;
          handlers.onChunk(chunk);
        },
        onSource: handlers.onSource,
        onError: (msg) => {
          sawError = true;
          handlers.onError(msg);
        },
      });
    }
  }
  return { sawError, fullText };
}

async function executeStreamPost(
  params: StreamPostParams,
): Promise<{ status: StreamStatus; fullText: string }> {
  try {
    const res = await params.fetchImpl(params.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params.body),
      signal: params.signal,
    });
    if (!res.ok || !res.body) {
      params.handlers.onError("Unable to reach the assistant right now.");
      return { status: "error", fullText: "" };
    }
    const result = await consumeSseStream(
      res.body.getReader(),
      params.signal,
      params.handlers,
    );
    if (params.signal.aborted) return { status: "done", fullText: result.fullText };
    return { status: result.sawError ? "error" : "done", fullText: result.fullText };
  } catch {
    if (!params.signal.aborted) {
      params.handlers.onError("Connection closed before completion.");
      return { status: "error", fullText: "" };
    }
    return { status: "done", fullText: "" };
  }
}

function useRafTextBuffer(): {
  text: string;
  clearText: () => void;
  flush: () => void;
  queue: (chunk: string) => void;
} {
  const [text, setText] = useState("");
  const pendingRef = useRef("");
  const rafRef = useRef<number | null>(null);

  const flush = useCallback((): void => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (pendingRef.current) {
      const addition = pendingRef.current;
      pendingRef.current = "";
      setText((prev) => prev + addition);
    }
  }, []);

  const queue = useCallback(
    (chunk: string): void => {
      pendingRef.current += chunk;
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          flush();
        });
      }
    },
    [flush],
  );

  const clearText = useCallback((): void => {
    pendingRef.current = "";
    flush();
    setText("");
  }, [flush]);

  useEffect(() => () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
  }, []);

  return { text, clearText, flush, queue };
}

/** SSE streaming hook with AbortController, rAF text batching, and unmount cleanup. */
export function useAiStream(fetchImpl: typeof fetch = fetch): UseAiStreamResult {
  const buffer = useRafTextBuffer();
  const [source, setSource] = useState<AiOutputSource | null>(null);
  const [status, setStatus] = useState<StreamStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback((): void => {
    abortRef.current?.abort();
    abortRef.current = null;
    buffer.flush();
    setStatus((prev) => (prev === "streaming" ? "done" : prev));
  }, [buffer]);

  const reset = useCallback((): void => {
    abortRef.current?.abort();
    abortRef.current = null;
    buffer.clearText();
    setSource(null);
    setStatus("idle");
    setError(null);
  }, [buffer]);

  const start = useCallback(
    async (url: string, body: unknown): Promise<string> => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      buffer.clearText();
      setSource(null);
      setError(null);
      setStatus("streaming");

      const outcome = await executeStreamPost({
        fetchImpl,
        url,
        body,
        signal: controller.signal,
        handlers: { onChunk: buffer.queue, onSource: setSource, onError: setError },
      });
      buffer.flush();
      if (!controller.signal.aborted) {
        setStatus(outcome.status);
      }
      return outcome.fullText;
    },
    [buffer, fetchImpl],
  );

  useEffect(() => () => abortRef.current?.abort(), []);

  return { text: buffer.text, source, status, error, start, stop, reset };
}
