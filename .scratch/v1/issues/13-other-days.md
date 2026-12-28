# 13: Other days

**What to build:** A user opens another day to check it, log something they forgot, or plan ahead.

**Blocked by:** 11 Log a food

**Status:** done

- [x] A row of dates at the top of Today shows the week with the selected day highlighted
- [x] Earlier and later weeks can be reached
- [x] The row has no marks for logged or missed days
- [x] Food can be logged to past and future days
- [x] Each day shows the goals that applied on it
- [x] There is a quick way back to today
- [x] A day is a date in the user's time zone, also around midnight and when the clocks change

## Comments

Checked by hand on 2026-12-28, locally with the fake Google in desktop Chrome at 360 px:

- Today, another day, a day that is too far away, a meal, the search with its dialog, Goals and the menu in light and dark.
- With the keyboard: the weeks and days with Tab and Enter. The focus stays on the chosen day, and "Back to today" moves it to the title.
- Logging to last week, Undo, changing, removing and bringing back. Reloading and the back button keep the day.
- With the database stopped, a day says that it could not load, and Try again works once the database is back.
- No real phone or screen reader was used.

Decisions:

- The day is in the address, as in `/?day=2026-12-28`, also for `/meals/<meal>` and `/log`. Without it, or when it is not a date, it is today and moves on at midnight.
- Weeks start on Monday. The arrows open the same weekday a week away.
- Days more than a year away can be opened, because old entries stay readable and can be changed. They are crossed out in the row and have no Log buttons, and the page says why.
- A past day without goals says so and does not offer to set them, because goals apply from today.
- Dates are written as in British English.
- After the session has ended, signing in again opens today.

For later tickets:

- `SelectedDay` in `app/src/app/core/selected-day.ts` has the day. Spread `query()` into the query of every link that should keep it, and log to `readForLogging()`. `DayNames` writes dates, and `DayNote` tells on a page which day it is about.
- Ticket 14: `addDays`, `weekOf` and `isWithinYear` are in `shared/src/day.ts`.
- Ticket 26: Progress has no day in its address, so `SelectedDay` is today there.
- Ticket 31: `DayNames` uses the language of the app. Weeks start on Monday in every language.
- The first load is 425 kB, 75 kB below the warning. Nothing was moved to a lazy part: the theme had the styles of all PrimeNG components, and now has only those in `app/src/app/core/theme.ts`. Add each new component there. A test fails until then.
