# 02: Checks pipeline

**What to build:** Every pull request is checked automatically, and one that fails can't be merged.

**Blocked by:** 01 App skeleton

**Status:** ready-for-agent

- [ ] GitHub Actions runs lint, build and the tests of all three seams on every pull request
- [ ] API and browser tests use a real PostgreSQL in the pipeline
- [ ] A failing check blocks merging into `main`, shown with a pull request that fails on purpose
- [ ] Failed browser tests keep their screenshots for download
