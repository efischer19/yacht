# Deterministic seeded RNG, fairness modes, and URL sync

Opened 2026-12-02. Needs: agent
Priority: now
Blocked by: [scaffold](scaffold.md)

## Why

Players should be able to share exact games by link (`?seed=...&rules=...`), resume saved games without shifting future rolls, and choose between shared or independent dice streams in multi-seat games.

## Done when

- `src/engine/rng.ts` implements zero-dependency `cyrb128` + pure serializable `mulberry32` (`RngState`).
- Human-readable seed helpers: daily seed (`YYYY-MM-DD`) and random 2-word nautical slugs.
- Multi-seat fairness modes:
  - `shared`: every seat receives identical per-round dice sequences (slot-aligned draws per round).
  - `independent`: per-seat streams derived from `seed + ':seat:' + seatIndex`.
- `src/utils/urlSync.ts` parses and writes `?seed=<seed>&rules=<presetId>` (plus optional fairness/column params) safely with validation guards.
- Unit tests verify deterministic replay, serialization/resume equivalence, shared-stream fairness across seats, and URL round-tripping.

## Notes

- Keep `rng.ts` in `src/engine/` with 100% unit test coverage and zero DOM globals.
- Implemented slot-aligned per-round draws (`rollDiceSlotAligned`) so Shared Dice Stream keeps unheld dice slots identical across players even when players hold different indices.

Resolved: 2026-12-02, local `main`: `cyrb128` + serializable `mulberry32`, fairness stream helpers, daily/slug seeds, and `?seed=&rules=&fairness=` URL sync.

## For the reviewer

- **What:** `src/engine/rng.ts` (zero-dep `cyrb128`, pure step `mulberry32`, slot-aligned rolls, daily & 2-word nautical slug seeds, fairness derivations, `isValidRngState`) and `src/utils/urlSync.ts`.
- **Check:** `src/engine/rng.ts:44-87` (serializable PRNG + slot-aligned roll logic) and `src/utils/urlSync.ts:29-56`.
- **Tested:** `npm run typecheck`, `npm run lint`, `npm run test:coverage` (12 passing; 100% stmts/branch/funcs/lines on `src/engine/rng.ts`), `npm run build`.
- **On merge:** Local-only; ready for `rules-engine-and-presets` and UI integration.
- **Left:** Pure rules engine (`rules-engine-and-presets`).
- Manual: none

