# 33: Describe it, in Bulgarian

**What to build:** A user types or dictates `200 грама пилешки гърди и две яйца`, checks the draft and adds it.

**Blocked by:** 25 Describe it, in English, 32 Bulgarian food names

**Status:** ready-for-agent

- [ ] Bulgarian separators, number words and units work, including short forms such as `г` and `гр`
- [ ] Word forms such as `филия` and `филии` work
- [ ] A known food name with a separator in it, such as `баница със сирене`, stays whole
- [ ] Both languages work, whatever the app's language
- [ ] The phrases are tested with a table, like the English ones

## Comments

From ticket 32:

- The known names that keep a part whole, such as `баница със сирене`, already include `foods.name_bg`.
- Our foods have Bulgarian servings in `serving.bg`, as `one` and `many`. `fitAmount` in `shared/src/described-amount.ts` reads only the English names, and an amount still refers to `serving.name`.
- `listBulgarianForms` in `shared/src/bulgarian-words.ts` lists the forms of a word.
- `readQueryWords` leaves out `в`, `за`, `и`, `на`, `от`, `с` and similar words.
- The draft shows Bulgarian names and servings already. `describe.menuHint` and `describe.hint` in `bg.json` still say that it is in English.
