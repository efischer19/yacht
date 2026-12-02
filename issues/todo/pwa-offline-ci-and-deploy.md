# Offline PWA, Lighthouse CI gates, and deploy workflow

Opened 2026-12-02. Needs: agent
Priority: next
Blocked by: [keyboard-a11y-and-polish](keyboard-a11y-and-polish.md)

## Why

`yacht` must install cleanly to a home screen, reload and play offline (including `?seed=&rules=` links), pass $\ge 95$ Lighthouse gates in CI, and have a ready-to-enable static deploy workflow for `yacht.eric-fischer.codes`.

## Done when

- `vite-plugin-pwa` configured with Workbox precaching, `registerType: 'prompt'`, navigation fallback for query-parameter URLs, and non-interruptive "Update available" toast.
- Custom Yacht SVG icon + generated `192x192`, `512x512`, and `maskable` PNG icons in `public/icons/`.
- Playwright offline E2E test verifies service worker registration, going offline, reloading `?seed=...&rules=nordic`, and playing a turn cleanly.
- `.lighthouserc.cjs` enforces $\ge 95$ across Performance, Accessibility, and Best Practices (plus PWA manifest/installability checks).
- `.github/workflows/ci.yml` runs typecheck, lint, unit tests + coverage, production build, Playwright E2E, and Lighthouse CI.
- `.github/workflows/deploy.yml` implements S3 + CloudFront OIDC static deploy (dormant when AWS repo variables are unset), documented in `docs/deployment.md` and `README.md`.
- Local offline & Lighthouse verification passes cleanly.

## Notes

- Do not push to GitHub or run AWS commands; leave live provisioning in `aws-and-github-setup.md`.
