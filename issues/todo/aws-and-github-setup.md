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
- 2026-12-03: Deploy run `47132965618` failed at `configure-aws-credentials` with `Not authorized to perform sts:AssumeRoleWithWebIdentity`. Likely needs GitHub's immutable OIDC subject (`repo:<owner>@<owner_id>/yacht@<repo_id>:ref:refs/heads/main`) in the IAM role trust policy, matching `patience`. Re-run Deploy after updating the trust policy to finish and close this issue.
