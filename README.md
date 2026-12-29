# Calorie tracker

Free calorie and macro tracker, without paywalls

## Run

Needs Node 22.13 or later and Docker.

```bash
npm ci
npm start
```

`npm start` starts PostgreSQL, applies the migrations, and starts the API and the app. The app is on http://localhost:4200 and the API on http://localhost:8787. Ctrl+C stops the app and the API, `npm run db:stop` stops PostgreSQL. A fake Google signs in with any email.

"Search more foods" uses a fake USDA. It has "dragon fruit", "guava" and "novelty" with any 9 digits. "usda down", "usda limit" and "usda slow" fail.

Unknown barcodes use a fake Open Food Facts. It has every product whose barcode starts with 381, and those with 382 without calories. 3840 fails and 3841 is slow.

## Test

| Command               | Covers                                                           |
| --------------------- | ---------------------------------------------------------------- |
| `npm test`            | Everything below                                                 |
| `npm run test:shared` | Shared logic                                                     |
| `npm run test:api`    | The API with a real PostgreSQL                                   |
| `npm run test:app`    | Angular components                                               |
| `npm run test:e2e`    | The production build in a browser, on Cloudflare's local runtime |

The API and browser tests start PostgreSQL and use their own databases. `npm run typecheck` checks the types and `npm run lint` checks the code style.

GitHub Actions runs all of this and the build on every pull request, and all but `older-app` have to pass before a merge. When a browser test fails, its screenshots are under Artifacts on the run's page.

`older-app` runs the app and the browser tests of the version before with the new API. It is not required, because an old test can also expect data that was changed on purpose. When it fails, find out why before merging.

## Test site

Merging to `main` deploys to https://calorie-tracker-test.pyordanov.workers.dev after the checks pass. The pipeline first applies the migrations and loads the [generic foods](#change-the-generic-foods), and restores the previous version when the new one does not answer. The migrations stay applied, so they must also work with the previous version.

It runs on the free plans of Cloudflare Workers and Neon, configured in `api/wrangler.jsonc`. The pipeline reads the repo secrets `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and `TEST_DATABASE_URL`.

## Install and updates

The app is installable. Its name, colours and icons are in `app/public/manifest.webmanifest`, `app/src/index.html` and `app/public`. `app/public/favicon.svg` is the drawing of all icons.

A [service worker](https://angular.dev/ecosystem/service-workers) keeps the files of the app on the device, as listed in `app/ngsw-config.json`. It never keeps anything from `/api`. It only runs in the production build, and not while the site is closed. `/ngsw/state` shows its state.

- The app looks for another version when it opens, when the user returns to it, when the connection returns, and every hour. It compares its own commit with the one in `/api/site`, so an earlier version that is put back counts, too.
- "Refresh" loads the app again. When the service worker could not get the other version, such as after a rollback or when it is broken, it is removed with its files first, and then installed again.
- An installed app opens the version it has, however old it is, and then offers the new one. So the API may only drop or change something once no released app uses it anymore, and at least one release after the app stopped using it. What is older sees errors next to the offer to refresh.
- `ngsw-worker.js`, `ngsw.json`, `index.html` and the manifest have to be checked with the server each time. That is Cloudflare's default, and a browser test checks it. Don't add a longer `Cache-Control` for them in `_headers`.

### Switch off a bad service worker

Removing its files is not enough, because the site answers with `index.html` for a missing one, and installed apps would stay on their version forever. Instead:

1. Change `build` in `app/package.json` to `ng build && cp dist/app/browser/safety-worker.js dist/app/browser/ngsw-worker.js`.
2. Merge and release it as an [urgent fix](#urgent-fix). Each device takes it the next time it opens the app: it deletes the files and answers nothing anymore.
3. To switch it on again, undo the change.

## Sign-in

Each site has its own Google OAuth client of the type "Web application", with the scopes `openid` and `email`. Its consent screen has the audience "External" and is published, because otherwise only listed test users can sign in.

| Site | Redirect URI                                                                  | Repo secrets                                            |
| ---- | ----------------------------------------------------------------------------- | ------------------------------------------------------- |
| Test | `https://calorie-tracker-test.pyordanov.workers.dev/api/auth/google/callback` | `TEST_GOOGLE_CLIENT_ID` and `TEST_GOOGLE_CLIENT_SECRET` |
| Live | `https://calorie-tracker.pyordanov.workers.dev/api/auth/google/callback`      | `LIVE_GOOGLE_CLIENT_ID` and `LIVE_GOOGLE_CLIENT_SECRET` |

After adding or changing the secrets, run the site's last deploy again. A site that never had them says that sign-in is not available. Removing them from the repo does not remove them from the site.

Tests and `npm start` use the fake Google in `api/dev`, which is never deployed.

## USDA

"Search more foods" looks in [USDA FoodData Central](https://fdc.nal.usda.gov/api-guide/) through our API. Both sites use the [free key](https://fdc.nal.usda.gov/api-key-signup/) in the repo secret `USDA_API_KEY`, and share its limit of 1,000 requests per hour. Each user can look up 30 foods or searches per hour.

After adding or changing the secret, run the site's last deploy again. A site that never had it says that the larger database is not available.

## Barcodes

The scanner reads EAN-13, EAN-8, UPC-A and UPC-E on the device with [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (MIT), a build of [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp) (Apache 2.0). The app loads it from our own site when the scanner opens. `app/public/_headers` allows the camera.

Browsers give the camera only to `localhost` and to sites with HTTPS, so try a phone on the test site.

## Open Food Facts

Products that our database lacks are looked up by barcode at [Open Food Facts](https://openfoodfacts.github.io/openfoodfacts-server/api/) and saved. It needs no key and allows 15 products per minute and IP address, so each site asks for at most 7 per minute, and each user for 30 per hour. The app identifies itself as `CalorieTracker/<version>`, with the [contact address](#privacy-page) once there is one. See [ADR-0008](docs/adr/0008-open-food-facts-licence.md) for what its licence asks of us.

`/api/foods/open-food-facts` returns the list of these products to signed-in users, 1,000 at a time.

### Import the Bulgarian products

Products sold in Bulgaria come from the nightly [JSONL download](https://world.openfoodfacts.org/data), which has the format of the lookup. Nothing runs by itself:

1. Under Actions > Import products > Run workflow, choose the site and its branch: `main` for the test site, `release` for the live site.
2. Read the report on the run's page. It has the products that were skipped and why, the size of the database, and the time of some searches.

The action reads the 14 GB as a stream and keeps only the Bulgarian products, which it caches. Another run with the same download does not read it again.

Importing again updates products by barcode and keeps their IDs. Products that users added, corrected or shared stay as they are, and so do products that are gone from the download. When it stops halfway, run it again. It adds nothing above half of Neon's 1 GB.

To try it locally, stay in `api` and run `npm run products:download -- <new file.jsonl.gz>`, then `DATABASE_URL=<database> npm run products:import -- <file.jsonl.gz>`.

## Privacy page

`/privacy` says what is stored, where, for how long and who gets it. Its texts are under `privacy` in `app/src/i18n`. When one changes, change `LAST_CHANGED` in `app/src/app/privacy/privacy.ts`, too. The privacy policies of the providers are in `POLICIES` there.

- The contact address is `CONTACT_EMAIL` in `shared/src/contact.ts`, and is public. While it is empty, the page has no contact and a release of the live site fails.
- The page says that we keep no log of visits, so `observability` in `api/wrangler.jsonc` is off. `npx wrangler tail` in `api` shows errors while it runs.
- It says that deleted data stays in Neon's history for up to 6 hours, which is the most on the free plan. A paid plan, a snapshot or a branch with user data makes it longer.
- The browser tests fail when the app sends a request to another host, or when a built file has the address of an unknown one. The known ones are in `no-trackers.cy.ts`.

## Live site

https://calorie-tracker.pyordanov.workers.dev runs the `release` branch, with its own database in the repo secret `LIVE_DATABASE_URL`. `/api/site` returns the running version, commit and deploy date.

The site is closed: `SITE_OPEN` of the `live` environment in `api/wrangler.jsonc` is `false`. It shows a "not open yet" page, and the API refuses everything but `/api/site` and `/api/health`.

### Release

1. Open a pull request from `main` into `release`, and merge it with a merge commit when the checks pass. Squashing or rebasing makes later merges conflict.
2. Under Actions > Release > Run workflow, choose the `release` branch and enter the version. Raise the middle number for features and the last for fixes.

The action checks that there is a [contact address](#privacy-page), applies the migrations, loads the generic foods, deploys, checks the site and then tags the version, such as `v1.2.0`. When the site does not answer, it restores the previous version and does not tag. If only the `tag` job fails, run the failed job again, or push the tag by hand to the commit in `/api/site`.

### Put an earlier version back

Run the same action from `release` with the earlier version and "Put this earlier version back" ticked. The migrations stay applied and are only sure to work with the version before the current one.

### Urgent fix

1. Branch from `release`, fix, and merge a pull request into `release`.
2. Release it with the last number raised.
3. Merge `release` back into `main` with a pull request and a merge commit.

## Parts

| Folder   | Holds                                                                              |
| -------- | ---------------------------------------------------------------------------------- |
| `app`    | The Angular app with PrimeNG. Its texts are in `app/src/i18n`.                     |
| `api`    | The Hono API. Its migrations are in `api/migrations`. `api/dev` is never deployed. |
| `shared` | Logic and types used by both                                                       |

## Change the database

1. Edit `api/src/db/schema.ts`.
2. Run `npm run db:generate -w api -- --name <change>` and commit the new migration.
3. Restart `npm start` to apply it.

A column with user data also goes into `api/src/export/user-data.ts`, or is listed there as left out. A test fails without it.

A trigger writes the words of each food to `food_words`, which the search reads. Its function is in `api/migrations/0016_food-words.sql`.

## Change the generic foods

`api/foods/generic-foods.tsv` lists them. `api/foods/generic-foods.json` is built from it and from [USDA FoodData Central](https://fdc.nal.usda.gov), where all their weights and nutrients come from, and from `api/foods/calculated-foods.json`, which calculates foods that USDA does not have from recipes.

1. Edit `generic-foods.tsv`:
   - A serving is the ID of a portion in USDA's `food_portion.csv` and our name for one of it. A `*` after the ID means the whole portion, such as half a fillet that USDA lists as 0.5. The first serving is shown in search results.
   - `servings_bg` has the Bulgarian names of the servings in the same order, as the forms after 1 and after other numbers, such as `филия/филии`.
   - No two foods can have the same name in a language. Everyday and regional words go into `other_names` and `other_names_bg`.
2. Edit `calculated-foods.json` for a food that USDA does not have. Never estimate its nutrients:
   - `recipe` is the page with the recipe. Each ingredient is a food in USDA's files with its weight, and `amount` says what the recipe has and what was assumed.
   - `yield` is what the finished food weighs, and `yieldNote` says how that is known.
   - `isSaltKnown` is `false` when the recipe leaves the salt open. The food then has no value for salt.
   - The weights of its servings are our own estimates.
3. Download the CSV files of "SR Legacy" and "FNDDS" from https://fdc.nal.usda.gov/download-datasets and unpack them outside this repo.
4. Run `npm run foods:build -w api -- <SR Legacy folder> <FNDDS folder>` and commit the files.

`npm start` and every deploy load the list. Foods keep their ID in our database. One that is removed from the list stays there, but is not found anymore.
