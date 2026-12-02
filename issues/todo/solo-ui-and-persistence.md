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
