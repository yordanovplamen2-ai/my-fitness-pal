# 01: App skeleton

**What to build:** The app opens in a browser and shows a page whose text comes from the API, which reads it from the database. A developer can start all of it locally with one command.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] One documented command starts the app, the API and PostgreSQL locally
- [x] The repo has three parts: the Angular app with PrimeNG, the Hono API and the shared logic package
- [x] The page shows a value that went through the API and the database
- [x] Database changes are applied by migrations
- [x] All texts in the app come from i18n files, with English as the only language
- [x] Light and dark themes follow the device setting, with blue as the main colour
- [x] One small test runs at each seam: API with a real PostgreSQL, browser, and shared logic
- [x] The README explains how to run the app and the tests

## Comments

Checked by hand:

- `npm ci` and `npm start` start everything, and http://localhost:4200 shows the text from the database.
- The README's run and test commands work as written.
- The templates contain no texts of their own.
