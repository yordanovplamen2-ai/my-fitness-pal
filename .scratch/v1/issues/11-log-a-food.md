# 11: Log a food

**What to build:** A user taps "+", searches, picks an amount and sees it in Today's totals.

**Blocked by:** 09 Today page, 10 Search generic foods

**Status:** done

- [x] "+" opens a drawer with Search foods, and later tickets add their own options to it
- [x] A meal's Log button opens search with that meal selected
- [x] The meal can be changed before adding
- [x] An amount can be entered in grams or servings, with calories updating as it changes
- [x] Today's calories, macros and the meal's calories update after adding
- [x] Undo removes the entry just added
- [x] The entry keeps a copy of the nutrients it had when logged
- [x] Going over a goal shows a neutral "150 kcal over", without a warning or colour change
- [x] No time is asked for or stored
- [x] A user can't read or add entries for another user

## Comments

Checked by hand on 2026-12-28, locally with the fake Google in desktop Chrome at 360 px:

- The drawer, the search, the dialog and Today in light and dark. Over the goal, the bar keeps its colour.
- With the keyboard: "+", Search foods, a food and its amount. Escape closes the drawer and returns the focus to "+".
- An answer that was lost after the entry was stored: adding again leaves one entry.
- With the database stopped, adding and Undo say that it did not work, and work once the database is back.
- After the session has ended, adding leads to the sign-in.
- No real phone or screen reader was used.

Decisions:

- A food goes to the user's date at the moment of adding, also when midnight passed while the search was open.
- The API accepts days within a year of today.
- An amount is at most 5,000 g or 100 servings, with one decimal for grams and two for servings. "1,500" is refused, because it could mean 1.5 or 1500.
- "+" selects no meal, and the user has to choose one. After that it stays selected while the search is open.

For later tickets:

- `totalNutrients` in `shared/src/nutrition.ts` adds up amounts rounded as they are shown. `incomplete` lists the nutrients that some entries don't know. A total is `null` when no entry knows it.
- `GET /api/entries?day=` answers for any day, in the order the entries were added. The order comes from `position`, because no time is stored.
- Ticket 12: `PUT /api/entries/<id>` reads the food again and is only for adding. Changing an amount needs its own endpoint that scales the entry's own nutrients, also when its food is deleted or its day is more than a year ago.
- Tickets 13 and 14: `canBeLogged` in `shared/src/day.ts` has the limit of a year, for any date to log or copy to. The search has to be told the selected day.
- Ticket 15: the meal comes from the address, as in `/log?meal=lunch`.
- Tickets 17 and 18: `PUT /api/entries/<id>` accepts every food in the table. Limit it to foods the user can see. Deleting a food empties `food_id` and keeps the entry.
- Tickets 19 and 25: add their options to the drawer in `app/src/app/menu/bottom-bar.html`.
- Tickets 23 and 24: an entry needs grams so far. A saved meal logged in portions needs that column to be optional.
- The first load is 0.4 kB below the 500 kB warning.
