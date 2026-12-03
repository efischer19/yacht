# Create GitHub repo and configure AWS deployment for yacht.eric-fischer.codes

Opened 2026-12-02. Needs: you
Priority: later
Blocked by: [pwa-offline-ci-and-deploy](pwa-offline-ci-and-deploy.md)

## Why

Overnight build stayed strictly local per instructions. Publishing to GitHub and provisioning S3 + CloudFront + Route53 requires owner credentials and decisions.

## Done when

- GitHub repository `efischer19/yacht` created and local `main` pushed as `origin`.
- Private S3 bucket, CloudFront distribution, ACM certificate, and Route53 record provisioned for `yacht.eric-fischer.codes` (see `docs/deployment.md`).
- GitHub Actions repository variables set (`AWS_ROLE_ARN`, `S3_BUCKET_NAME`, `CLOUDFRONT_DISTRIBUTION_ID`, `SITE_DOMAIN`).
- First deploy succeeds and `https://yacht.eric-fischer.codes/` returns HTTP 200 with working offline PWA install.
- Entry added to `homelab/docs/code.md` (and optional tile in `homelab/dashboard/github.json`).

## Notes

- Check `issues/done/*.md` (`## For the reviewer` sections) and `git log` before pushing.
- Keep account IDs and ARNs out of this file (the repo is public).
- 2026-12-03: Repo `efischer19/yacht` created and `main` pushed; CI (`check`, Playwright `e2e` + offline SW + axe, and Lighthouse `>= 95` gates) is green on `bd4672d`. CloudFront + TLS + DNS are live (`https://yacht.eric-fischer.codes/` returns HTTP/2 403 from empty S3 bucket via CloudFront). `homelab/docs/code.md` and `homelab/dashboard/github.json` updated on `homelab` branch `agent/register-yacht`.
- 2026-12-03: Deploy run `47132965618` failed at `configure-aws-credentials` with `Not authorized to perform sts:AssumeRoleWithWebIdentity`. Fixed by updating the IAM role trust policy to GitHub's immutable OIDC subject format.
- 2026-12-03: Deploy run `4713406...` succeeded in 29s alongside green CI (`check`, Playwright `e2e` + offline SW + axe, Lighthouse `>= 95`). Live HTTPS checks verified `HTTP/2 200` on `/` (`text/html`, `no-cache`), `/sw.js` (`text/javascript`, `no-cache`), `/manifest.webmanifest` (`application/manifest+json`, `no-cache`), and `/robots.txt` (`text/plain`).

Resolved: 2026-12-03: live at https://yacht.eric-fischer.codes, deployed from `main` by `.github/workflows/deploy.yml` and registered in `homelab` (`agent/register-yacht`).

## For the reviewer

- **What:** Closes `aws-and-github-setup.md` with live verification evidence. No code changes.
- **Check:** `https://yacht.eric-fischer.codes/` and GitHub Actions CI + Deploy runs on `main`.
- **Tested:** `curl -sI` live checks on `/`, `/sw.js`, `/manifest.webmanifest`, `/robots.txt` (all HTTP 200 with expected cache headers) and green CI/Deploy workflows.
- **On merge:** Pushing `main` triggers an automatic S3 + CloudFront deploy.
- **Left:** None (`issues/todo/` is empty); merge `homelab` branch `agent/register-yacht` to put the link-out tile on the LAN dashboard.
- Manual: none
