# Web Worker CPU opponents (Greedy and EV-Heuristic)

Opened 2026-12-02. Needs: agent
Priority: next
Blocked by: [multi-seat-lobby-and-turn-loop](multi-seat-lobby-and-turn-loop.md)

## Why

CPU opponents must think off the main thread without janking the UI, work across arbitrary custom rulesets (`cpu-greedy`), and play strong EV-driven games on standard 5d6 presets (`cpu-ev`).

## Done when

- `src/ai/types.ts` defines `TurnDecision`, `OpponentAgent`, and shared legal-move validation (`validateTurnDecision`).
- `src/ai/greedy.ts`: works for ANY `RulesetConfig` (3–8 dice, 4/6/8/10 sides, single/multi-column, banked rolls, Joker rules); holds dice toward highest-scoring open pattern and breaks 0-point ties by preserving high-value categories.
- `src/ai/ev.ts`: enabled only when `config.isStandard === true`; evaluates all 32 hold masks against exact 5d6 multiset roll probabilities weighted by upper-bonus progress and opportunity cost.
- `src/ai/cpu.worker.ts` + `src/ai/workerClient.ts`: executes greedy/EV in a dedicated Web Worker with `AbortSignal` cancellation and configurable pacing delay (350–600 ms normal, toggleable "Fast" mode).
- `useGameState` drives automated CPU turns smoothly and cancels in-flight turns on reset/new game.
- Unit tests verify greedy on arbitrary custom/Maxi configs, EV on Classic 13/Yacht/Nordic, full simulated 4-seat mixed Classic 13 game, and full 3-seat Maxi game.

## Notes

- Keep pure `chooseGreedyDecision` and `chooseEvDecision` importable directly in Vitest as well as inside `cpu.worker.ts`.
