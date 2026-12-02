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
