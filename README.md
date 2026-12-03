# Yacht

An offline-first, zero-backend Progressive Web App (PWA) for configurable dice-scorecard games, built for **`yacht.eric-fischer.codes`**.

## Highlights

- **Pure, Configurable Rules Engine (`src/engine/`):** 100% unit-test coverage with zero DOM, network, or worker dependencies.
  - **Classic 13** *(standard)*: 5d6, 3 rolls, 13 categories, +35 upper bonus at 63+, fixed 30/40 straights, +100 extra 5-of-a-Kind bonus & Joker rules.
  - **Yacht** *(standard)*: 5d6, 3 rolls, 12 categories (no upper bonus, no Chance).
  - **Nordic** *(standard)*: 5d6, 3 rolls, 15 categories (+50 upper bonus at 63+, One Pair, Two Pairs, exact 1–5 = 15 & 2–6 = 20 straights).
  - **Maxi**: 6d6, 3 rolls, banked unused rolls, 20 categories (+100 upper bonus at 84+, Three Pairs, Full Straight 1–6, Villa 3+3, Tower 4+2, 6-of-a-Kind).
  - **Custom Ruleset Builder**: 3–8 dice, d4/d6/d8/d10, 1–5 rolls/turn, banked rolls toggle, Single / Double / Triple columns (`free` / `down` / `up`), and toggleable categories.
- **Deterministic Shareable Seeds:** Zero-dependency `cyrb128` + serializable `mulberry32` PRNG synced via `?seed=<seed>&rules=<presetId>`, with Daily seeds, 2-word nautical slugs, and **Shared Dice Stream** vs. **Independent Streams** fairness modes.
- **1–8 Seats & Mixed Opponents:** Independently configure any seat as:
  - **Human** (pass-and-play with clear active-seat banner)
  - **Casual / Greedy CPU** (Web Worker; works on *any* ruleset)
  - **EV-Heuristic CPU** (Web Worker; exact 2-step 5d6 multiset EV over all 32 hold masks, automatically gated to standard 5d6 single-column presets with graceful downgrade to Greedy on non-standard rules)
  - **BYO LLM CPU** (Main thread; supports Chrome Built-in Prompt API `window.LanguageModel` with `responseConstraint` JSON schema and any OpenAI-compatible `POST /v1/chat/completions` endpoint such as Ollama, `llama.cpp`, or OpenRouter — with legal-move validation, single error-feedback retry, and automatic Greedy fallback so games never stall)
- **Keyboard-First, Accessible & Offline-First:**
  - `1`–`8` toggle die hold, `Space` rolls, Arrow keys + `Enter` navigate and score categories, `?` opens shortcut help.
  - `aria-live="polite"` status announcements, inline SVG dice, light/dark themes, `localStorage` auto-save/resume (`yacht:saved-game:v1`), and Workbox PWA precaching.

## BYO LLM Setup Notes

Profiles and optional API keys are stored strictly in browser `localStorage` (`yacht:llm-profiles:v1`) and are never sent anywhere except your configured endpoint.

- **Ollama (local):** Start Ollama with CORS enabled for your origin (e.g. `OLLAMA_ORIGINS=* ollama serve`), then add an OpenAI-Compatible profile with Base URL `http://localhost:11434/v1` and your installed model name (e.g. `llama3.2`).
- **Chrome Built-in Prompt API:** Choose **Chrome Built-in Prompt API** in **LLM Settings** to check `window.LanguageModel.availability()` and play completely on-device when available.

## Development

```sh
npm ci
npm run dev            # Vite dev server
npm run typecheck      # Strict TypeScript (engine, worker, app, tests)
npm run lint           # ESLint
npm test               # Vitest unit & integration tests
npm run test:coverage  # Vitest with 100% coverage enforcement on src/engine/
npm run build          # Production bundle + Workbox service worker in dist/
npm run preview        # Local production preview on http://localhost:4173/
npm run e2e            # Playwright E2E, offline reload, and axe accessibility checks
```

## Architecture & Docs

- Architecture decisions: [meta/decisions.md](meta/decisions.md)
- Deployment guide (S3 + CloudFront OIDC): [docs/deployment.md](docs/deployment.md)
- Work tracker: [issues/README.md](issues/README.md)

## License

MIT — see [LICENSE](LICENSE).
