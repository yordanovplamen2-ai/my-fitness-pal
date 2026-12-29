# 04: Live release

**What to build:** The developer deploys `release` to the live site by hand, and can put an earlier version back.

**Blocked by:** 03 Test site

**Status:** ready-for-human

- [x] The `release` branch exists, with the same rules as `main`: pull requests only and passing checks
- [ ] A manual action deploys `release` with a version number entered at the start, and tags it
- [ ] The action also accepts an earlier tag and deploys that version
- [x] The live site has its own database, separate from the test site
- [ ] The live site shows a "not open yet" page and sign-up is closed until ticket 37
- [x] The running version, date and commit can be read from the API
- [x] The release steps, including urgent fixes, are documented

## Comments

Set up on 2026-12-28:

- The live address will be `calorie-tracker.pyordanov.workers.dev`.
- The Neon project is `calorie-tracker-live` (`cool-cell-43951532`), PostgreSQL 18 in Frankfurt, on the free plan. The repo secret `LIVE_DATABASE_URL` holds its direct connection.
- The ruleset of `release`, `release only via PR` (30723783), has the same rules as `main`'s.

Checked by hand before the merge:

- The script that reads the version accepts `1.2.0` and `v1.2.0`. It refuses other formats, shell code, line breaks, an existing tag for a new version, a missing tag or one outside `release` for an earlier version, and a run from another branch.
- With the live settings on Cloudflare's local runtime, every page is the "not open yet" page, in light and dark, and the API refuses sign-up.
- The deploy check fails when another commit answers, when the database is down and when nothing answers.

Left for the user, on the first live deploy:

- [ ] First enter the contact address of ticket 35, or the action fails.
- [ ] Merge `main` into `release` and run the Release action with `0.1.0`, as in the README.
- [ ] The live address shows "Not open yet", and `/api/site` shows `v0.1.0`, the commit and the date.
- [ ] The tag `v0.1.0` exists. GitHub may refuse the `tag` job when the workflow files of `release` differ from those of `main`. If so, push the tag by hand.
- [ ] The log of the run shows the database host, user and password only as `***`.
- [ ] Later, with two versions released: the action puts the earlier one back.

For ticket 37: the closed site refuses everything, so consent, deletion, export and the privacy page can be tried on the live site only once it is open.
