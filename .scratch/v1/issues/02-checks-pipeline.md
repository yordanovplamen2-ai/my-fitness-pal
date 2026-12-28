# 02: Checks pipeline

**What to build:** Every pull request is checked automatically, and one that fails can't be merged.

**Blocked by:** 01 App skeleton

**Status:** done

- [x] GitHub Actions runs lint, build and the tests of all three seams on every pull request
- [x] API and browser tests use a real PostgreSQL in the pipeline
- [x] A failing check blocks merging into `main`, shown with a pull request that fails on purpose
- [x] Failed browser tests keep their screenshots for download

## Comments

Checked by hand:

- Pull request #6 passed every step, with PostgreSQL started by `docker compose`.
- Pull request #7 fails a browser test on purpose. GitHub reports it as blocked.
- The screenshot of that failed test downloads from the run's page.
