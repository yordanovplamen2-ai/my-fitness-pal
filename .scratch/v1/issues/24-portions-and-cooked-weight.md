# 24: Portions and cooked weight

**What to build:** A user cooks a dish for several portions and logs only what they ate.

**Blocked by:** 23 Saved meals

**Status:** done

- [x] A saved meal makes 1 portion by default, and "makes several portions" is an extra to open
- [x] It can be logged in portions, including halves
- [x] With a cooked weight entered, it can also be logged in grams
- [x] A logged saved meal can be opened to change its amounts for that day only
- [x] That doesn't change the saved meal or other entries

## Comments

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px:

- A saved meal for 4 portions with its cooked weight, one tap, half a portion, grams, changing the foods of one entry, Undo, and a saved meal from the diary, in light and dark. The dialog, the meal and Today had the same calories.
- Opening the extra with the keyboard, and where the focus goes.
- With the database stopped, saving the foods of an entry says so, and works again once it is back.
- An answer that was lost after the foods of an entry were stored: saving again with another amount replaces them.
- The API tests of the previous version pass on the new tables.
- No real phone or screen reader was used.

Decisions:

- The foods of a saved meal are for all portions together. It makes 1 to 100 whole portions. Earlier ones make 1 and keep their values.
- One portion can weigh 5 kg, before cooking and cooked. The limits of a food count for one portion, too.
- The extra also has the cooked weight. For a single portion, enter 1. The field for the portions starts empty, so that nobody saves 1 by mistake. Unticking the extra removes both.
- The cooked weight is for all portions together. Grams are offered only with it, and are never the weight of the foods.
- One tap always adds one portion. "Other amount" is shown only for a saved meal that uses the extra. Others are changed in the diary, as before.
- A change of the portions or the cooked weight counts for new entries only. An entry keeps what it was logged with: it stays in grams after the cooked weight is removed, and has none when it was entered later.
- The foods of an entry are shown in the amount that was logged. They can be changed and left out, and at least one stays. Another food is logged to the meal by itself. The entry keeps its amount, and changing that later changes the foods with it.
- A changed entry is copied, removed and brought back as it is. Copies made before don't change. A saved meal from the diary gets the changed foods.
- A food that was deleted or changed since keeps the values from when it was logged, and its amount can still be changed.
- Without a change, the page shows the calories of the entry. After one, they are the sum of the foods as shown. The amounts are rounded to 0.1 g then, so 0.25 g of salt becomes 0.3 g.
- An app that was open during the deploy shows an entry in grams as portions until it is reloaded. What it stores is right.
- The database keeps the foods of one portion, so the previous version logs the right amounts after a rollback. It doesn't know the cooked weight: it shows such entries in portions, and copies them without it.

For later tickets:

- Ticket 25: `takeAmount` in `shared/src/saved-meal.ts` checks an amount of a saved meal, and `nutrientsInShare` gives what is in it.
- Ticket 31: `savedMealForm`, `loggedSavedMeal`, `savedMeals` and `mealPage` have new texts.
- Ticket 32: an entry with changed foods still has their names as copies.
- Ticket 34: the export also needs `portions` and `cooked_grams` in `saved_meals`, and `saved_meal_portions` and `saved_meal_cooked_grams` in `entries` and `removed_entries`. The stored foods are for one portion, not rounded. `readWholeFoods` in `api/src/saved-meals/meal-foods.ts` gives them as entered.
- The first load is 430 kB.
