# 08: Goals by hand

**What to build:** A user sets their daily calories and macros, and can change them later.

**Blocked by:** 06 Consent and age check

**Status:** done

- [x] Goals can be set for calories, protein, carbs and fat
- [x] Macros can be entered in grams or as a percentage of calories, and switching converts them
- [x] Percentages have to add up to 100
- [x] A change applies from today, and earlier days keep the goals they had
- [x] Several changes on one day keep only the last
- [x] A user can't read or change another user's goals

## Comments

Checked by hand on 2026-12-28, locally with the fake Google:

- The Goals page in light and dark at 360 px, and saving with Enter.
- With the database stopped, saving says that it did not work and keeps what was entered. Saving again works once the database is back.

For later tickets:

- `localDay` in `shared/src/day.ts` gives the user's date in the app, which sends it. The API checks it with `isDay`, and with `canBeToday` when it has to be today.
- `GET /api/goals?day=` answers for any day, and with `null` when no goals apply. `PUT /api/goals` applies from the user's today.
- The API stores grams only. A form with percentages has to check that they add up to 100.
