# Deployment Guide (`yacht.eric-fischer.codes`)

`yacht` is a zero-backend static Progressive Web App built into `dist/` by Vite + `vite-plugin-pwa` (ADR-001).

## AWS S3 + CloudFront Setup

1. **Private S3 Bucket:** Create a private bucket (e.g. `yacht-eric-fischer-codes`) with Block Public Access enabled.
2. **ACM Certificate (`us-east-1`):** Request or reuse a TLS certificate covering `yacht.eric-fischer.codes` (or `*.eric-fischer.codes`).
3. **CloudFront Distribution:**
   - Origin: Private S3 bucket via Origin Access Control (OAC).
   - Default root object: `index.html`.
   - Viewer protocol policy: Redirect HTTP to HTTPS.
   - Alternate domain name (CNAME): `yacht.eric-fischer.codes`.
   - Response headers policy: Standard security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS).
4. **DNS:** Add a DNS-only `CNAME` (Cloudflare) or `A`/`AAAA` Alias (Route53) record for `yacht.eric-fischer.codes` pointing to the CloudFront distribution.
5. **GitHub OIDC IAM Role:** Allow this repository's `main` branch to assume a role via GitHub's OIDC provider (`token.actions.githubusercontent.com`, `aud: sts.amazonaws.com`). Note: if your GitHub account uses immutable OIDC subjects, set `token.actions.githubusercontent.com:sub` to `repo:<owner>@<owner_id>/<repo>@<repo_id>:ref:refs/heads/main` (you can check IDs with `gh api repos/efischer19/yacht --jq '{owner_id: .owner.id, repo_id: .id}'`). Grant the role:
   - `s3:ListBucket`, `s3:PutObject`, `s3:DeleteObject` on the target bucket
   - `cloudfront:CreateInvalidation` on the target distribution

## GitHub Repository Variables

Configure these Actions repository variables on `efischer19/yacht` (the deploy workflow stays dormant until all three AWS variables are present):

| Variable | Example |
| :--- | :--- |
| `AWS_ROLE_ARN` | `arn:aws:iam::<account>:role/yacht-github-deploy` |
| `S3_BUCKET_NAME` | `yacht-eric-fischer-codes` |
| `CLOUDFRONT_DISTRIBUTION_ID` | `E1234567890ABC` |
| `SITE_DOMAIN` | `yacht.eric-fischer.codes` |
| `AWS_REGION` *(optional)* | `us-east-1` |

## Caching Strategy

- Hashed Vite assets (`assets/*`, `workbox-*.js`) are uploaded with `Cache-Control: public, max-age=31536000, immutable`.
- Entry points (`index.html`, `sw.js`, `registerSW.js`, `manifest.webmanifest`) are uploaded with `Cache-Control: no-cache` and invalidated in CloudFront on deploy so updates reach clients promptly while the Workbox service worker handles offline caching and non-interruptive update prompts.
