# 17: My foods

**What to build:** A user adds a food that is missing, logs it, and manages the foods they added.

**Blocked by:** 11 Log a food

**Status:** done

- [x] My foods is in the top right menu
- [x] A food has a name, calories and macros per 100 g, and optional fibre, sugar, saturated fat, salt and servings
- [x] An empty search offers to add the food, with the typed name filled in
- [x] Macros that add up to more than 100 g per 100 g are rejected
- [x] Calories that don't roughly match the macros give a warning that doesn't block saving
- [x] An empty optional nutrient is stored as unknown
- [x] Foods can be edited and deleted, and past entries don't change
- [x] The food appears in its owner's search and in nobody else's

## Comments

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px:

- Adding "Баница със сирене" from an empty search, logging it to yesterday's lunch, changing it, and the question before deleting, in light and dark. Another user did not find it.
- Tab and Enter, where the focus goes, and the names and descriptions of the fields for screen readers.
- Two devices that change the same food, a stopped database while saving and deleting, and an ended session.
- No real phone or screen reader was used.

Decisions:

- A user can have 500 foods, because each search reads all of them. With 500 long names, a search that looks for typos takes about 0.1 s, and 0.4 s with eight words.
- The calorie warning allows 20 kcal or 15%, whichever is more. Fibre can count as nothing, as 2 kcal per g, or as part of the carbs, because labels differ. Of our 715 generic foods, 12 would get a warning, such as alcohol, cocoa and oat bran.
- Fibre can be more than the carbs, because labels in the EU leave it out of them.
- Numbers can have a decimal comma and at most 2 decimals. "1,500" is refused, because it can mean 1.5 or 1500. Calories go up to 900.
- A name has at most 100 characters and at least one letter or digit. Two foods can have the same name.
- A food has at most 10 servings, of 0.1 to 5,000 g. Their names have at most 50 characters and differ.
- A save replaces the whole food. When another device changed it meanwhile, it is refused with 412, and what was typed stays.
- An ended session leads to the sign-in and loses what was typed, as elsewhere in the app.
- Deleting asks first and can't be undone.
- A food that was taken out of our generic list can't be logged with its ID anymore.

For later tickets:

- Ticket 18: `isVisibleTo` and `isForEveryone` in `api/src/foods/visible-foods.ts` decide who finds a food, and the index `foods_for_everyone_index` has the same condition. To keep shared foods, empty `owner_id` before the user is deleted. `checkFood` allows 900 kcal and 2 decimals, but foods from USDA have up to 902 kcal and 3 decimals.
- Tickets 19 to 21: `FoodForm` can be used again. Foods have no barcode yet.
- Ticket 22: logging a deleted food answers 404.
- Ticket 32: a user's food has one name. `other_names` holds it without accents.
- Ticket 34: the export has to include the user's `foods`, by `owner_id`: name, nutrients and servings.
- The first load is 429 kB, 71 kB below the warning.
