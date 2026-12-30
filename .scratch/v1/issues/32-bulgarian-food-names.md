# 32: Bulgarian food names

**What to build:** A user finds foods by their Bulgarian names.

**Blocked by:** 10 Search generic foods

**Status:** ready-for-human

- [x] Every generic food has a Bulgarian name
- [x] Local foods missing from USDA, such as `баница` and `лютеница`, are added with their source noted
- [x] Search finds foods by either name, whatever the app's language
- [x] Search copes with typos and word forms, such as `яйце` and `яйца`
- [x] Foods show in the app's language, or in the other one when a name is missing

## Comments

Decisions:

- **Names:** all 753 generic foods have an English and a Bulgarian name, unique in each language. `foods.name` stays the English or only name, and `foods.name_bg` is new, so that the previous version keeps working. Other words in both languages are in `other_names`.
- **Servings:** the servings of generic foods have the Bulgarian forms after 1 and after other numbers, such as "1 филия" and "2 филии". A serving without them, or with a number in its name, is written as "2 × cup".
- **Shown name:** the one in the app's language, else the other one. `lang` is set when it differs from the page's, also on servings. Names inside sentences, such as "Added to Lunch: …", and in labels for screen readers have no `lang` of their own.
- **Language of a single name:** by its letters. Cyrillic counts as Bulgarian, unless a letter is only used in other languages. Latin counts as English.
- **Diary:** an entry copies both names when it is logged. Older entries have one, show it in every language, and nothing is rewritten.
- **Saved meals:** they show their foods as they are now, so with both names. The name of the meal is the user's.
- **Corrected copies:** they have one name, which starts as the one that the user sees. The user finds the copy by both names of our food, also a copy from before.
- **Users' foods:** one name, in any language.
- **Products from Open Food Facts:** the English and the Bulgarian name when they have both, else the one they have. The same goes for a scanned barcode.
- **Search:** both names, whatever the app's language. Bulgarian words also match with an article, in plural and in other genders. Typos count only when nothing matches without them, as before.
- **Bulgarian in Latin letters:** `banitsa`, `banica` and `kiselo mlqko` work. They are only read when nothing of ours has the word itself, so that English comes first.
- **"Search more foods":** a search in Cyrillic says that the larger database has only English names, and there is no button.
- **Loading twice** changes nothing. Foods are matched by their USDA ID or by `local_id`.
- **After a rollback,** the previous version works with the new columns. An entry that it removes, restores or replaces loses its Bulgarian name.

Local foods from USDA: banitsa with white cheese and with spinach, cabbage and vine leaf sarmi, moussaka with eggplant, bean and lentil soup, качамак, thin pancakes, baklava, tzatziki, baba ganoush, pickled vegetables and green tomatoes, pork and chicken skewers, Turkish coffee, tripe, tongue, pig's feet, vine leaves, savory, nettles, dock, mulberries, gooseberries, mullet, bluefish, turbot, dry white beans and roasted sunflower seeds.

Local foods calculated from recipes, in `api/foods/calculated-foods.json`:

| Food | Recipe | Assumed |
| --- | --- | --- |
| Таратор, айран, шопска салата | en.wikibooks.org | Oil, herbs and nuts without an amount. Salt is unknown. |
| Кебапче | en.wikibooks.org | Both meats lose the same weight on the grill. The spices are left out. Salt is unknown. |
| Кайма смес | en.wikibooks.org, as for кебапче | |
| Лютеница | undertheandalusiansun.blogspot.com | The yield of 6 dl weighs as much as tomato purée. The edible part of the vegetables. |
| Руска салата | novosti.rs | Salt is unknown. |

The weights of their servings are our own estimates.

Left out, because no honest source was found: кашкавал (a search finds cheddar, gouda and edam, which are sold as such), луканка, суджук, боза, козунак, мекици, катми, пататник, тутманик, мусака с картофи, гювеч, кавърма, кьопоолу, снежанка, пълнени чушки, чушки бюрек, сирене по шопски, шкембе чорба, супа топчета, пръжки and извара. Their products come from Open Food Facts.

Search in ms in a local database with 753 generic foods and 15,000 made-up products, without typos and with them, before and after this ticket:

| Search | 22 CPUs before | after | 0.25 CPU before | after |
| --- | ---: | ---: | ---: | ---: |
| milk | 1 / 86 | 2 / 130 | 1 / 382 | 2 / 604 |
| chicken breast | 1 / 160 | 4 / 235 | 1 / 685 | 4 / 1,090 |
| chickn brest | 1 / 153 | 1 / 224 | 1 / 608 | 1 / 991 |
| кисело мляко | 1 / 166 | 4 / 159 | 1 / 704 | 4 / 686 |
| Eight English words | 2 / 431 | 2 / 601 | 2 / 1,691 | 2 / 2,402 |

- The step with typos compares more words, because products have two names. It is skipped when our foods match, which Bulgarian searches now do.
- The database has 40 MB with these products, and 31 MB before.
- 3,520 English searches, most with a typo, still have the food that came first among the first four, except for 7: `polenta` and its misspellings find the cooked dish, `pene` finds pasta and `sting` nettles.

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px:

- In Bulgarian and English: search by either name, the dialog, frequent foods, a meal, changing, removing and undoing an entry, a saved meal, My foods, a corrected copy and a draft from "Describe it".
- An entry from before this ticket shows its English name with `lang="en"`.
- A Bulgarian search without a match, and a search with the database stopped.
- The API tests of the previous version pass on the new schema, except for 5 that expect to find no лютеница or баница.
- No real phone or screen reader was used.

For later tickets:

- Ticket 33: see the note there.
- Ticket 34: see the note there.

Left for the user:

- [ ] Read the Bulgarian names in `api/foods/generic-foods.tsv` (columns `name_bg`, `other_names_bg` and `servings_bg`) and `api/foods/calculated-foods.json`. The least certain ones:
  - "Сирене, бяло саламурено (фета)" for "Feta cheese"
  - "Швейцарско сирене" for "Swiss cheese", and "Сирене" instead of "Кашкавал" for gouda and edam
  - "Пъпеш медена роса" for "Honeydew melon"
  - "Сметана с мляко, 10% масленост" for "Half and half"
  - "Неподсладено кондензирано мляко" for "Evaporated milk"
  - "Горно пилешко бутче" and "Долно пилешко бутче" for "Chicken thigh" and "Chicken drumstick"
  - "Телешко месо от младо теле" for "Veal"
  - "Стек от говежда пола" for "Flank steak"
  - "Варен салам, болоня" for "Bologna"
  - "Миди вонголе" for "Clams"
  - "Американска содена питка" for "Biscuit, buttermilk"
  - "Крекери без мазнина" for "Water biscuits"
  - "Сладко" for "Jam"
  - "Дълъг сандвич с шунка" for "Ham sub sandwich"
  - "Екстракт от мая, намазка" for "Yeast extract spread"
- [x] Import the products again on the test site (Actions > Import products), so that they get both names. Done on 2026-12-30, run 52694881771: 8 added, 1,120 updated, 9,695 unchanged.
