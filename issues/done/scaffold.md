# Scaffold toolchain, repo structure, and starter CI

Opened 2026-12-02. Needs: agent
Priority: now

## Why

Nothing builds or tests yet. Every later issue needs strict TypeScript checking, linting, Vitest unit tests, and Vite production builds.

## Done when

- `package.json` configured with React, Vite, strict TypeScript, Vitest (`@vitest/coverage-v8`), ESLint, and Playwright (`@playwright/test`, `@axe-core/playwright`).
- `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, and `eslint.config.js` configured cleanly with strict TS rules (no `any`).
- Placeholder `index.html`, `src/main.tsx`, `src/App.tsx`, and base CSS tokens compile and render.
- Automated trademark-guard test scans `src/`, `public/`, `index.html`, `package.json`, and `README.md` to ensure zero forbidden trademark strings.
- Starter `.github/workflows/ci.yml` runs `npm ci`, `typecheck`, `lint`, `test`, and `build`.
- `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` all pass.

## Notes

- Approved stack: React + Vite + `vite-plugin-pwa` + Vitest + ESLint + Playwright (ADR-002).
- `tsconfig.engine.json` compiles `src/engine/**/*.ts` with `lib: ["ES2023"]` (no DOM or WebWorker globals) so pure-engine isolation is enforced by `npm run typecheck`.

Resolved: 2026-12-02, local `main`: React + Vite + strict TS + Vitest + ESLint scaffold, trademark guard, and starter CI.

## For the reviewer

- **What:** Full toolchain scaffold (`package.json`, `tsconfig.*.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`), base light/dark CSS tokens, trademark guard test, and starter `.github/workflows/ci.yml`.
- **Check:** `tsconfig.engine.json:4` (no DOM/Worker lib), `vitest.config.ts:12-20` (100% coverage threshold on `src/engine/`), `src/trademark.test.ts:1-42`.
- **Tested:** `npm run typecheck`, `npm run lint`, `npm test` (1 passing), `npm run build` (`dist/` built in ~330ms).
- **On merge:** Local-only; CI ready once pushed to GitHub.
- **Left:** Pure rules engine (`rules-engine-and-presets`) and seeded RNG (`seeded-rng-and-url-sync`).
- Manual: none

