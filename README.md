# Yacht

An offline-first, zero-backend Progressive Web App (PWA) for configurable dice-scorecard games, built for `yacht.eric-fischer.codes`.

## Features (Planned / In Progress)
- **Built-in & Custom Rulesets:** Classic 13, Yacht, Nordic, Maxi (6d6 + banked rolls), and a Custom ruleset builder (3–8 dice, d4/d6/d8/d10, 1–5 rolls, single/multi-column `free`/`down`/`up`).
- **Deterministic Shareable Seeds:** `?seed=...&rules=...` URL sync with Shared Dice Stream vs. Independent Streams fairness modes.
- **1–8 Seats & Mixed Opponents:** Human pass-and-play, Casual/Greedy CPU (all rulesets), EV-Heuristic CPU (standard 5d6 presets), and BYO LLM CPU (Chrome Prompt API `window.LanguageModel` or OpenAI-compatible HTTP endpoints).
- **Offline-First & Accessible:** Keyboard-first controls, `localStorage` auto-save/resume, inline SVG dice, and Workbox PWA precaching.

## Development

```sh
npm ci
npm run dev        # Vite dev server
npm run typecheck  # tsc --noEmit
npm run lint       # ESLint
npm test           # Vitest unit tests + coverage
npm run build      # Production build into dist/
npm run e2e        # Playwright E2E + axe accessibility checks
```

## License

MIT — see [LICENSE](LICENSE).
