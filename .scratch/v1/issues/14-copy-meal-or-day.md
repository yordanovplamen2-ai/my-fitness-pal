# 14: Copy a meal or day

**What to build:** A user copies a meal or a whole day to another date.

**Blocked by:** 13 Other days

**Status:** done

- [x] A meal can be copied to any date and meal
- [x] A whole day can be copied to any date
- [x] Copying adds to what is already there
- [x] The copies keep the nutrients of the original entries
- [x] The copy can be undone in one step

## Comments

Checked by hand on 2026-12-28, locally with the fake Google in desktop Chrome at 360 px:

- The buttons, the dialog for a meal and a day, a date that is too far away and Undo in light and dark.
- With the keyboard: opening, changing the date, copying with Enter, and Escape, which returns the focus. The date field has a label and its date in words as description, and Undo moves the focus to the message.
- With the database stopped, copying and Undo say that it did not work, and work once the database is back.
- After the session has ended, copying leads to the sign-in.
- No real phone or screen reader was used.

Decisions:

- The date picker is the browser's own. The date in words is below it, because browsers write dates in their own language.
- The dialog suggests today, or tomorrow for what is from today, and the same meal.
- Copying to the same day and meal is allowed and doubles it. An empty meal or day has no button, and the API refuses it.
- One copy adds at most 200 entries. Above that nothing is copied.
- Undo also removes copied entries that were changed or moved since. A copied entry that was removed and is brought back after Undo stays.
- Undo does not touch the last removed entry of ticket 12.
- Undo is offered until the next change on the page, or until the page is left. It stays while the user looks at other days on Today.
- When a copy fails, it can have been stored after all. Trying again then replaces it. Closing the dialog says so and offers Undo.

For later tickets:

- `copies` has a row for each copy, which stays after Undo, so that a late request adds nothing. `copy_id` in `entries` names the copy that added it.
- Copying happens inside the database and takes every column of `entries`, also new ones. Ticket 24 needs no change here when grams become optional.
- `CopyToDay` in `app/src/app/diary` has the dialog and the message with Undo, and `MealChoice` the four meals.
- `SessionService.userId` changes when another user signs in while a page is open. Today loads again then.
- Load a component with `@defer` and query it by a template name. `viewChild(TheClass)` would put it into the page's own files.
- Tickets 15 and 22: copied entries have a new `position`, as if they had just been logged.
- Ticket 34: the export has to include `copies`.
