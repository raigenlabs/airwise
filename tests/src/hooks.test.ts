import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { act, renderHook } from "@testing-library/react";
import { useGeocode } from "../../src/hooks/useGeocode.ts";
import { useAirQuality } from "../../src/hooks/useAirQuality.ts";
import { useEngine } from "../../src/hooks/useEngine.ts";
import { useAiStream } from "../../src/hooks/useAiStream.ts";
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

describe("useGeocode", () => {
  it("validates short queries, fetches locations, handles errors, and schedules debounced search", async () => {
    let calls = 0;
    const mockFetch: typeof fetch = async () => {
      calls += 1;
      return makeJsonResponse({
        results: [
          { name: "Delhi", region: "Delhi", country: "India", lat: 28.65, lon: 77.23, timezone: "Asia/Kolkata" },
        ],
      });
    };

    const { result } = renderHook(() => useGeocode(mockFetch));
    assert.equal(result.current.status, "idle");

    await act(async () => {
      await result.current.searchNow("a");
    });
    assert.equal(result.current.status, "error");
    assert.match(result.current.error ?? "", /at least 2/);

    act(() => {
      result.current.clearError();
    });
    assert.equal(result.current.error, null);

    await act(async () => {
      await result.current.searchNow("Delhi");
    });
    assert.equal(result.current.status, "success");
    assert.equal(result.current.results.length, 1);
    assert.equal(calls, 1);

    act(() => {
      result.current.scheduleSearch("x");
    });
    assert.equal(result.current.status, "idle");
    assert.deepEqual(result.current.results, []);

    act(() => {
      result.current.scheduleSearch("Lahore");
    });

    const failFetch: typeof fetch = async () => makeJsonResponse({ error: "bad" }, 502);
    const { result: failHook } = renderHook(() => useGeocode(failFetch));
    await act(async () => {
      await failHook.current.searchNow("Delhi");
    });
    assert.equal(failHook.current.status, "error");

    const throwFetch: typeof fetch = async () => {
      throw new Error("Network down");
    };
    const { result: throwHook } = renderHook(() => useGeocode(throwFetch));
    await act(async () => {
      await throwHook.current.searchNow("Delhi");
    });
    assert.equal(throwHook.current.status, "error");
  });
});

describe("useAirQuality", () => {
  it("fetches location air quality, handles upstream failure, and supports manual AQI fallback", async () => {
    const sample = makeReading();
    const okFetch: typeof fetch = async () => makeJsonResponse(sample);
    const { result } = renderHook(() => useAirQuality(okFetch));

    await act(async () => {
      await result.current.fetchForLocation(sample.location);
    });
    assert.equal(result.current.status, "ready");
    assert.equal(result.current.reading?.currentAqi, 185);

    let errMsg: string | null = null;
    act(() => {
      errMsg = result.current.applyManualAqi("999", "Home");
    });
    assert.match(errMsg ?? "", /between 0 and 500/);

    let okMsg: string | null = "unexpected";
    act(() => {
      okMsg = result.current.applyManualAqi("220", "South Delhi");
    });
    assert.equal(okMsg, null);
    assert.equal(result.current.reading?.source, "manual");
    assert.equal(result.current.reading?.currentAqi, 220);
    assert.equal(result.current.reading?.location.name, "South Delhi");

    act(() => {
      okMsg = result.current.applyManualAqi("120", "   ");
    });
    assert.equal(okMsg, null);
    assert.equal(result.current.reading?.location.name, "Manual location");

    const failFetch: typeof fetch = async () => makeJsonResponse({ error: "down" }, 502);
    const { result: failHook } = renderHook(() => useAirQuality(failFetch));
    await act(async () => {
      await failHook.current.fetchForLocation(sample.location);
    });
    assert.equal(failHook.current.status, "error");
    assert.match(failHook.current.error ?? "", /unreachable/);

    const throwFetch: typeof fetch = async () => {
      throw new Error("offline");
    };
    const { result: throwHook } = renderHook(() => useAirQuality(throwFetch));
    await act(async () => {
      await throwHook.current.fetchForLocation(sample.location);
    });
    assert.equal(throwHook.current.status, "error");

    const abortFetch: typeof fetch = async (_url, init) =>
      new Promise<Response>((resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        setTimeout(() => resolve(makeJsonResponse(sample)), 50);
      });
    const { result: abortHook } = renderHook(() => useAirQuality(abortFetch));
    await act(async () => {
      const p1 = abortHook.current.fetchForLocation(sample.location);
      const p2 = abortHook.current.fetchForLocation(sample.location);
      await Promise.all([p1, p2]);
    });
    assert.equal(abortHook.current.status, "ready");
  });
});

describe("useEngine", () => {
  it("derives plan, evaluation, toggles actions, clears selection, and produces aiContext", () => {
    const profile = makeProfile({ sensitivities: { children: true, olderAdults: false, respiratoryOrHeart: false, pregnancy: false } });
    const reading = makeReading();

    const { result: emptyResult } = renderHook(() => useEngine(profile, null));
    assert.equal(emptyResult.current.plan, null);
    assert.equal(emptyResult.current.evaluation, null);
    assert.equal(emptyResult.current.aiContext, null);

    const { result } = renderHook(() => useEngine(profile, reading));
    assert.ok(result.current.plan);
    assert.ok(result.current.evaluation);
    assert.ok(result.current.aiContext);
    assert.equal(result.current.aiContext?.currentAqi, 185);

    const firstId = result.current.plan?.actions[0]?.id ?? "";
    assert.ok(firstId.length > 0);

    act(() => {
      result.current.toggleAction(firstId);
    });
    assert.equal(result.current.selectedIds.includes(firstId), true);
    assert.ok((result.current.evaluation?.eiReduction ?? 0) >= 0);

    act(() => {
      result.current.toggleAction(firstId);
    });
    assert.equal(result.current.selectedIds.includes(firstId), false);

    act(() => {
      result.current.toggleAction(firstId);
      result.current.clearSelected();
    });
    assert.deepEqual(result.current.selectedIds, []);
  });
});

describe("useAiStream", () => {
  it("parses SSE chunks, handles malformed blocks, meta source, error events, network errors, stop, and reset", async () => {
    const sseFetch: typeof fetch = async () =>
      makeSseResponse([
        "event: meta\ndata: {\"source\":\"ai\"}\n\n",
        "event: chunk\ndata: {bad-json}\n\n",
        "event: chunk\ndata: [1,2,3]\n\n",
        "event: chunk\ndata: {\"text\":\"Hello \"}\n\n",
        "event: chunk\ndata: {\"text\":\"family\"}\n\n",
        "event: done\ndata: {\"ok\":true}\n\n",
      ]);

    const { result } = renderHook(() => useAiStream(sseFetch));
    await act(async () => {
      const full = await result.current.start("/api/briefing-stream", { context: {} });
      assert.equal(full, "Hello family");
    });
    assert.equal(result.current.status, "done");
    assert.equal(result.current.source, "ai");
    assert.equal(result.current.text, "Hello family");

    act(() => {
      result.current.reset();
    });
    assert.equal(result.current.status, "idle");
    assert.equal(result.current.text, "");
    assert.equal(result.current.source, null);

    const errEventFetch: typeof fetch = async () =>
      makeSseResponse(["event: error\ndata: {\"error\":\"Rate limited\"}\n\n"]);
    const { result: errEventHook } = renderHook(() => useAiStream(errEventFetch));
    await act(async () => {
      await errEventHook.current.start("/api/briefing-stream", {});
    });
    assert.equal(errEventHook.current.status, "error");
    assert.equal(errEventHook.current.error, "Rate limited");

    const httpFailFetch: typeof fetch = async () => makeJsonResponse({ error: "bad" }, 500);
    const { result: httpFailHook } = renderHook(() => useAiStream(httpFailFetch));
    await act(async () => {
      await httpFailHook.current.start("/api/briefing-stream", {});
    });
    assert.equal(httpFailHook.current.status, "error");
    assert.match(httpFailHook.current.error ?? "", /Unable to reach/);

    const throwFetch: typeof fetch = async () => {
      throw new Error("Connection reset");
    };
    const { result: throwHook } = renderHook(() => useAiStream(throwFetch));
    await act(async () => {
      await throwHook.current.start("/api/briefing-stream", {});
    });
    assert.equal(throwHook.current.status, "error");
    assert.match(throwHook.current.error ?? "", /Connection closed/);

    const pendingFetch: typeof fetch = () => new Promise<Response>(() => {});
    const { result: abortHook } = renderHook(() => useAiStream(pendingFetch));
    act(() => {
      void abortHook.current.start("/api/briefing-stream", {});
    });
    assert.equal(abortHook.current.status, "streaming");
    act(() => {
      abortHook.current.stop();
    });
    assert.equal(abortHook.current.status, "done");
  });
});
