# 22: Frequent foods

**What to build:** A user opens search and adds their usual foods with one tap each.

**Blocked by:** 11 Log a food

**Status:** done

- [x] Before typing, search lists the user's frequent foods with their usual amount
- [x] Tapping a food adds that amount, and tapping again adds more
- [x] The screen stays open, and the added amount shows on the row
- [x] The meal's running calories and a Done button are at the bottom
- [x] Undo reverses the last tap
- [x] Foods the user has logged before come first in search results
- [x] A new user sees a short hint in place of an empty list

## Comments

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px:

- An empty and a full list, quick taps, Undo, another day and choosing the meal, in light and dark. The bar does not cover the focused control, and a tap does not move the rows.
- With the keyboard: tapping with Enter, Undo, which moves the focus to its message, and a tap without a meal, which moves it to the choice of the meal.
- Undo while a tap is being saved, an answer that was lost after the food was stored, and taps that failed. The diary had each tap once.
- With the database stopped, the row and the bar say what was not added, and tapping again works once it is back. An ended session leads to the sign-in.
- No real phone or screen reader was used.

Search in ms with all 10,815 imported products, in the database only, without and with typos:

| Search | Before | New user | User with 4,900 entries |
| --- | ---: | ---: | ---: |
| milk | 22 / 72 | 25 / 81 | 29 / 86 |
| chicken breast | 23 / 138 | 24 / 142 | 28 / 144 |
| Eight words | 2 / 248 | 2 / 275 | 2 / 269 |

The list before typing took 6 ms for the user with 4,900 entries.

Decisions:

- Frequent foods come from the user's latest 300 entries, by when they were added, so the list stays during a break. They are ordered by the number of days, then by the last time. There are at most 20. The meal does not matter.
- The usual amount is the most common one in these entries, or else the latest. It stays in servings, whatever these weigh now. When the food has no such serving anymore, it is the grams from then.
- Copied entries count. Removed and undone ones don't.
- Each tap adds an entry of its own, so a meal shows two taps as two entries.
- Foods that were logged at any time come first among those that match as exactly, before products and shared foods. Up to 25 are shown in addition to the others.
- Tapping again after a failure sends the same entry again, when the meal and the day are the same.
- The meal stays once the user has tapped a food, also after midnight. "+" starts again.
- Leaving the search waits for what is being saved, and stays when that fails.
- On a touch screen, the title gets the focus and not the search field, so that the keyboard does not cover the list.
- Done opens Today with the selected day.

For later tickets:

- `Additions` in `app/src/app/foods` adds and undoes. Provide it in the page. `record()` is for an entry that was logged in another way.
- Ticket 23: `GET /api/foods/frequent` returns only foods. `FrequentFoods` needs a row for saved meals, and `Additions.add` takes a food so far.
- Ticket 25: `sameAmountAgain` in `shared/src/amount.ts` turns the last amount of a food into one that it can be logged with now.
- Ticket 32: `foundColumns` in `api/src/foods/food-columns.ts` has what is shown of a food.
- Ticket 34: there is no new table.
- The first load is 430 kB.
