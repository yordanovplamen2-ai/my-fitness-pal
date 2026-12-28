# 10: Search generic foods

**What to build:** A user types a food name and finds generic foods with their calories.

**Blocked by:** 05 Sign in with Google

**Status:** done

- [x] A curated list of a few hundred generic foods from USDA is loaded, with nutrients per 100 g and common servings
- [x] The list can be loaded again without creating duplicates
- [x] Search finds foods with typos and in singular or plural
- [x] Better matches come first
- [x] Each result shows its name, a serving and its calories
- [x] An unknown nutrient is stored as unknown, not 0
- [x] No results shows a clear message
- [x] USDA is credited as its terms require

## Comments

The list has 715 foods from USDA's SR Legacy data. The README says how to change it. For 71 of them, such as Gouda, USDA has no common serving besides ounces, so they show the calories in 100 g.

USDA asks to be told about products that use its data, where possible. This is optional and has not been done.

Checked by hand on 2026-12-28, locally with the fake Google in desktop Chrome, at 360 px in light and dark:

- Searching while typing sends one request, with the text in the body and not in the address. The API's log has none of it.
- With the database stopped, the page says that it could not search. Try again works once the database is back.
- After the session has ended, Try again leads to the sign-in.
- No real screen reader was used. In Chrome's accessibility tree the field, the list and the credit have names, and the number of foods is announced.

Every nutrient was compared with the source, and every serving with USDA's label for it.

For later tickets:

- Search finds only foods with `is_generic`. A ticket that adds other foods has to widen this on purpose, and limit private foods to their owner.
- Ticket 11: the diary can refer to `foods.id`. Loading the list never changes an ID or deletes a food. The results on `/log` are not buttons yet.
- Ticket 16: foods taken out of the list stay, with `is_generic` false. Mark foods saved from USDA in another column, so that the two differ. When such a food is added to the list later, the loader takes it over by `usda_id` and it keeps its ID.
- Ticket 17: `account-deletion.spec.ts` leaves out `foods`, because it has no user data yet. Remove it from `WITHOUT_USER_DATA` with the owner column. A test fails until then if the column references `users`.
- Ticket 21: search reads every food. With 15,000 foods it took 0.2 to 0.3 s locally, and up to 1.7 s with typos. It needs an index then.
- Ticket 32: words are split in any alphabet, but only English plurals are known. The list has one name per food.
