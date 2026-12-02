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
