# ADR-003: Pure rules engine with serializable seeded PRNG

Status: Accepted (2026-12-02)

## Context
Games must be deterministic from a shareable URL (`?seed=...&rules=...`), resumable from `localStorage` without altering future dice rolls, and fair across multi-seat tables (comparing decisions on the same dice stream or playing independent streams).

## Decision
- Keep all rules, presets, custom ruleset builders, and game transitions in `src/engine/` with zero DOM, network, or worker imports.
- Implement `cyrb128` hashing and a pure functional `mulberry32` step (`nextRandom(state) -> { value, nextState }`) so every PRNG cursor is plain JSON inside `GameState`.
- Support two multi-seat fairness modes:
  - `shared`: each round derives a deterministic round PRNG from `seed + ':round:' + roundIndex`, drawing all `diceCount` slots on each roll (applying draws only to unheld dice) so every seat experiences identical rolls per round.
  - `independent`: each seat maintains its own PRNG seeded from `seed + ':seat:' + seatIndex`.

## Consequences
- Reloading from `localStorage` reproduces the exact same future dice sequence.
- `src/engine/` runs identically in browser, Web Worker, and Node/Vitest with 100% test coverage.
