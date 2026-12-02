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
