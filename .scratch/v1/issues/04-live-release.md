# 04: Live release

**What to build:** The developer deploys `release` to the live site by hand, and can put an earlier version back.

**Blocked by:** 03 Test site

**Status:** ready-for-agent

- [ ] The `release` branch exists, with the same rules as `main`: pull requests only and passing checks
- [ ] A manual action deploys `release` with a version number entered at the start, and tags it
- [ ] The action also accepts an earlier tag and deploys that version
- [ ] The live site has its own database, separate from the test site
- [ ] The live site shows a "not open yet" page and sign-up is closed until ticket 37
- [ ] The running version, date and commit can be read from the API
- [ ] The release steps, including urgent fixes, are documented
