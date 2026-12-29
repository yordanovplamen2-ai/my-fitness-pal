# 33: Describe it, in Bulgarian

**What to build:** A user types or dictates `200 грама пилешки гърди и две яйца`, checks the draft and adds it.

**Blocked by:** 25 Describe it, in English, 32 Bulgarian food names

**Status:** done

- [x] Bulgarian separators, number words and units work, including short forms such as `г` and `гр`
- [x] Word forms such as `филия` and `филии` work
- [x] A known food name with a separator in it, such as `баница със сирене`, stays whole
- [x] Both languages work, whatever the app's language
- [x] The phrases are tested with a table, like the English ones

## Comments

From ticket 32:

- The known names that keep a part whole, such as `баница със сирене`, already include `foods.name_bg`.
- Our foods have Bulgarian servings in `serving.bg`, as `one` and `many`. `fitAmount` in `shared/src/described-amount.ts` reads only the English names, and an amount still refers to `serving.name`.
- `listBulgarianForms` in `shared/src/bulgarian-words.ts` lists the forms of a word.
- `readQueryWords` leaves out `в`, `за`, `и`, `на`, `от`, `с` and similar words.
- The draft shows Bulgarian names and servings already. `describe.menuHint` and `describe.hint` in `bg.json` still say that it is in English.

Decisions:

- **Languages:** the parser knows the words of both languages at once, and has no language parameter. They share no word, because their letters differ. The API ignores the `language` that earlier versions of the app send.
- **English:** no row of its table changed. Only the `'en'` argument and the tests of the language check are gone.
- **Number words:** all genders, `двама`, `двата`, both `единадесет` and `единайсет`, up to thousands. `десетина` is 10, `стотина` and `стотин` are 100, `чифт` is 2 and `дузина` 12. `няколко` and `малко` give no amount.
- **Halves:** `и половина` adds to a number, a unit or a food (`банан и половина`). After a unit it does so even before a food, as in `чаша и половина мляко`. It belongs to the next food when the amount already has one, as in `хляб 2 филии и половина домат`, and so does `и половин`, as in `две филии и половин авокадо`.
- **Sums:** `килограм и двеста грама домати` is 1,200 g. `домати 1 кг и 200 г сирене` is two foods.
- **Separators:** `и`, `с`, `със`, `плюс`, commas and new lines split, unless a known name has them. So `кафе с мляко` is two foods, like "coffee with milk", and `баница със сирене` one.
- **`с` that does not split:** after a vessel, as in `чаша с мляко`, and before a percentage of fat or cocoa, as in `мляко с 2% масленост`.
- **Known names:** `и`, "&" and "and" count as the same, and so do `с`, `със` and "with".
- **Decimal comma:** as in English. A comma between digits is a decimal one, with three decimals the amount is unclear, and any other comma splits.
- **Units:** one without a number is one of it before a food, as in `филия хляб`. Alone, `филия` is a food.
- **Dots:** they never end a food after a short form such as `с.л.` and `г`. After a whole word such as `филии` they do.
- **`чаша`, `парче`, `резен`, `пакет`, `кутия`:** each can be several of our servings, such as "cup" and "glass". The first one that the food has counts. Without one, `чаша` is the English cup of 240 ml, and the draft says what was assumed.
- **`лъжица`** is a tablespoon and `лъжичка` a teaspoon. `бр.` and `порция` count the food's first serving. Units that English does not have either, such as `щипка` and `буркан`, are not read. The one exception is `малка чашка`, our "shot".
- **`по`:** `2 филии по 30 г` is 60 g, and `2 пъти по две яйца` is 4.
- **Letters that look the same:** a word with letters of both alphabets is read in the one that fits all of them. A single Latin "c" is `с` between Bulgarian words and in `с.л.`, else it is a cup. `х` between numbers is "x".
- **Dictated text:** capitals and missing punctuation don't matter, but as in English, two foods need a separator between them.
- **Meal words:** neither language reads them.
- **The text box** has no attribute for a language in English, so there was nothing to add. The keyboard chooses the language of dictation.

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px:

- One description with 12 foods in both languages, with the app in Bulgarian and in English: names, amounts, servings, assumptions, and adding them to the diary.
- The new hints in the "+" drawer and on the page.
- The typed words are not in the log of the API.
- 300,000 random English descriptions give the same parts as before this ticket.
- No real phone, keyboard microphone or screen reader was used.

For later tickets:

- Ticket 34: nothing new is stored.
- A new unit goes into `BULGARIAN_UNITS` in `shared/src/description-words.ts`, and its singular into `singularUnits`.
- The first load is 433 kB.
