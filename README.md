# Calorie tracker

Free calorie and macro tracker, without paywalls

## Run

Needs Node 22.13 or later and Docker.

```bash
npm ci
npm start
```

`npm start` starts PostgreSQL, applies the migrations, and starts the API and the app. The app is on http://localhost:4200 and the API on http://localhost:8787. Ctrl+C stops the app and the API, `npm run db:stop` stops PostgreSQL.

## Test

| Command               | Covers                                                           |
| --------------------- | ---------------------------------------------------------------- |
| `npm test`            | Everything below                                                 |
| `npm run test:shared` | Shared logic                                                     |
| `npm run test:api`    | The API with a real PostgreSQL                                   |
| `npm run test:app`    | Angular components                                               |
| `npm run test:e2e`    | The production build in a browser, on Cloudflare's local runtime |

The API and browser tests start PostgreSQL and use their own databases. `npm run typecheck` checks the types and `npm run lint` checks the code style.

GitHub Actions runs all of this and the build on every pull request, and one that fails can't be merged. When a browser test fails, its screenshots are under Artifacts on the run's page.

## Test site

Merging to `main` deploys to https://calorie-tracker-test.pyordanov.workers.dev after the checks pass. The pipeline applies the migrations first, and restores the previous version when the new one does not answer. The migrations stay applied, so they must also work with the previous version.

It runs on the free plans of Cloudflare Workers and Neon, configured in `api/wrangler.jsonc`. The pipeline reads the repo secrets `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and `TEST_DATABASE_URL`.

## Parts

| Folder   | Holds                                                          |
| -------- | -------------------------------------------------------------- |
| `app`    | The Angular app with PrimeNG. Its texts are in `app/src/i18n`. |
| `api`    | The Hono API. Its migrations are in `api/migrations`.          |
| `shared` | Logic and types used by both                                   |

## Change the database

1. Edit `api/src/db/schema.ts`.
2. Run `npm run db:generate -w api -- --name <change>` and commit the new migration.
3. Restart `npm start` to apply it.
