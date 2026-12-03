# Pure rules engine, presets, and custom ruleset builder

Opened 2026-12-02. Needs: agent
Priority: now
Blocked by: [scaffold](scaffold.md)

## Why

The scorecard game rules, presets, multi-column rules, Joker/Multi-Yacht bonuses, and banked unused rolls must live in a pure, deterministic TypeScript module shared by the UI, Web Worker CPUs, and LLM validator.

## Done when

- `src/engine/rulesets.ts`, `src/engine/presets.ts`, and `src/engine/game.ts` contain zero DOM, network, or Web Worker imports.
- All 4 built-in presets implemented:
  - `classic13` (`isStandard: true`): 5d6, 3 rolls, 13 categories, +35 upper bonus at 63+, 30/40 straights, +100 Multi-Yacht bonus + Joker placement rules.
  - `yacht` (`isStandard: true`): 5d6, 3 rolls, 12 categories (Classic 13 minus Chance and upper bonus).
  - `nordic` (`isStandard: true`): 5d6, 3 rolls, 15 categories (+50 upper bonus at 63+, One Pair, Two Pairs, exact 1–5 = 15 & 2–6 = 20 straights).
  - `maxi` (`isStandard: false`): 6d6, 3 rolls, `bankUnusedRolls: true`, 20 categories (+100 upper bonus at 84+, Three Pairs, Full Straight 1–6, Tower 4+2, Villa 3+3, 6-of-a-Kind).
- Custom ruleset builder (`diceCount` 3–8, `dieSides` 4/6/8/10, `rollsPerTurn` 1–5, `bankUnusedRolls`, column mode `free`/`down`/`up`, toggleable categories) with `isStandard` automatically `false` on custom or multi-column configs.
- Pure immutable game state transitions (`createGame`, `rollDice`, `toggleHold`, `scoreCategory`, `getLegalScoreCells`, `computeScorecardTotals`, `isGameOver`).
- 100% unit test coverage across `src/engine/` verified via Vitest.

## Notes

- `CategoryDef.description` serves both UI tooltips and LLM prompt serialization.
- Added `RulesetSpec` (`dehydrateRuleset` / `hydrateRuleset`) so rulesets survive JSON serialization (`localStorage`) and structured cloning (`postMessage` to Web Workers) without dropping evaluator functions.

Resolved: 2026-12-02, local `main`: Pure `src/engine/` rules engine, all 4 built-in presets, custom builder, multi-column, Joker/Multi-Yacht, banked rolls, and 100% coverage.

## For the reviewer

- **What:** `src/engine/rulesets.ts`, `src/engine/presets.ts`, `src/engine/game.ts`, and comprehensive Vitest suites (`rulesets.test.ts`, `game.test.ts`).
- **Check:** `src/engine/game.ts:191-265` (multi-column + Joker placement + Multi-Yacht bonus rules), `src/engine/game.ts:285-355` (banked rolls + shared/independent turn handoff), `src/engine/rulesets.ts:160-425` (category catalog).
- **Tested:** `npm run typecheck`, `npm run lint`, `npm run test:coverage` (25 passing; 100% stmts/branch/funcs/lines across all of `src/engine/`), `npm run build`.
- **On merge:** Local-only; ready for UI, Worker CPUs, and LLM adapters.
- **Left:** Solo UI & persistence (`solo-ui-and-persistence`).
- Manual: none

