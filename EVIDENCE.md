# AirWise Verification & Dependency Evidence

## Dependency Justifications

### Runtime Dependencies (`dependencies`)
- `@google/genai`: Official Google GenAI SDK, imported solely in `server/ai/geminiClient.ts` for `gemini-4-hydrogen` rationales, briefings, and assistant Q&A.
- `dotenv`: Loads local `.env` configuration (`GEMINI_API_KEY`, `PORT`) on server startup.
- `express`: HTTP server and API router serving `/api/*`, security middleware, rate limiting, and built `dist/` assets in production.
- `react`: Component and hook library for the AirWise web interface.
- `react-dom`: Browser DOM renderer for React 19.

### Development Dependencies (`devDependencies`)
- `@eslint/js`, `eslint`, `eslint-plugin-jsx-a11y`, `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-sonarjs`, `typescript-eslint`: Static analysis enforcing strict TypeScript, React 19 hooks, JSX accessibility, and complexity/duplication limits.
- `@tailwindcss/vite`, `tailwindcss`, `autoprefixer`: Tailwind CSS v4 build integration.
- `@testing-library/dom`, `@testing-library/react`, `jsdom`, `@types/jsdom`: Role/label-based DOM rendering and interaction tests.
- `@types/express`, `@types/node`, `@types/react`, `@types/react-dom`: TypeScript type definitions for Node, Express, and React.
- `@vitejs/plugin-react`, `esbuild`, `vite`: Production bundler and Vite development middleware.
- `axe-core`: Automated WCAG 2.1 AA accessibility checks across UI views and states.
- `tsx`: Runs `server.ts` and TypeScript test suites directly.
- `typescript`: Strict TypeScript typechecking (`tsc --noEmit`).

## Build & Gzipped Bundle Sizes (`npm run build`)

```text
dist/index.html                                 1.09 kB │ gzip:   0.47 kB
dist/assets/index-CgM53_B1.css                 18.82 kB │ gzip:   4.61 kB
dist/assets/BriefingPanel-COd5Gt34.js           2.37 kB │ gzip:   0.91 kB
dist/assets/useAiStream-CWy2Ymph.js             2.83 kB │ gzip:   1.20 kB
dist/assets/AssistantPanel-BsgINNKU.js          5.51 kB │ gzip:   1.80 kB
dist/assets/HouseholdProfileForm-DP8x-DOR.js    9.01 kB │ gzip:   2.68 kB
dist/assets/PlanAndImpactView-DF_FshNb.js      15.97 kB │ gzip:   3.92 kB
dist/assets/index-ChhA3brb.js                 489.60 kB │ gzip: 146.95 kB (145415 bytes gzip -c)
```

## Security & Code Audits

- Banned patterns grep (`TODO|FIXME|@ts-ignore|@ts-expect-error|console\.|dangerouslySetInnerHTML|eval\(|new Function`): `CLEAN_GREP` (0 matches).
- `@google/genai` import grep across `src/`, `shared/`, `server/`, `server.ts`: matched strictly `server/ai/geminiClient.ts` only.
- Secret leak grep on `dist/`: `NO_DIST_KEY_LEAK` (0 matches).
- Test-hook export grep (`setClient|setMock|__reset`): `NO_TEST_HOOKS` (0 matches).
- Production dependency audit (`npm audit --omit=dev`): `found 0 vulnerabilities`.

## Production Server Smoke Test (`NODE_ENV=production`)

- `GET /api/health` -> `200 OK`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(), camera=(), microphone=()`, exact `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: https:; frame-ancestors 'self' https://*.google.com https://*.studio.google https://*.aistudio.google https://ai.studio https://*.run.app;`, body `{"status":"ok","service":"airwise"}`.
- `GET /api/air-quality?lat=bad` -> `400 Bad Request`, body `{"error":"Latitude must be a valid number.","code":"INVALID_COORDINATES"}`.
- `GET /api/nonexistent` -> `404 Not Found`, body `{"error":"API endpoint not found.","code":"NOT_FOUND"}`.

## Automated Tests, Linting & Coverage (`npm run lint && npm run test:coverage`)

- `eslint . --max-warnings 0 && tsc --noEmit`: 0 errors, 0 warnings.
- `npm run test:coverage`: 53/53 tests passing across 28 suites (including `axe-core` WCAG 2.1 AA checks, contrast ratio verification, Express API route integration tests, Exposure Engine math invariants, hooks, and React Testing Library UI workflows).
- Coverage totals (`all files`): `99.67%` line coverage, `95.83%` branch coverage, `98.42%` function coverage.

