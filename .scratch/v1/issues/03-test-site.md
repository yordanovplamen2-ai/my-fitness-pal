# 03: Test site

**What to build:** Merging to `main` puts the app on a test address that opens on a phone.

The developer creates the Cloudflare and Neon accounts and adds their keys as repo secrets.

**Blocked by:** 02 Checks pipeline

**Status:** ready-for-agent

- [ ] The current free plan limits of Cloudflare Workers and Neon are checked and still fit
- [ ] Merging to `main` deploys the app and the API and applies migrations
- [ ] The test site has its own database in an EU region
- [ ] The first page works on the test address on a phone
- [ ] No secrets are in the repo or in the logs
- [ ] A failed deploy leaves the previous version running
