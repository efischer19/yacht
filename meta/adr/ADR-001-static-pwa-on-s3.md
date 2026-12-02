# ADR-001: Static offline-first PWA hosted on S3 behind CloudFront

Status: Accepted (2026-12-02)

## Context
`yacht` is a zero-backend dice-scorecard PWA for solo play, local pass-and-play (1–8 seats), Web Worker CPU opponents, and optional BYO LLM endpoints configured directly in the browser. It requires no server-side persistence, accounts, or real-time relay.

## Decision
- Deliver `yacht` as a single static asset bundle built into `dist/` and served from a private AWS S3 bucket behind CloudFront at `yacht.eric-fischer.codes`, deployed from `.github/workflows/deploy.yml` via GitHub OIDC (matching `efischer19/patience`).
- The deploy workflow stays dormant when AWS repository variables are unset so CI remains green before infrastructure is provisioned.

## Consequences
- Zero server maintenance and near-zero hosting cost.
- Optional BYO LLM calls happen directly from the user's browser (`window.LanguageModel` or OpenAI-compatible HTTP endpoint with user-supplied settings in `localStorage`).
