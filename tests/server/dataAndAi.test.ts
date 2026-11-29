import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createOpenMeteoClient, parseAirQualityResponse, parseGeocodeResponse } from "../../server/data/airClient.ts";
import { TtlCache } from "../../server/data/cache.ts";
import { createGeminiClient, type GeminiSdkLike } from "../../server/ai/geminiClient.ts";
import {
  buildAssistantUserPrompt,
  buildBriefingPrompt,
  buildPlanExplainPrompt,
  buildSystemPrompt,
  isEmergencyOrMedicalQuery,
} from "../../server/ai/prompts.ts";
import { containsForbiddenMetric, sanitizeAiText, validatePlanRationales } from "../../server/ai/validateAiOutput.ts";
import {
  buildFallbackAssistantReply,
  buildFallbackBriefing,
  buildFallbackRationales,
} from "../../server/ai/fallbacks.ts";
import { createRateLimiter } from "../../server/middleware/rateLimit.ts";
import { AppError, errorHandler } from "../../server/middleware/errors.ts";
import { EMERGENCY_REDIRECT_MESSAGE } from "@shared/constants.ts";
import type { AiContextPayload } from "@shared/validationAi.ts";
import { OPEN_METEO_AIR_QUALITY_FIXTURE, OPEN_METEO_GEOCODE_FIXTURE } from "../fixtures/openMeteo.ts";

const SAMPLE_CTX: AiContextPayload = {
  locationLabel: "Delhi, India",
  currentAqi: 226,
  tier: "very_unhealthy",
  bestWindow: { startTime: "2026-11-29T13:00", endTime: "2026-11-29T15:00", meanAqi: 115 },
  worstWindow: { startTime: "2026-11-29T07:00", endTime: "2026-11-29T09:00", meanAqi: 245 },
  sensitivities: {
    children: true,
    olderAdults: true,
    respiratoryOrHeart: true,
    pregnancy: true,
  },
  actions: [
    { id: "run-hepa-purifier", title: "Run HEPA purifier", group: "indoor" },
    { id: "wear-n95-outdoors", title: "Wear N95 outdoors", group: "routine" },
  ],
  selectedIds: ["run-hepa-purifier"],
};

describe("TtlCache and RateLimiter", () => {
  it("stores, expires by TTL, and evicts oldest entry at capacity", () => {
    let clock = 1000;
    const cache = new TtlCache<string>(500, 2, () => clock);

    cache.set("a", "1");
    cache.set("b", "2");
    assert.equal(cache.get("a"), "1");
    assert.equal(cache.size(), 2);

    cache.set("c", "3");
    assert.equal(cache.size(), 2);
    assert.equal(cache.get("a"), undefined);

    clock += 600;
    assert.equal(cache.get("b"), undefined);
  });

  it("refills tokens over time and evicts oldest IP bucket when full", () => {
    let now = 0;
    const limiter = createRateLimiter({
      capacity: 1,
      refillPerMinute: 60,
      now: () => now,
      maxBuckets: 2,
    });
    const nextCalls: unknown[] = [];
    const next = (err?: unknown): void => {
      nextCalls.push(err ?? null);
    };

    const req1 = { ip: "1.1.1.1" };
    const req2 = { ip: "2.2.2.2" };
    const req3 = { ip: "3.3.3.3" };
    const emptyRes = {};

    limiter(req1 as Parameters<typeof limiter>[0], emptyRes as Parameters<typeof limiter>[1], next);
    limiter(req1 as Parameters<typeof limiter>[0], emptyRes as Parameters<typeof limiter>[1], next);
    assert.equal(nextCalls[0], null);
    assert.ok(nextCalls[1] instanceof AppError);

    now += 2000;
    limiter(req1 as Parameters<typeof limiter>[0], emptyRes as Parameters<typeof limiter>[1], next);
    assert.equal(nextCalls[2], null);

    limiter(req2 as Parameters<typeof limiter>[0], emptyRes as Parameters<typeof limiter>[1], next);
    limiter(req3 as Parameters<typeof limiter>[0], emptyRes as Parameters<typeof limiter>[1], next);
    assert.equal(nextCalls[4], null);
  });
});

describe("Open-Meteo client and guards", () => {
  it("parses valid geocoding and air quality fixtures and handles edge shapes", async () => {
    const fakeFetch = async (url: string): Promise<Response> => {
      const payload = url.includes("geocoding-api")
        ? OPEN_METEO_GEOCODE_FIXTURE
        : OPEN_METEO_AIR_QUALITY_FIXTURE;
      return new Response(JSON.stringify(payload), { status: 200 });
    };

    const client = createOpenMeteoClient(fakeFetch, () => new Date("2026-11-29T08:31:00Z"));
    const locations = await client.searchLocations("Delhi");
    assert.equal(locations.length, 1);
    assert.equal(locations[0]?.lat, 28.65);

    const reading = await client.fetchAirQuality(28.65, 77.23, locations[0]);
    assert.equal(reading.currentAqi, 226);
    assert.equal(reading.source, "open-meteo");
    assert.equal(reading.hourly.length, 24);
    assert.equal(reading.hourly[0]?.time, "2026-11-29T08:00");

    const parsedWithBadEntries = parseGeocodeResponse({
      results: [null, { name: "", latitude: 10, longitude: 20 }, { name: "Ok", latitude: 10, longitude: 20 }],
    });
    assert.equal(parsedWithBadEntries.length, 1);

    const parsedFallbackHour = parseAirQualityResponse(
      {
        latitude: 10,
        longitude: 20,
        current: { time: "2099-01-01T00:00", us_aqi: 40 },
        hourly: { time: ["bad", "2026-11-29T00:00"], us_aqi: [10, -5] },
      },
      {},
      "2026-11-29T00:00:00Z",
    );
    assert.equal(parsedFallbackHour.location.name, "Selected location");
    assert.equal(parsedFallbackHour.hourly[0]?.aqi, null);
  });

  it("rejects malformed upstream responses and upstream HTTP errors with 502 AppError", async () => {
    assert.deepEqual(parseGeocodeResponse({}), []);
    assert.throws(() => parseGeocodeResponse(null), { message: /unavailable/ });
    assert.throws(() => parseGeocodeResponse({ results: "bad" }), { message: /unavailable/ });
    assert.throws(() => parseAirQualityResponse({}, {}, "2026-11-29T00:00:00Z"), {
      message: /unavailable/,
    });
    assert.throws(
      () =>
        parseAirQualityResponse(
          { latitude: 1, longitude: 1, current: { time: "2026-11-29T08:00", us_aqi: -5 }, hourly: { time: [], us_aqi: [] } },
          {},
          "2026-11-29T00:00:00Z",
        ),
      { message: /unavailable/ },
    );

    const failFetch = async (): Promise<Response> => new Response("err", { status: 503 });
    const failingClient = createOpenMeteoClient(failFetch);
    await assert.rejects(() => failingClient.searchLocations("Delhi"), { message: /unavailable/ });

    const throwFetch = async (): Promise<Response> => {
      throw new Error("ECONNREFUSED");
    };
    const brokenClient = createOpenMeteoClient(throwFetch);
    await assert.rejects(() => brokenClient.fetchAirQuality(28.65, 77.23), { message: /unavailable/ });
  });
});

describe("AI prompts, validation, fallbacks, and geminiClient DI", () => {
  it("flags unavailable geminiClient when API key is absent and streams with injected SDK", async () => {
    const emptyClient = createGeminiClient("");
    assert.equal(emptyClient.isAvailable(), false);
    await assert.rejects(() => emptyClient.generatePlanRationales("sys", "user"), {
      message: /not configured/,
    });
    await assert.rejects(
      () => emptyClient.streamText({ systemInstruction: "sys", userPrompt: "user", onChunk: () => undefined }),
      { message: /not configured/ },
    );
    await assert.rejects(
      () => emptyClient.streamChat({ systemInstruction: "sys", history: [], message: "hi", onChunk: () => undefined }),
      { message: /not configured/ },
    );

    const fakeSdk: GeminiSdkLike = {
      models: {
        async generateContent() {
          return { text: '[{"id":"run-hepa-purifier","rationale":"Clean air."}]' };
        },
        async generateContentStream() {
          return (async function* () {
            yield { text: "Chunk 1 " };
            yield { text: "Chunk 2" };
          })();
        },
      },
      chats: {
        create() {
          return {
            async sendMessageStream() {
              return (async function* () {
                yield { text: "Chat reply" };
              })();
            },
          };
        },
      },
    };

    const injected = createGeminiClient(undefined, fakeSdk);
    assert.equal(injected.isAvailable(), true);
    const rationales = await injected.generatePlanRationales("sys", "prompt");
    assert.ok(Array.isArray(rationales));

    const textChunks: string[] = [];
    await injected.streamText({
      systemInstruction: "sys",
      userPrompt: "prompt",
      onChunk: (t) => textChunks.push(t),
    });
    assert.equal(textChunks.join(""), "Chunk 1 Chunk 2");

    const chatChunks: string[] = [];
    const controller = new AbortController();
    await injected.streamChat({
      systemInstruction: "sys",
      history: [{ role: "assistant", text: "Hi" }],
      message: "Help",
      onChunk: (t) => chatChunks.push(t),
      signal: controller.signal,
    });
    assert.equal(chatChunks.join(""), "Chat reply");
  });

  it("builds prompts and detects medical emergency queries", () => {
    assert.ok(buildSystemPrompt("explain").includes("JSON"));
    assert.ok(buildSystemPrompt("briefing").includes("briefing"));
    assert.ok(buildSystemPrompt("assistant").includes("plain-text"));
    assert.ok(buildPlanExplainPrompt(SAMPLE_CTX).includes("<user_input>Delhi, India</user_input>"));
    assert.ok(buildBriefingPrompt({ ...SAMPLE_CTX, bestWindow: null, worstWindow: null, selectedIds: [] }).includes("unavailable"));
    assert.ok(buildAssistantUserPrompt(SAMPLE_CTX, "Which mask?").includes("<user_input>Which mask?</user_input>"));

    assert.equal(isEmergencyOrMedicalQuery("My child has trouble breathing"), true);
    assert.equal(isEmergencyOrMedicalQuery("Which mask should I wear?"), false);
  });

  it("sanitizes AI output, blocks numeric percentages/units, and handles object/invalid candidate shapes", () => {
    assert.equal(containsForbiddenMetric("Cuts risk by 40%"), true);
    assert.equal(containsForbiddenMetric("Lowers PM2.5 by 12 µg"), true);
    assert.equal(containsForbiddenMetric("Filters particles indoors."), false);
    assert.equal(sanitizeAiText("<b>Safe</b> advice"), "Safe advice");

    const fromArray = validatePlanRationales(
      [
        null,
        { id: "run-hepa-purifier", rationale: "Keeps indoor air <b>cleaner</b> for your child." },
        { id: "wear-n95-outdoors", rationale: "Blocks 95% of winter smog." },
        { id: "unknown-id", rationale: "Should be dropped." },
      ],
      [...SAMPLE_CTX.actions, { id: "custom-unlisted", title: "Fallback title", group: "indoor" }],
    );
    assert.equal(fromArray["run-hepa-purifier"], "Keeps indoor air cleaner for your child.");
    assert.ok(!fromArray["wear-n95-outdoors"]?.includes("95%"));
    assert.equal(fromArray["custom-unlisted"], "Fallback title");

    const fromObject = validatePlanRationales(
      { "run-hepa-purifier": "Plain object rationale", bad: 123 },
      SAMPLE_CTX.actions,
    );
    assert.equal(fromObject["run-hepa-purifier"], "Plain object rationale");
  });

  it("produces deterministic template fallbacks and handles generic Express errors", () => {
    const rationales = buildFallbackRationales(SAMPLE_CTX.actions);
    assert.ok(rationales["run-hepa-purifier"]?.includes("HEPA"));

    const briefingNoWindow = buildFallbackBriefing({
      ...SAMPLE_CTX,
      bestWindow: null,
      selectedIds: [],
      actions: [],
    });
    assert.ok(briefingNoWindow.includes("No low-pollution daytime window"));

    assert.equal(
      buildFallbackAssistantReply(SAMPLE_CTX, "She has chest pain"),
      EMERGENCY_REDIRECT_MESSAGE,
    );
    assert.ok(buildFallbackAssistantReply(SAMPLE_CTX, "Which mask?").includes("N95"));
    assert.ok(buildFallbackAssistantReply(SAMPLE_CTX, "What about my commute?").includes("Impact Explorer"));
    assert.ok(buildFallbackAssistantReply({ ...SAMPLE_CTX, bestWindow: null }, "Can kids play outside?").includes("Cancel non-essential"));
    assert.ok(buildFallbackAssistantReply(SAMPLE_CTX, "Any general tips?").includes("Very Unhealthy"));

    let statusCode = 0;
    let payload: unknown = null;
    const mockRes = {
      headersSent: false,
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: unknown) {
        payload = body;
      },
    };
    const emptyReq = {};
    const noopNext = (() => undefined) as Parameters<typeof errorHandler>[3];
    errorHandler(
      new Error("boom"),
      emptyReq as Parameters<typeof errorHandler>[1],
      mockRes as unknown as Parameters<typeof errorHandler>[2],
      noopNext,
    );
    assert.equal(statusCode, 500);
    assert.deepEqual(payload, { error: "Unexpected server error.", code: "INTERNAL_ERROR" });

    // headersSent early-return branch
    statusCode = 0;
    mockRes.headersSent = true;
    errorHandler(
      new Error("ignored"),
      emptyReq as Parameters<typeof errorHandler>[1],
      mockRes as unknown as Parameters<typeof errorHandler>[2],
      noopNext,
    );
    assert.equal(statusCode, 0);

    // entity.parse.failed with non-413 status and fallback ip in rateLimiter
    const parseErrRes = {
      headersSent: false,
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: unknown) {
        payload = body;
      },
    };
    errorHandler(
      { type: "entity.parse.failed", status: 400 },
      emptyReq as Parameters<typeof errorHandler>[1],
      parseErrRes as unknown as Parameters<typeof errorHandler>[2],
      noopNext,
    );
    assert.equal(statusCode, 400);

    const unknownIpLimiter = createRateLimiter({ capacity: 1, refillPerMinute: 1 });
    let limitNextArg: unknown;
    const unknownReq = { ip: "" };
    const emptyLimitRes = {};
    unknownIpLimiter(
      unknownReq as Parameters<typeof unknownIpLimiter>[0],
      emptyLimitRes as Parameters<typeof unknownIpLimiter>[1],
      (e) => {
        limitNextArg = e;
      },
    );
    assert.equal(limitNextArg, undefined);
  });

  it("exercises buildClient with API key, pre-aborted signal, withValidatedBody error forwarding, sse failure, and default createApp", async () => {
    const keyed = createGeminiClient("fake-local-test-key");
    assert.equal(keyed.isAvailable(), true);

    const aborted = new AbortController();
    aborted.abort();
    const fakeSdk: GeminiSdkLike = {
      models: {
        async generateContent() {
          return {};
        },
        async generateContentStream() {
          return (async function* () {
            yield { text: "" };
          })();
        },
      },
      chats: {
        create() {
          return {
            async sendMessageStream() {
              return (async function* () {
                yield { text: "" };
              })();
            },
          };
        },
      },
    };
    const abortClient = createGeminiClient(undefined, fakeSdk);
    await abortClient.streamText({
      systemInstruction: "sys",
      userPrompt: "p",
      onChunk: () => undefined,
      signal: aborted.signal,
    });
    await abortClient.streamChat({
      systemInstruction: "sys",
      history: [{ role: "user", text: "q" }],
      message: "m",
      onChunk: () => undefined,
      signal: aborted.signal,
    });
    const emptyJson = await abortClient.generatePlanRationales("sys", "p");
    assert.deepEqual(emptyJson, []);

    // Dynamic imports for createApp defaults, withValidatedBody, and streamSseResponse
    const { createApp } = await import("../../server/app.ts");
    const { withValidatedBody } = await import("../../server/http/withValidatedBody.ts");
    const { streamSseResponse } = await import("../../server/http/sse.ts");
    const { ok } = await import("@shared/result.ts");
    const { EventEmitter } = await import("node:events");

    const defaultApp = createApp();
    assert.ok(defaultApp);

    const throwingHandler = withValidatedBody(
      (v: unknown) => ok(v),
      async () => {
        throw new AppError(400, "BOOM", "handler failed");
      },
    );
    let forwardedErr: unknown;
    const reqBodyObj = { body: {} };
    const emptyHandlerRes = {};
    await throwingHandler(
      reqBodyObj as Parameters<typeof throwingHandler>[0],
      emptyHandlerRes as Parameters<typeof throwingHandler>[1],
      (err) => {
        forwardedErr = err;
      },
    );
    assert.ok(forwardedErr instanceof AppError);

    const reqEmitter = new EventEmitter();
    const resEmitter = new EventEmitter() as InstanceType<typeof EventEmitter> & {
      writableEnded: boolean;
      setHeader: () => void;
      write: (chunk: string) => void;
      end: () => void;
    };
    const written: string[] = [];
    resEmitter.writableEnded = false;
    resEmitter.setHeader = () => undefined;
    resEmitter.write = (chunk: string) => {
      written.push(chunk);
    };
    resEmitter.end = () => {
      resEmitter.writableEnded = true;
    };

    await streamSseResponse(
      reqEmitter as unknown as Parameters<typeof streamSseResponse>[0],
      resEmitter as unknown as Parameters<typeof streamSseResponse>[1],
      async () => {
        throw new Error("producer crashed");
      },
    );
    assert.ok(written.some((w) => w.includes("STREAM_FAILED")));

    const reqAbort = new EventEmitter();
    const resAbort = new EventEmitter() as InstanceType<typeof EventEmitter> & {
      writableEnded: boolean;
      setHeader: () => void;
      write: () => void;
      end: () => void;
    };
    resAbort.writableEnded = false;
    resAbort.setHeader = () => undefined;
    resAbort.write = () => undefined;
    resAbort.end = () => {
      resAbort.writableEnded = true;
    };
    await streamSseResponse(
      reqAbort as unknown as Parameters<typeof streamSseResponse>[0],
      resAbort as unknown as Parameters<typeof streamSseResponse>[1],
      async (writer) => {
        reqAbort.emit("aborted");
        assert.equal(writer.isClosed(), true);
        writer.sendChunk("ignored after close");
      },
    );
  });
});
