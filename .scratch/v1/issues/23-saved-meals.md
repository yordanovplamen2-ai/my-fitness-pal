# 23: Saved meals

**What to build:** A user saves foods they eat together and logs them at once.

**Blocked by:** 12 Open a meal, 17 My foods

**Status:** done

- [x] A saved meal has a name and a list of foods with amounts
- [x] It can be created from My foods or from a meal in the diary
- [x] Search shows saved meals, also before typing
- [x] Logging one adds a single entry with its total nutrients
- [x] Saved meals can be edited and deleted, and past entries don't change
- [x] Saved meals are visible only to their owner
- [x] The word "recipe" isn't used in the app

## Comments

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px:

- Creating one with three foods, problems in the form, tapping it with the keyboard, Undo, a search with typos, the dialog of an entry, and deleting, in light and dark.
- A food that was changed, lost its serving or was deleted. The saved meal showed it as decided below, and the entries stayed the same.
- With the database stopped, saving and searching for a food say so, and saving again works once it is back.
- Another user can't list, log, change or delete a saved meal. Deleting an account removes its saved meals.
- The API tests of the previous version pass on the new tables.
- No real phone or screen reader was used.

Decisions:

- A saved meal follows its foods. A changed food has its new values, in the same number of servings, or in the grams from then when it lost the serving. A corrected copy takes the place of its original. A food that was deleted or is no longer shared stays, with the values from the last save of the saved meal.
- Logging adds one entry with the sum of the foods as each is shown, so it equals logging them one by one. Nutrients that a food doesn't know stay unknown in the totals.
- The entry keeps a copy of the foods. It can only be in portions, also parts of one. Moving, copying, removing and Undo work as for other entries.
- Creating one from the diary takes all entries of the meal. A logged saved meal is listed as its foods, in the portions that were logged. Deleted foods keep the values that were logged.
- The search shows the first 5 before typing, with a button for the others: never logged first, then the last logged. While typing, they are found by name, with typos when neither a saved meal nor a food has the words themselves.
- The form searches only our own foods. A missing one is added under My foods first.
- Limits: 100 saved meals for a user, 50 foods in one, and 5 kg in a portion. When a changed food makes one heavier, tapping it says so.
- A food without an ID is stored only with the serving in use, to limit what one user can store.
- After a rollback, the previous version copies such an entry without its foods, and can change it to grams. The entry then acts as a plain food, or is shown in portions again.

For later tickets:

- Ticket 24: portions and the cooked weight need columns in `saved_meals`. `nutrientsInSavedMeal` and `multiplyFoods` in `shared/src/saved-meal.ts` take a number of portions. `entries.saved_meal_foods` has the foods of one portion. Entries can already have parts of a portion. Grams are refused in `nutrientsInPortions` in `api/src/entries/entries.ts`, and the entry dialog hides them.
- Ticket 25: `hasEveryWord` in `shared/src/query-words.ts` searches in names without the API.
- Ticket 31: the serving `portion` is stored in English. The app shows the texts `savedMeals.portion` and `savedMeals.portions` for it.
- Ticket 32: names in `saved_meals.foods` and `entries.saved_meal_foods` are copies in the language they were saved in.
- Ticket 34: the export needs `saved_meals`, and `saved_meal_id` and `saved_meal_foods` in `entries` and `removed_entries`.
- The first load is 430 kB.
