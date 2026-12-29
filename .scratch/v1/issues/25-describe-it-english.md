# 25: Describe it, in English

**What to build:** A user types or dictates "200g chicken breast and two eggs", checks the draft and adds it.

**Blocked by:** 11 Log a food

**Status:** done

- [x] Describe it is in the "+" drawer, with a hint about the keyboard's microphone
- [x] Text is split on commas, new lines, "and" and "with"
- [x] A known food name with a separator in it, such as "mac and cheese", stays whole
- [x] Amounts work in digits and words, with grams, kilograms, millilitres, cups, tablespoons and servings
- [x] Without a unit the amount counts servings, and without an amount the user's last amount or 100 g is used
- [x] The draft shows each food with its amount and calories, and both can be corrected
- [x] A different match can be picked for each part
- [x] Parts without a match are shown and don't block adding the rest
- [x] Nothing is saved before the user confirms
- [x] The parser is shared logic without database access, tested with a table of phrases

## Comments

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px:

- A description with ten parts, correcting an amount, choosing another food, leaving a part out, a double tap on Add, and Undo, in light and dark. The diary had nothing before Add, and each food once after it.
- Opening the page with the keyboard, and where the focus goes.
- With the database stopped, adding says so and keeps the parts.
- An answer that was lost after a food was stored: adding again stores it once.
- The typed words are not in the log of the API.
- No real phone, keyboard microphone or screen reader was used.

Decisions:

- The parser is `shared/src/description.ts`, and the words of a language are in `description-words.ts`. The API runs it, because it has to know the names of foods first.
- To keep "mac and cheese" whole, the parser lists at most 200 possible names, and the API looks them up with one query. Our own foods, foods from USDA, the user's own and logged foods, and the user's saved meals count. Foods from other users and from Open Food Facts don't, because anybody could then change how others are understood.
- A name counts only with the same "and", "with" and commas, so "rice and milk" stays two foods. Names such as "7 up" are in the list of words.
- A text can have 500 characters. The first 20 parts are looked up, with a typo in at most 8 of them. The rest stays in the draft without a match. USDA and Open Food Facts are never asked.
- The best match is the first one of the search, with the user's own and logged foods first. Of equal ones, a food with a fitting serving comes first.
- A saved meal matches only by its whole name, and before foods. It is one portion without an amount. Another match can only be a food.
- An amount without a unit counts the food's first serving. Cups, spoons and millilitres use the food's own serving, or the weight of another volume of it. Without one, 1 ml counts as 1 g. The draft says what was assumed.
- An amount that can mean several, such as "1,500 g", "2-3 eggs" or "two fifty grams", stays empty until the user enters it.
- "Both can be corrected" means the food and the amount. The calories follow from them.
- All ready parts are added one after the other, and Undo removes them together. Parts that could not be added stay. Each keeps the ID of its entry, so that it is never logged twice.
- The text and the draft are not stored. Leaving the page discards them.
- The other name of "Macaroni and cheese" is now "mac and cheese".

For later tickets:

- Ticket 31: `describe` has new texts. `FoodsApiService.describe` always sends `en`.
- Ticket 33: add a table for Bulgarian to `DESCRIPTION_WORDS`. `readName` in `shared/src/query-words.ts` also needs the Bulgarian words between two foods, and names that start with a number go to `fixedNames`.
- Ticket 34: nothing new is stored.
- The first load is 430 kB.
