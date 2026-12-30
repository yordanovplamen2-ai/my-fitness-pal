# 16: Search more foods

**What to build:** When search finds nothing, the user can look in a larger database and log what they find.

**Blocked by:** 11 Log a food

**Status:** ready-for-human

- [x] An empty search shows a "Search more foods" button
- [ ] It searches USDA through our API, and the key never reaches the app
- [x] Logging a result saves it to our database, so the next search finds it
- [x] The same USDA food is saved only once
- [x] If USDA is slow, down or over its limit, the user sees a clear message and can go on
- [x] Tests use a fake USDA

## Comments

Checked by hand on 2026-12-29, locally with the fake Google and the fake USDA in desktop Chrome at 360 px:

- The button, the results with a long name, the dialog and the messages, in light and dark.
- With the keyboard: the focus stays on the button while loading and then moves to the title of the results. Escape returns it to the food.
- The number of foods is in a status for screen readers. No real phone or screen reader was used.
- USDA slow (10 s), down, over its limit, and the user over their own limit. The search field works again right after.
- With the database stopped, the page says that it could not search. It works once the database is back.
- Neither the key nor USDA's address is in the browser's requests, and the API's log has no search text.
- The conversion was run on USDA's downloads of SR Legacy and FNDDS: of 13,225 foods, only one without nutrients is left out.

The real USDA API was not tried, because there was no key.

Decisions:

- Only SR Legacy and FNDDS are searched. Foundation has the foods of SR Legacy again under other IDs, which change with each update, and often no calories. Branded has American products with values from labels.
- A search takes two requests to USDA, because its search has no servings. Saving takes one more.
- Each user can do 30 searches or first-time saves per hour. Both sites share USDA's 1,000 requests per hour.
- Foods that our search would not find with the same words are left out. A food that we have already is shown and logged as ours.
- Servings in ounces, pounds and inches are left out, as in the generic foods.

For later tickets:

- `foods.is_from_usda` marks foods saved from USDA. The loader of the generic foods never changes it. `isSearchable` in `api/src/foods/save-usda-food.ts` says what everyone's search finds. Tickets 17 and 18 have to widen it, and `PUT /api/entries/<id>` still accepts the ID of every food.
- Ticket 17: the offer to add a food fits below `app-more-foods` in `food-search.html`.
- Ticket 22: `FoodList` in `app/src/app/foods` shows a list of foods.
- Ticket 32: USDA has only English names, so a Bulgarian search finds nothing there.
- Ticket 34: `users` has `usda_lookups` and `usda_lookups_since`.
- Ticket 35: the words of "Search more foods" are sent to USDA, without anything about the user.
- FNDDS gets new IDs with each release, about every two years. A food saved before can then be saved again under its new ID.

Left for the user:

- [x] Get a free key at https://fdc.nal.usda.gov/api-key-signup/ and add it as the repo secret `USDA_API_KEY`. Then run the last deploy of `main` again. Done on 2026-12-30: the key is set, and the test site was deployed again with it.
- [ ] On the test site, search for "guava" and press "Search more foods". Foods appear with servings and plausible calories.
- [ ] Log one of them, and search for it again: it is found without the button.
- [ ] Search for two words, such as "guava raw", and for a plural, such as "guavas".
