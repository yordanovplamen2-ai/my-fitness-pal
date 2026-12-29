# 21: Bulgarian products import

**What to build:** Products sold in Bulgaria can be found by search and barcode without waiting for a lookup.

**Blocked by:** 19 Scan a barcode

**Status:** done

- [x] The products come from the published Open Food Facts download, not from its search
- [x] Only products sold in Bulgaria, with calories and macros, are imported
- [x] Products with impossible values are skipped and counted in a report
- [x] Running the import again updates products without duplicates and doesn't overwrite foods added by users
- [x] The database stays well within the free plan's storage, and the report shows the size
- [x] Search stays fast with the imported products

## Comments

Checked by hand on 2026-12-29, locally with the fake Google in a browser at 360 px, with all imported products:

- Search in both alphabets and with a typo, the barcode of an imported product, and the list of all 10,815 products as one file, in light and dark and with the keyboard.
- With the database stopped, the list says that it did not work, and works once the database is back.
- The API tests of the previous version pass on the new schema.
- 120 searches found the same foods in the same order as before, with and without typos.
- No real phone or screen reader was used.

The download of 2026-12-28:

- It has 20,803 products sold in Bulgaria. 10,815 are imported.
- Skipped: 6,532 without calories or macros, 2,331 with a shop barcode, 369 that are not food, 273 with an invalid barcode, 267 whose calories don't fit the macros, 177 without a name and 39 with impossible values.
- The database grows from 9.5 to 28 MB. Neon's free plan has 1 GB per branch.

Search in ms with these products, from the API to a local database, before and after this ticket:

| Search | 8 CPUs before | after | 0.25 CPU before | after |
| --- | ---: | ---: | ---: | ---: |
| milk | 160 | 20 | 600 | 90 |
| chicken breast | 190 | 20 | 710 | 90 |
| кисело мляко | 240 | 120 | 890 | 410 |
| chickn brest | 1,110 | 105 | 4,100 | 390 |
| Eight words | 4,080 | 250 | 14,500 | 890 |

Neon's smallest compute has 0.25 CPU. A search took 1 to 5 ms of CPU time in the API, and one part of the list about 2 ms.

The test site, on 2026-12-29:

- The import took 7 minutes, of which 6.5 were for the download. It added 10,815 products, and the database grew from 9.9 to 28 MB. A second run took the products from the cache and changed nothing.
- In its database, a search without typos took 2 to 43 ms. The second step, with typos, took 70 to 230 ms, and 500 ms with eight words.
- The search and the list were not tried there, because they need an account.

Decisions:

- The JSONL download is used, because it has the format of the lookup, with Bulgarian names and the source of each value. It has 14 GB and is read as a stream. The CSV has neither, and the Parquet file leaves out the source.
- About a fifth of the imported products have an older format in the download. They are converted as their API does.
- Products that are gone from the download stay, because diaries and corrected copies refer to them. The report counts them.
- Products that were saved by a scan are updated only when they are marked as sold in Bulgaria.
- The import stops when the database has more than 500 MB.
- Search shows up to 25 products from Open Food Facts, apart from up to 25 of our own and the user's foods and up to 10 that other users shared. At most 10 of the products come before ours, and the others come last.
- `/api/foods/open-food-facts` returns 1,000 products at a time. The app puts them together, because all at once would take too much CPU time.
- Nothing is scheduled. Each import is started by hand.

For later tickets:

- `food_words` has the words of every food, also of private ones. A trigger on `foods` writes them, so nothing else has to. They are deleted with the food.
- Ticket 22: join the user's logged foods in `ranked` in `findFoods`, in `api/src/foods/foods.ts`.
- Ticket 32: a second name needs its words in `write_food_words`. Until then, a Bulgarian search finds no food of our own, so it always looks for typos, too.
- Ticket 37: the live import is under "Left for the user" there.
