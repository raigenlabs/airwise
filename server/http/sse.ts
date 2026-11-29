/** Shared Server-Sent Events stream helper handling headers, client disconnect, and clean termination. */

import type { Request, Response } from "express";

/** Minimal writer interface exposed to SSE stream producers. */
export interface SseWriter {
  sendChunk: (text: string) => void;
  sendMeta: (meta: Record<string, string>) => void;
  sendError: (message: string, code: string) => void;
  isClosed: () => boolean;
}

/** Initialize an SSE response, wire abort on client disconnect, and execute producer cleanly. */
export async function streamSseResponse(
  req: Request,
  res: Response,
  producer: (writer: SseWriter, signal: AbortSignal) => Promise<void>,
): Promise<void> {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const controller = new AbortController();
  let closed = false;

  const onDisconnect = (): void => {
    if (!res.writableEnded) {
      closed = true;
      controller.abort();
    }
  };

  req.on("aborted", onDisconnect);
  res.on("close", onDisconnect);

  const writeEvent = (event: string, data: Record<string, unknown>): void => {
    if (closed || res.writableEnded) {
      return;
    }
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const writer: SseWriter = {
    sendChunk: (text: string): void => writeEvent("chunk", { text }),
    sendMeta: (meta: Record<string, string>): void => writeEvent("meta", meta),
    sendError: (message: string, code: string): void => writeEvent("error", { error: message, code }),
    isClosed: (): boolean => closed,
  };

  try {
    await producer(writer, controller.signal);
    if (!closed && !res.writableEnded) {
      writeEvent("done", { ok: true });
    }
  } catch {
    if (!closed && !res.writableEnded) {
      writer.sendError("Unable to complete stream.", "STREAM_FAILED");
    }
  } finally {
    req.off("aborted", onDisconnect);
    res.off("close", onDisconnect);
    if (!res.writableEnded) {
      res.end();
    }
  }
}
