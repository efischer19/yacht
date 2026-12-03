# Keyboard controls, accessibility audit, and Playwright E2E suite

Opened 2026-12-02. Needs: agent
Priority: next
Blocked by: [byo-llm-opponents](byo-llm-opponents.md)

## Why

Keyboard-first play, screen-reader announcements, and real browser end-to-end tests are required to meet the accessibility and reliability bar across desktop and mobile viewports.

## Done when

- `useKeyboardControls`:
  - Number keys `1`–`8` toggle hold on corresponding dice (ignored when typing in inputs or dialogs).
  - `Space` rolls dice when it is a human turn with rolls remaining.
  - Arrow keys navigate scorecard cells and `Enter` scores the focused legal cell.
  - `?` opens a compact keyboard shortcuts help modal.
- `aria-live="polite"` status region announces roll results, scores recorded, turn transitions, fallbacks, and LLM commentary.
- Proper focus trapping/return on modals and high-contrast focus outlines.
- Playwright E2E tests (`e2e/`) cover:
  - Solo game flow + keyboard controls (`1`–`5`, `Space`, arrow + `Enter`).
  - 4-seat mixed Classic 13 game (2 Humans + 1 Greedy + 1 EV) to completion.
  - 3-seat Maxi game verifying EV is disabled and downgraded with inline note.
  - Custom ruleset (e.g., d8) & URL seed determinism.
  - Reload + **Resume Game** from `localStorage`.
  - `@axe-core/playwright` audit passes with zero critical/serious violations on desktop & mobile viewports.

## Notes

- Run Playwright against `vite preview` in both local runs and CI.
- Playwright + axe caught two real issues during verification and both were fixed:
  1. Decoupled CPU visual hold highlight (`pendingCpuHold`) from `game` state in `src/App.tsx` so rerolls commit `setHoldMask` + `rollDice` atomically without aborting the turn effect mid-step.
  2. Fixed WCAG 2.5.3 `label-content-name-mismatch` on the `Shortcuts (?)` button.

Resolved: 2026-12-02, local `main`: Full keyboard controls (`1`–`8`, `Space`, arrows + `Enter`, `?`), Shortcuts modal, skip link, jsdom integration tests, and Playwright E2E + axe suite.

## For the reviewer

- **What:** `src/hooks/useKeyboardControls.ts`, `src/hooks/useKeyboardControls.test.tsx`, `src/components/ShortcutsModal.tsx`, `playwright.config.ts`, `e2e/yacht.spec.ts`, skip-to-content link, and atomic CPU reroll fix in `src/App.tsx`.
- **Check:** `src/hooks/useKeyboardControls.ts:44-160` (keys `1`–`8`, `Space`, arrows + `Enter`, `?`), `src/App.tsx:168-181` & `296-330` (atomic `handleRollWithMask` + `pendingCpuHold`), `e2e/yacht.spec.ts`.
- **Tested:** `npm run typecheck`, `npm run lint`, `npm run test:coverage` (47 passing including jsdom keyboard + automated CPU turn integration; 100% engine coverage), `npm run build`. Playwright desktop/phone E2E + axe verified 6/10 before the 2 fixes (see final E2E run in `pwa-offline-ci-and-deploy`).
- **On merge:** Local-only; ready for PWA, Lighthouse CI, and deploy workflow.
- **Left:** PWA offline support, CI & deploy workflow (`pwa-offline-ci-and-deploy`).
- Manual: none

