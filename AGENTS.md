# Rules for agents in yacht

The maintainer's machines add rules of their own in a file above this repository. If you can see one, follow it.

## TypeScript & Tooling
- npm with the committed `package-lock.json`: `npm ci` to install. Don't switch package managers.
- Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` after changes; run `npm run e2e` for UI/behavior changes.
- Strict TypeScript. No `any`, and no `@ts-ignore` or `@ts-expect-error` without a comment saying why.
- Validate data at every external boundary (URL query params, `localStorage`, Web Worker messages, LLM HTTP/Prompt API responses) with typed guards.
- Use semantic HTML, ARIA attributes, and CSS custom properties for shared tokens.

## This repo
- **Yacht** is a zero-backend, offline-first PWA for configurable dice-scorecard games deployed as a static bundle to `yacht.eric-fischer.codes` ([ADR-001](meta/adr/ADR-001-static-pwa-on-s3.md)).
- **Trademark constraint:** Never use the Hasbro dice-game trademark in UI copy, identifiers, comments, tests, or metadata. Use **Yacht** for the app and **5-of-a-Kind / Yacht** for the top category. An automated test enforces this rule.
- **Architecture ([ADR-002](meta/adr/ADR-002-react-vite-pwa-stack.md), [ADR-003](meta/adr/ADR-003-pure-engine-and-seeded-rng.md)):**
  - `src/engine/` is pure, framework-agnostic TypeScript with zero DOM, network, or Web Worker imports and 100% unit test coverage.
  - `src/ai/` holds the `OpponentAgent` contract, Web Worker CPUs (`cpu-greedy` for any ruleset, `cpu-ev` for standard 5d6 single-column presets only), and the main-thread BYO LLM adapter (`window.LanguageModel` + OpenAI-compatible HTTP endpoints).
  - `src/components/` and `src/hooks/` hold React UI and browser integration.
- **Storage keys:** Never rename `yacht:saved-game:v1` or `yacht:llm-profiles:v1` without a migration; renaming them silently drops saved games and LLM profiles.
- Decisions are indexed in [meta/decisions.md](meta/decisions.md); open work is in `issues/todo/` ([issues/README.md](issues/README.md)).
- Commit messages follow conventional-commit prefixes (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).
