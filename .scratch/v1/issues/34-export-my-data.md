# 34: Export my data

**What to build:** A user downloads everything the app stores about them.

**Blocked by:** 18 Share a food, 24 Portions and cooked weight, 26 Weight trend, 28 Goal wizard for adults

**Status:** ready-for-human

- [x] Settings has an Export button that downloads one JSON file
- [x] It contains the account, settings, profile, goals, diary, weights, foods and saved meals
- [x] It contains nothing about other users
- [ ] The download works on Android and iPhone, also when the app is installed
- [x] A test fails if a table with user data isn't covered by the export

## Comments

From ticket 32: entries, removed entries and foods have a `name_bg` next to `name`, and their servings can have `bg`. The export needs both names.

Decisions:

- **Everything stored:** every column of `users`, `sessions`, `profiles`, `goals`, `weights`, `foods` (own ones, also shared), `saved_meals`, `entries`, `removed_entries` and `copies`, except:

  | Left out | Why |
  | --- | --- |
  | `sessions.token_hash` | Secret. When each sign-in expires is in the file. |
  | `user_id` and `owner_id` | The same as the account's ID in every row |
  | `entries.id`, `removed_entries.id` | Random, and nothing in the file refers to it |
  | `position` | Counts the entries of all users. The diary is in this order. |
  | `revision` in `foods` and `saved_meals` | Random, only detects changes from another device |
  | `usda_id`, `local_id`, `is_generic`, `is_from_usda` in `foods` | Only foods without an owner have them |
  | `food_words` | Made from the names of foods |

- **Not a user's:** `messages` and `product_lookups`. The latter does not say who looked.
- **Other users:** a food's ID is only in the file when the food is the user's own, as `myFoodId`. A corrected copy says that it is one, not of which food. Names, servings and nutrients that were copied into an entry or saved meal are the user's.
- **Consent:** the export needs it, like all health data. Without it, only the account is stored.
- **Coverage test:** `api/test/export.spec.ts` finds the tables by their foreign keys in the migrated database, and compares every column with `api/src/export/user-data.ts`. The file is built from the same list. With a table `moods` and a column `weights.note` added to `schema.ts` and migrated, it failed and named `moods.mood`, `moods.user_id` and `weights.note`. Both were removed again. Three permanent tests do the same inside a transaction.
- **Format:** `formatVersion` 1. Units are in the names, such as `weightKg`. Days are dates in the user's time zone, which is not stored, and times are in UTC. Numbers are as stored. `about` explains the file, always in English.
- **Several requests:** 5 years with 13 entries a day are 15.6 MB. As one answer, that took about 150 ms of CPU, and a Worker on the free plan has 10. So the app loads parts of at most about 500 rows, where the foods inside an entry or saved meal count as rows, and puts them together.
- **One state:** each part is read with one SQL statement, which sees one state. It also returns a value that changes with every change of the user's rows, from PostgreSQL's `xmin`. When it differs between two parts, the app starts again, up to 3 times.
- **Measured on Cloudflare's local runtime,** with 23,725 entries, 780 of them with 50 foods: 142 parts of at most 0.26 MB, 14 seconds, and about 9 ms of CPU per part, of which 4.5 are for any request.
- **iPhone and iPad:** the share sheet, in Safari and installed. A download in an installed app opens a page that can't be left (WebKit bugs [290847](https://bugs.webkit.org/show_bug.cgi?id=290847), open, and [236943](https://bugs.webkit.org/show_bug.cgi?id=236943)), also with `Content-Disposition: attachment`. The share sheet only opens shortly after a tap, so "Save the file" appears when loading took longer or the sheet was closed.
- **Everything else, also Android:** a download link to the file that the app made.
- **Ended session:** leads to the sign-in, which says "You were signed out". Other failures are shown next to the button.
- **Cache:** the API answers with `Cache-Control: no-store`. The file name is always `calorie-tracker-export.json`.

Checked by hand on 2026-12-29, locally with the fake Google at 360 px, in English and Bulgarian: the button, the file, a stopped database, an ended session, and the share sheet with a stubbed `navigator.share`. The log had nothing of the export.

For later tickets:

- A new column with user data goes into `api/src/export/user-data.ts`.
- The first load is 433 kB.

Left for the user, on the test site:

- [ ] Android, in Chrome: Settings > Export my data. `calorie-tracker-export.json` is in Downloads and has the account's email and the diary.
- [ ] Android, installed (menu > Add to home screen): the same, and the app can still be used afterwards.
- [ ] iPhone, in Safari: Settings > Export my data. The share sheet opens. Choose Save to Files, and open the file in Files.
- [ ] iPhone, installed (Share > Add to Home Screen): the same, and the app can still be used afterwards.
- [ ] iPhone: close the share sheet without saving. "Save the file" appears and opens it again.
