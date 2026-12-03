# Solo playable UI, SVG dice, custom builder, and persistence

Opened 2026-12-02. Needs: agent
Priority: next
Blocked by: [rules-engine-and-presets](rules-engine-and-presets.md), [seeded-rng-and-url-sync](seeded-rng-and-url-sync.md)

## Why

Need a polished, responsive solo tabletop experience with inline SVG dice, live scorecard previews, custom ruleset configuration, seed sharing, and auto-save/resume before layering multi-seat and AI opponents.

## Done when

- `DiceTray`: crisp inline SVG dice supporting d6 (pips) and d4/d8/d10 (geometric polygons + numeric faces), clear hold-lock state, and reduced-motion-safe roll animation.
- `Scorecard`: sticky category column, live score previews for legal cells, upper-section subtotal & bonus progress indicator, Multi-Yacht bonus & Joker indicator, grand total footer, and multi-column (`free`/`down`/`up`) rendering.
- `SeedBar`: visible seed, daily seed / new random seed actions, preset selector, and **Copy Seed Link** with confirmation.
- `CustomRulesetModal`: configure dice count (3–8), die sides (4/6/8/10), rolls (1–5), banked rolls, column mode, bonuses, and toggleable categories.
- Light/dark theme toggle using CSS custom properties.
- `usePersistence`: auto-saves full game state + PRNG cursor to `localStorage` (`yacht:saved-game:v1`) on every action, validates on load, and offers **Resume Game** on reload.

## Notes

- Use semantic HTML, native `<dialog>` where appropriate, and WCAG AA+ contrast.
- `Scorecard` is built from the start with sticky category column + multi-column + multi-seat support so Issue 5 slots right in.

Resolved: 2026-12-02, local `main`: Inline SVG dice (d4/d6/d8/d10), responsive sticky Scorecard, SeedBar, CustomRulesetModal, theme toggle, and localStorage auto-save/resume.

## For the reviewer

- **What:** `src/components/DieSvg.tsx`, `DiceTray.tsx`, `Scorecard.tsx`, `SeedBar.tsx`, `CustomRulesetModal.tsx`, `src/hooks/usePersistence.ts`, `src/types/seats.ts`, tabletop CSS in `src/styles/app.css`, and `src/App.tsx`.
- **Check:** `src/components/DieSvg.tsx` (inline SVG geometry for d4/d6/d8/d10), `src/components/Scorecard.tsx:66-165` (live score preview + Joker/Multi-Yacht badges + sticky column), `src/hooks/usePersistence.ts:46-95` (validated `yacht:saved-game:v1`).
- **Tested:** `npm run typecheck`, `npm run lint`, `npm run test:coverage` (28 passing; 100% engine coverage), `npm run build`.
- **On merge:** Local-only; M1 is feature-complete.
- **Left:** Multi-seat lobby & turn loop (`multi-seat-lobby-and-turn-loop`).
- Manual: none

