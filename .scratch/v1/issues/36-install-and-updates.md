# 36: Install and updates

**What to build:** A user puts the app on their home screen, and it tells them when they are offline or a new version is ready.

**Blocked by:** 03 Test site, 09 Today page

**Status:** ready-for-agent

- [ ] The app can be installed on Android and iPhone, with its own name and icon
- [ ] Settings explains how to install it on each
- [ ] Without internet the app opens and says that it is offline
- [ ] When a new version is available the app offers to refresh, and never refreshes by itself
- [ ] An open older version keeps working with the new API
- [ ] Settings shows the running version with its date and commit
- [ ] Installing is checked by hand on a real Android phone and iPhone

## Comments

From ticket 34: a service worker must never cache `/api/export`.

Left for the user:

- [ ] Install the app on a real Android phone and iPhone.
