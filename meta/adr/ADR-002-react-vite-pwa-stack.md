# ADR-002: React, Vite, vite-plugin-pwa, Vitest, and Playwright stack

Status: Accepted (2026-12-02)

## Context
Unlike single-player card/board utilities, `yacht` combines a responsive 1–8 seat multi-column scorecard, a custom ruleset builder, a lobby modal with live controller compatibility gating, a Web Worker CPU engine, a BYO LLM settings drawer, and live turn commentary.

## Decision
- Use strict TypeScript, React, Vite, and `vite-plugin-pwa` (Workbox) for bundling, Web Worker module support, and offline precaching.
- Test pure engine, AI workers, and LLM adapters with Vitest (`@vitest/coverage-v8` enforcing 100% coverage on `src/engine/`).
- Test interactive user flows, accessibility (`@axe-core/playwright`), and offline reload with Playwright.
- Lint with ESLint (flat config) and gate performance/a11y/PWA with Lighthouse CI (`.lighthouserc.cjs`, $\ge 95$).

## Consequences
- Fast local dev/HMR, clean Web Worker bundling via `new Worker(new URL(..., import.meta.url), { type: 'module' })`, and reliable Workbox precaching.
- Keep dependency footprint disciplined (no heavy UI component libraries or state frameworks).
