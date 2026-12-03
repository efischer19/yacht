# Multi-seat lobby (1–8 players) and pass-and-play turn loop

Opened 2026-12-02. Needs: agent
Priority: next
Blocked by: [solo-ui-and-persistence](solo-ui-and-persistence.md)

## Why

Yacht supports 1–8 independently configured seats (Human, Greedy CPU, EV CPU, BYO LLM CPU) at the same table with clear pass-and-play turn handoffs and graceful capability degradation on non-standard rulesets.

## Done when

- `src/types/seats.ts` defines `SeatController` and `SeatConfig` (1–8 seats).
- `LobbyModal` allows configuring 1–8 seats (add/remove/rename), choosing per-seat controller (`human`, `cpu-greedy`, `cpu-ev`, `cpu-llm` + persona), choosing preset or launching custom builder, and toggling Shared Dice Stream vs. Independent Streams.
- **Graceful degradation:** switching to a non-standard ruleset (`maxi`, `custom`, or multi-column) disables `cpu-ev` in the seat selector and automatically downgrades any existing `cpu-ev` seats to `cpu-greedy` with a visible inline notice.
- Active-seat banner clearly shows whose turn it is, controller badge, and banked rolls (when enabled).
- Responsive scorecard cleanly displays 1–8 seats (sticky category column + horizontal scroll on narrow screens).
- End-of-game summary modal shows rankings, score breakdown, Rematch (same seed), and New Game (new seed).

## Notes

- CPU seats can be selected in the lobby immediately; Worker & LLM execution plug in cleanly in the next two issues.
- Both `LobbyModal` and quick ruleset changes in `App.tsx` enforce the graceful `cpu-ev` → `cpu-greedy` downgrade with a visible inline notice.

Resolved: 2026-12-02, local `main`: 1–8 seat LobbyModal, fairness toggle, graceful EV downgrade, pass-and-play turn banner, and GameOverModal standings.

## For the reviewer

- **What:** `src/components/LobbyModal.tsx`, `src/components/GameOverModal.tsx`, `src/types/seats.test.ts`, and multi-seat wiring in `src/App.tsx`.
- **Check:** `src/components/LobbyModal.tsx:66-80` (graceful EV-to-Greedy downgrade + inline note), `src/components/LobbyModal.tsx:260-325` (1–8 seats + disabled EV option on non-standard rulesets), `src/components/GameOverModal.tsx:38-62` (tie-aware standings).
- **Tested:** `npm run typecheck`, `npm run lint`, `npm run test:coverage` (30 passing; 100% engine coverage), `npm run build`.
- **On merge:** Local-only; ready for Web Worker CPU opponents.
- **Left:** Web Worker CPU opponents (`worker-cpu-opponents`).
- Manual: none

