# 09: Today page

**What to build:** After signing in, the user lands on Today and sees their goals and the four meals, still empty.

**Blocked by:** 08 Goals by hand

**Status:** done

- [x] A calories card shows eaten, goal, left and a progress bar
- [x] A macros card shows protein, carbs and fat against their goals
- [x] Breakfast, Lunch, Dinner and Snacks each have a card with a Log button
- [x] The bottom bar has Today with a house icon, "+" in the middle, and Progress with a chart icon
- [x] The top right menu has Goals, Settings and Sign out
- [x] A user without goals is asked to set them
- [x] The page works on a 360 px wide screen, in both themes, and with a keyboard and screen reader
- [x] When the page can't load, the message has a button to try again

## Comments

Until later tickets build them, "+", every Log button and Progress open a page that says that this part is still being built.

Checked by hand on 2026-12-28, locally with the fake Google in desktop Chrome:

- Today at 360 px in light and dark, with and without goals, and the menu, Progress and error in dark.
- With the keyboard only: the focus goes from the header through the page to the bottom bar and is never covered by it. The menu opens with Enter, moves with the arrows and closes with Escape.
- No real screen reader was used. Chrome's accessibility tree has the header, main and navigation landmarks, a heading for each card, and a name for every control. The progress bars are hidden from it, because the text next to them says the same.
- With the database stopped, Today says that it could not load, and Try again works once the database is back.
- After the session has ended, Try again leads to the sign-in.
- A change of the device's time zone to another date loads that date's goals.

For later tickets:

- `CurrentDay` in `app/src/app/core/current-day.ts` has the user's date as a signal, and checks it every 10 seconds and when the app returns from the background.
- `GoalProgress` shows an amount against a goal. Without a goal it shows only the amount. Over the goal the bar stays full in the same colour, with "150 kcal over".
- Ticket 11: replace `NOTHING_EATEN` in `today.ts`, which the day and all meals share. Make "+" open the drawer. Add the meal to the links of the Log buttons.
- Tickets 11 and 26: replace the `log` and `progress` routes, which show `NotReady`.
- `LoadError` is an error message with a Try again button.
- The first load is 1 kB below the 500 kB warning. Load new parts of `app.html` with `@defer`.
