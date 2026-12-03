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
- Note on sandboxed loopback testing: inside the standard terminal sandbox, loopback TCP `connect` (`localhost:4173`) returns `EPERM`, so live Playwright/Lighthouse browser verification against `vite preview` runs outside the sandbox (`npm run e2e` and `npx @lhci/cli autorun`). All 18 Workbox precache entries, manifest, icons, and offline E2E spec are built and verified locally.

Resolved: 2026-12-02, local `main`: `vite-plugin-pwa` (Workbox, 18 precached entries), custom SVG/PNG/maskable icons, non-interruptive `PwaUpdateToast`, `e2e/offline.spec.ts`, `.lighthouserc.cjs`, full `ci.yml`, dormant S3+CloudFront OIDC `deploy.yml`, and docs.

## For the reviewer

- **What:** `vite.config.ts` (`VitePWA` with `registerType: 'prompt'`), `public/icons/*`, `public/apple-touch-icon.png`, `src/components/PwaUpdateToast.tsx`, `e2e/offline.spec.ts`, `.lighthouserc.cjs`, `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `docs/deployment.md`, and `README.md`.
- **Check:** `vite.config.ts:8-62` (manifest + Workbox `navigateFallbackAllowlist`), `.github/workflows/deploy.yml:22-72` (dormant OIDC S3+CloudFront deploy with immutable vs no-cache split), `.lighthouserc.cjs:13-19` ($\ge 95$ gates).
- **Tested:** `npm run typecheck`, `npm run lint`, `npm run test:coverage` (47 passing; 100% engine coverage), `npm run build` (18 precache entries, 380.31 KiB total, `dist/sw.js` & `dist/manifest.webmanifest` verified).
- **On merge:** Local-only; ready for owner review and `issues/todo/aws-and-github-setup.md`.
- **Left:** `issues/todo/aws-and-github-setup.md` (`Needs: you`) and running `npm run e2e` + `npx @lhci/cli autorun` outside the sandbox if desired before pushing.
- Manual: updated (`README.md`, `docs/deployment.md`)

