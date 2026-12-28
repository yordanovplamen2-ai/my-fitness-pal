# 12: Open a meal

**What to build:** A user opens a meal from Today, sees its entries, and corrects or removes them.

**Blocked by:** 11 Log a food

**Status:** done

- [x] Today shows only each meal's calories, and tapping the meal shows its entries
- [x] An entry's amount and meal can be changed
- [x] An entry can be removed, with undo
- [x] Totals update after each change
- [x] The day's breakdown shows fibre, sugar, saturated fat and salt when known
- [x] A total with unknown values says so and doesn't count them as 0

## Comments

Checked by hand on 2026-12-28, locally with the fake Google in desktop Chrome at 360 px:

- Today with "More nutrients" open, the meal, the dialog and Undo in light and dark.
- With the keyboard: opening a food, closing the dialog with Escape, which returns the focus, and Remove, which moves it to the message with Undo.
- With the database stopped, changing, removing and Undo say that it did not work. Undo works once the database is back.
- After the session has ended, removing leads to the sign-in.
- No real phone or screen reader was used.

Decisions:

- A meal has its own page, `/meals/<meal>`. Fibre, sugar, saturated fat and salt are under "More nutrients" in the macros card.
- An entry also keeps the servings its food had, so its amount can be changed in any of them after the food is gone.
- Only a user's last removed entry can be restored. It stays in `removed_entries` until they remove another one, restore it or delete their account.
- Undo is offered until the next change on the page, or until the page is left.

For later tickets:

- `PATCH /api/entries/<id>` changes the amount and the meal. `nutrientsPer100g` in `shared/src/nutrition.ts` gets back the exact nutrients per 100 g, as long as these have at most three decimals.
- `EntryDialog` in `app/src/app/diary` asks for an amount and a meal, for a new or a logged entry. `UndoNotice` shows what happened, with Undo. `injectRetry` is the Try again of a page.
- Tickets 13 and 14: the meal page shows `CurrentDay`. It needs the selected day.
- Tickets 23 and 24: when grams become optional, change `entryColumns` in `api/src/db/schema.ts`, which `removed_entries` shares. `PATCH` and `servingsOfAmount` need grams so far.
- Ticket 34: the export has to include `removed_entries`.
- Don't name an element `#title` inside a `p-card`: PrimeNG takes it for a template.
- The first load is 0.2 kB below the 500 kB warning.
