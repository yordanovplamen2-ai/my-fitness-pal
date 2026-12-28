# 01: App skeleton

**What to build:** The app opens in a browser and shows a page whose text comes from the API, which reads it from the database. A developer can start all of it locally with one command.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] One documented command starts the app, the API and PostgreSQL locally
- [ ] The repo has three parts: the Angular app with PrimeNG, the Hono API and the shared logic package
- [ ] The page shows a value that went through the API and the database
- [ ] Database changes are applied by migrations
- [ ] All texts in the app come from i18n files, with English as the only language
- [ ] Light and dark themes follow the device setting, with blue as the main colour
- [ ] One small test runs at each seam: API with a real PostgreSQL, browser, and shared logic
- [ ] The README explains how to run the app and the tests
