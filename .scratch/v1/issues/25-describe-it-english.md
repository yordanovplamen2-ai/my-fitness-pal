# 25: Describe it, in English

**What to build:** A user types or dictates "200g chicken breast and two eggs", checks the draft and adds it.

**Blocked by:** 11 Log a food

**Status:** ready-for-agent

- [ ] Describe it is in the "+" drawer, with a hint about the keyboard's microphone
- [ ] Text is split on commas, new lines, "and" and "with"
- [ ] A known food name with a separator in it, such as "mac and cheese", stays whole
- [ ] Amounts work in digits and words, with grams, kilograms, millilitres, cups, tablespoons and servings
- [ ] Without a unit the amount counts servings, and without an amount the user's last amount or 100 g is used
- [ ] The draft shows each food with its amount and calories, and both can be corrected
- [ ] A different match can be picked for each part
- [ ] Parts without a match are shown and don't block adding the rest
- [ ] Nothing is saved before the user confirms
- [ ] The parser is shared logic without database access, tested with a table of phrases
