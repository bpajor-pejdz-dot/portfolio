# Static portfolio delivery
This workflow builds from source and tests the approved static portfolio with Chromium. Pull requests never publish or load Cloudflare credentials. A manual run on the upstream main branch publishes the checked artifact only after the protected cloudflare-production environment is approved.

Before merging, verify that the legacy Deploy workflow cannot publish to GCP. Its recovery logic may schedule a legacy deploy even for an unrelated diff when DEPLOY_ENABLED is true. Do not remove any legacy service or data in this PR. Keep GCP changes and the domain cutover separately approved.

Create or verify cloudflare-production before deployment: main only, required owner approval, no admin bypass. CLOUDFLARE_API_TOKEN is an environment secret with Pages Edit only for the account owning the existing Free project. CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_PAGES_BRANCH are environment variables; use the production branch shown in Pages. Do not give the token DNS or billing permissions. It permits Pages changes across that account, not just this project. A merge alone does not publish. HTTPS and noindex on the pages.dev hostname must pass before any custom-domain change.

The released site serves static assets only. Search runs locally, /api/ask is not deployed, and no contact or AI backend is enabled.
