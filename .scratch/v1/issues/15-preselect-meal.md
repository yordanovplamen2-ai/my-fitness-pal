# 15: Preselect the meal

**What to build:** When logging with "+", the meal that fits the time of day is already selected.

**Blocked by:** 11 Log a food

**Status:** done

- [x] "+" selects a meal by the local time
- [x] A meal's Log button always selects that meal
- [x] Settings has a switch that turns this off
- [x] When it's off, the user picks the meal before adding
- [x] The setting is kept for the account

## Comments

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px:

- "+" in Sofia after midnight, Tokyo in the morning, Los Angeles at noon and New York in the evening, by changing the browser's time zone.
- The switch in light and dark, with Tab and Space, its name and state for screen readers, and on a second device.
- Offline and with the database stopped, the switch goes back and says that it was not saved. Trying again works.
- After the session has ended, the switch leads to the sign-in.
- The migration turned it on for the 32 users that the local database already had.
- No real phone or screen reader was used.

Decisions:

- The spec has no hours. They are in `mealAt` in `shared/src/meal.ts`: breakfast from 5:00, lunch from 11:00, snacks from 15:00, dinner from 17:00 and snacks from 22:00.
- On another day than today, "+" selects no meal, because the time says nothing about that day.
- The time is taken when the search is opened. Each "+" starts again, also after the user picked a meal in the search that is still open.
- A search that is still open on the next day logs to that day, so the preselected meal then fits the time of that day. A meal that the user picked stays.
- The setting comes with the session. An app that is already open on another device gets a change when it is loaded again.

For later tickets:

- Settings are columns of `users`. `GET /api/session` returns them and `PUT /api/settings` saves them.
- Tickets 19, 22, 23 and 25: `PreselectedMeal` in `app/src/app/diary` has the meal. Call `open()` when a page to log from is opened.
- Ticket 34: the export has to include `preselect_meal` in `users`. There is no new table.
- The first load is 429 kB, 71 kB below the warning.
