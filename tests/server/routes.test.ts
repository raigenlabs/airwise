import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type http from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "../../server/app.ts";
import type { AiClient } from "../../server/ai/geminiClient.ts";
import type { AirDataClient } from "../../server/data/airClient.ts";
import { PRODUCTION_CSP } from "../../server/middleware/security.ts";
import { AppError } from "../../server/middleware/errors.ts";
import { EMERGENCY_REDIRECT_MESSAGE } from "@shared/constants.ts";
import { makeReading } from "../helpers/factories.ts";

interface TestServerHandle {
  baseUrl: string;
  close: () => Promise<void>;
}

async function startTestServer(app: ReturnType<typeof createApp>): Promise<TestServerHandle> {
  const server: http.Server = await new Promise((resolve) => {
    const srv = app.listen(0, "127.0.0.1", () => resolve(srv));
  });
  const addr = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

const VALID_CONTEXT = {
  locationLabel: "Delhi, India",
  currentAqi: 185,
  tier: "unhealthy",
  bestWindow: { startTime: "2026-11-29T12:00", endTime: "2026-11-29T14:00", meanAqi: 100 },
  worstWindow: { startTime: "2026-11-29T07:00", endTime: "2026-11-29T09:00", meanAqi: 210 },
  sensitivities: {
    children: false,
    olderAdults: false,
    respiratoryOrHeart: false,
    pregnancy: false,
  },
  actions: [{ id: "run-hepa-purifier", title: "Run HEPA purifier", group: "indoor" }],
  selectedIds: ["run-hepa-purifier"],
};

describe("Express API integration", () => {
  let geocodeCalls = 0;
  let airCalls = 0;
  let failUpstream = false;
  let aiMode: "ok" | "unavailable" | "error" | "midstream_error" | "empty_stream" = "ok";

  const fakeAirClient: AirDataClient = {
    async searchLocations(query: string) {
      geocodeCalls += 1;
      if (failUpstream) {
        throw new AppError(502, "UPSTREAM_ERROR", "Upstream down");
      }
      return [
        {
          name: query,
          region: "Delhi",
          country: "India",
          lat: 28.65,
          lon: 77.23,
          timezone: "Asia/Kolkata",
        },
      ];
    },
    async fetchAirQuality(lat: number, lon: number, meta = {}) {
      airCalls += 1;
      if (failUpstream) {
        throw new AppError(502, "UPSTREAM_ERROR", "Upstream down");
      }
      return makeReading({
        location: {
          name: meta.name || "Delhi",
          region: meta.region || "Delhi",
          country: meta.country || "India",
          lat,
          lon,
          timezone: "Asia/Kolkata",
        },
      });
    },
  };

  const fakeAiClient: AiClient = {
    isAvailable: () => aiMode !== "unavailable",
    async generatePlanRationales() {
      if (aiMode === "error") throw new Error("AI failed");
      return [
        { id: "run-hepa-purifier", rationale: "Filters indoor smog effectively for your household." },
        { id: "invented-id", rationale: "Should be dropped" },
      ];
    },
    async streamText({ onChunk }) {
      if (aiMode === "error") throw new Error("AI failed");
      if (aiMode === "empty_stream") return;
      if (aiMode === "midstream_error") {
        onChunk("First part ");
        throw new Error("Midstream drop");
      }
      onChunk("   ");
      onChunk("Clean daily briefing chunk.");
    },
    async streamChat({ onChunk }) {
      if (aiMode === "error") throw new Error("AI failed");
      if (aiMode === "empty_stream") return;
      if (aiMode === "midstream_error") {
        onChunk("Partial ");
        throw new Error("Midstream drop");
      }
      onChunk("   ");
      onChunk("Grounded assistant reply.");
    },
  };

  let handle: TestServerHandle;

  before(async () => {
    const app = createApp({
      aiClient: fakeAiClient,
      airClient: fakeAirClient,
      isProduction: true,
      aiBucketCapacity: 20,
      dataBucketCapacity: 20,
    });
    handle = await startTestServer(app);
  });

  after(async () => {
    await handle.close();
  });

  it("serves health check with production CSP and omits CSP in development mode", async () => {
    const res = await fetch(`${handle.baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.equal(res.headers.get("content-security-policy"), PRODUCTION_CSP);
    assert.equal(res.headers.get("x-powered-by"), null);

    const devServer = await startTestServer(
      createApp({ aiClient: fakeAiClient, airClient: fakeAirClient, isProduction: false }),
    );
    try {
      const devRes = await fetch(`${devServer.baseUrl}/api/health`);
      assert.equal(devRes.headers.get("content-security-policy"), null);
    } finally {
      await devServer.close();
    }
  });

  it("validates geocode and air-quality queries, caches hits, and returns 502 on upstream failure", async () => {
    const badGeo = await fetch(`${handle.baseUrl}/api/geocode?q=a`);
    assert.equal(badGeo.status, 400);

    const geo1 = await fetch(`${handle.baseUrl}/api/geocode?q=Delhi`);
    assert.equal(geo1.status, 200);
    const geo2 = await fetch(`${handle.baseUrl}/api/geocode?q=delhi`);
    assert.equal(geo2.status, 200);
    assert.equal(geocodeCalls, 1);

    const badAq = await fetch(`${handle.baseUrl}/api/air-quality?lat=bad&lon=77`);
    assert.equal(badAq.status, 400);

    const aq1 = await fetch(`${handle.baseUrl}/api/air-quality?lat=28.651&lon=77.234`);
    assert.equal(aq1.status, 200);
    const aq2 = await fetch(`${handle.baseUrl}/api/air-quality?lat=28.654&lon=77.232&name=New+Delhi`);
    assert.equal(aq2.status, 200);
    assert.equal(airCalls, 1);

    failUpstream = true;
    const geoErr = await fetch(`${handle.baseUrl}/api/geocode?q=Mumbai`);
    assert.equal(geoErr.status, 502);
    const aqErr = await fetch(`${handle.baseUrl}/api/air-quality?lat=19.07&lon=72.87`);
    assert.equal(aqErr.status, 502);
    failUpstream = false;
  });

  it("handles plan-explain validation, AI filtering, unavailable key, and fallback", async () => {
    const badRes = await fetch(`${handle.baseUrl}/api/plan-explain`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: null }),
    });
    assert.equal(badRes.status, 400);

    aiMode = "ok";
    const okRes = await fetch(`${handle.baseUrl}/api/plan-explain`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT }),
    });
    const okJson = (await okRes.json()) as { rationales: Record<string, string>; source: string };
    assert.equal(okJson.source, "ai");
    assert.equal(okJson.rationales["invented-id"], undefined);

    aiMode = "unavailable";
    const unavailRes = await fetch(`${handle.baseUrl}/api/plan-explain`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT }),
    });
    assert.equal(((await unavailRes.json()) as { source: string }).source, "fallback");

    aiMode = "error";
    const fbRes = await fetch(`${handle.baseUrl}/api/plan-explain`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT }),
    });
    assert.equal(((await fbRes.json()) as { source: string }).source, "fallback");
    aiMode = "ok";
  });

  it("streams briefing and assistant SSE responses, fallbacks, emergency redirect, and errors", async () => {
    const briefOk = await fetch(`${handle.baseUrl}/api/briefing-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT }),
    });
    const briefText = await briefOk.text();
    assert.ok(briefText.includes('"source":"ai"'));
    assert.ok(briefText.includes("Clean daily briefing chunk."));
    assert.ok(briefText.includes("event: done"));

    const assistOk = await fetch(`${handle.baseUrl}/api/assistant-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT, message: "Which mask?", history: [] }),
    });
    assert.ok((await assistOk.text()).includes("Grounded assistant reply."));

    aiMode = "error";
    const briefErrFb = await fetch(`${handle.baseUrl}/api/briefing-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT }),
    });
    assert.ok((await briefErrFb.text()).includes('"source":"fallback"'));

    const assistErrFb = await fetch(`${handle.baseUrl}/api/assistant-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT, message: "Which mask?", history: [] }),
    });
    assert.ok((await assistErrFb.text()).includes('"source":"fallback"'));

    aiMode = "empty_stream";
    const briefEmpty = await fetch(`${handle.baseUrl}/api/briefing-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT }),
    });
    assert.ok((await briefEmpty.text()).includes('"source":"fallback"'));

    const assistEmpty = await fetch(`${handle.baseUrl}/api/assistant-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT, message: "Which mask?", history: [] }),
    });
    assert.ok((await assistEmpty.text()).includes('"source":"fallback"'));

    aiMode = "midstream_error";
    const midErr = await fetch(`${handle.baseUrl}/api/briefing-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT }),
    });
    assert.ok((await midErr.text()).includes("event: error"));

    const assistMidErr = await fetch(`${handle.baseUrl}/api/assistant-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT, message: "Which mask?", history: [] }),
    });
    assert.ok((await assistMidErr.text()).includes("event: error"));

    aiMode = "unavailable";
    const briefUnavail = await fetch(`${handle.baseUrl}/api/briefing-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT }),
    });
    assert.ok((await briefUnavail.text()).includes('"source":"fallback"'));

    const assistFallback = await fetch(`${handle.baseUrl}/api/assistant-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT, message: "Which mask?", history: [] }),
    });
    assert.ok((await assistFallback.text()).includes('"source":"fallback"'));

    const emergencyRes = await fetch(`${handle.baseUrl}/api/assistant-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context: VALID_CONTEXT, message: "I have trouble breathing", history: [] }),
    });
    assert.ok((await emergencyRes.text()).includes(EMERGENCY_REDIRECT_MESSAGE));
    aiMode = "ok";
  });

  it("enforces 429 rate limits, 400 malformed JSON, 413 oversized payload, and 404 JSON", async () => {
    const notFound = await fetch(`${handle.baseUrl}/api/does-not-exist`);
    assert.equal(notFound.status, 404);

    const badJson = await fetch(`${handle.baseUrl}/api/plan-explain`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    assert.equal(badJson.status, 400);

    const bigBody = JSON.stringify({ context: VALID_CONTEXT, pad: "x".repeat(25000) });
    const tooLarge = await fetch(`${handle.baseUrl}/api/plan-explain`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: bigBody,
    });
    assert.equal(tooLarge.status, 413);

    const limitedSrv = await startTestServer(
      createApp({ aiClient: fakeAiClient, airClient: fakeAirClient, aiBucketCapacity: 1 }),
    );
    try {
      const r1 = await fetch(`${limitedSrv.baseUrl}/api/plan-explain`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context: VALID_CONTEXT }),
      });
      assert.equal(r1.status, 200);
      const r2 = await fetch(`${limitedSrv.baseUrl}/api/plan-explain`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context: VALID_CONTEXT }),
      });
      assert.equal(r2.status, 429);
    } finally {
      await limitedSrv.close();
    }
  });
});
