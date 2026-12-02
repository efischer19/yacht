# Decision index

One line per decision in `meta/adr/`. They are history: read one only when a task touches it.

| ADR | Status | Summary |
| :--- | :--- | :--- |
| [ADR-001](adr/ADR-001-static-pwa-on-s3.md) | Accepted | Zero-backend static, offline-first PWA at `yacht.eric-fischer.codes`: S3 (private) behind CloudFront, deployed from GitHub Actions with OIDC. |
| [ADR-002](adr/ADR-002-react-vite-pwa-stack.md) | Accepted | Strict TypeScript, React, Vite, `vite-plugin-pwa` (Workbox), Vitest, ESLint, and Playwright to support multi-seat UI, custom ruleset builder, Web Worker CPUs, and BYO LLM settings cleanly. |
| [ADR-003](adr/ADR-003-pure-engine-and-seeded-rng.md) | Accepted | Pure, DOM-free `src/engine/` with serializable `cyrb128` + `mulberry32` PRNG supporting deterministic URL seeds and Shared vs. Independent multi-seat dice streams. |
