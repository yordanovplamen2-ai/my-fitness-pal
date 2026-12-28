# 03: Test site

**What to build:** Merging to `main` puts the app on a test address that opens on a phone.

The developer creates the Cloudflare and Neon accounts and adds their keys as repo secrets.

**Blocked by:** 02 Checks pipeline

**Status:** done

- [x] The current free plan limits of Cloudflare Workers and Neon are checked and still fit
- [x] Merging to `main` deploys the app and the API and applies migrations
- [x] The test site has its own database in an EU region
- [x] The first page works on the test address on a phone
- [x] No secrets are in the repo or in the logs
- [x] A failed deploy leaves the previous version running
- [x] Local and pipeline PostgreSQL is version 18, the same as on Neon
- [x] Browser tests run against the production build, not `ng serve`
- [x] The verify skill covers the test site after a merge

## Comments

Set up on 2026-12-28:

- The test address is `calorie-tracker-test.pyordanov.workers.dev`.
- The Neon project is `calorie-tracker-test` (`old-hill-36680723`), PostgreSQL 18 in Frankfurt. The live site gets its own project in ticket 04.
- The repo secrets are `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and `TEST_DATABASE_URL`, a direct connection without pooling.
- Free plan limits: Cloudflare allows 100,000 requests a day and 10 ms of CPU time per request. Neon allows 100 CU-hours, 1 GB of storage and 5 GB of outgoing data a month per project. Going over stops the service and costs nothing.
- Cloudflare's local runtime is closest to the live site for the browser tests.
- The verify skill can't stop the database on the test site.

Checked by hand before the first deploy:

- The limits above match the Cloudflare and Neon documentation of 2026-12-28.
- The deploy check fails when the database is down or when another commit answers.
- The Worker connects to Neon from Cloudflare's local runtime.

Checked by hand after the first deploy, of pull request #8:

- The run on `main` applied the migrations to the Frankfurt database and deployed the app and the API.
- The page works at phone size in headless Chrome, light and dark.
- 300 requests to `/api/welcome` all succeeded, so none hit the CPU limit. The CPU time itself was not measured.
- The database host, user and password are not in the log of the run.

Checked by hand on 2026-12-28, after that:

- The page opens on a real phone.
- Pull request #10 deployed a version that failed the check on purpose. It was live for about a minute, then the rollback restored the previous version. The page and the API answered throughout.

A failed migration or upload has not been tried. By design, it stops before anything is replaced.
