# 20: Open Food Facts lookup

**What to build:** Scanning a barcode that isn't in our database finds the product at Open Food Facts when it is there.

**Blocked by:** 19 Scan a barcode

**Status:** done

- [x] An unknown barcode is looked up at Open Food Facts before the add form opens
- [x] A found product is saved to our database and opens ready to log
- [x] A product without calories or macros opens the add form with the known values filled in
- [x] If the lookup is slow or fails, the add form opens
- [x] Requests identify the app as Open Food Facts asks, without personal details
- [x] Open Food Facts is credited, and its licence terms are followed
- [x] Tests use a fake Open Food Facts

## Comments

Checked by hand on 2026-12-29, locally with the fake Google and the fake Open Food Facts in desktop Chrome at 360 px, in light and dark:

- A found product, one without calories and fat, one that is not there, and a shop barcode. The credit and its links, also when correcting and in the meal.
- Open Food Facts down, and slow: the form opens after 5 s with the barcode. The status for screen readers says each step.
- With the keyboard: the focus goes to the dialog or to the title of the form, and to the first missing value when saving.
- Three scans at once from two users give one product. With the database stopped, trying again works once it is back.
- The API tests of the previous version pass on the new schema, apart from three that list the schema itself.
- The API's log has no barcodes.
- The real Open Food Facts, with a few reads in Cloudflare's local runtime: Nutella, Coca-Cola and an unknown barcode, each in under 0.3 s. A real beer was converted correctly, too.
- No real phone, real camera or screen reader was used, and the lookup was not tried on the test site, because it needs an account.

How Open Food Facts wants to be used, read on 2026-12-29:

- 15 products per minute and IP address, and a `User-Agent` as `AppName/Version (ContactEmail)`. Their FAQ requires a `User-Agent` of our own. The contact is only asked for, and is missing until ticket 35.
- API v3 is recommended, and v2 is deprecated. We use v3.6, whose nutrients also have estimates. We leave these out.
- A Worker's `fetch` sends the site's address in the header `CF-Worker`. It contains the developer's name, so the lookup uses a socket.

Decisions:

- ADR-0008 says what the licence covers and what we do for it.
- Shop barcodes are not looked up. The product there can be from another shop, and everyone would find it. This includes the own products of chains such as Lidl.
- 100 ml count as 100 g, and such products get a serving "100 ml". The calories are right when millilitres are entered as grams. Weighed oil gets about 8% too few.
- A product is saved only when its calories roughly fit its macros. Otherwise the form opens with all values and the warning. Alcohol counts when the label's percentage is known. Some products with sweeteners open the form although they are right.
- An impossible value is unknown. When the macros are more than 100 g together, all three are. "Less than 0.5 g" counts as 0.5 g.
- The brand comes after the name, unless the name has it.
- Each user can look up 30 products per hour, and each site 7 per minute, so that both sites stay below 15. Above that, the form opens.
- An unknown barcode is remembered for an hour, without who scanned it.
- Search shows up to 10 products from there and from other users, after our own that match as well. Their names can have typos, so it then still looks for typos in ours.
- When the previous API is put back, it does not find these products. A product that a user scans there can only be saved for themselves.
- A saved product is not looked up again. Ticket 21 updates it.

For later tickets:

- Ticket 21: products from Open Food Facts have `is_from_open_food_facts`, no `owner_id`, and `is_shared` false. Update only these, by `barcode`, and keep their ID. The mark is also on products that users completed or corrected, which the import must leave alone. `readProduct` in `api/src/foods/read-product.ts` converts a product in the format of API v3.6. The import has to skip shop barcodes.
- Ticket 21: decide about the limit of 10 in the search (`isFromOthers`), which would hide most imported products.
- Ticket 21: `/api/foods/open-food-facts` returns all products at once. Check its time with the imported ones, because Workers have 10 ms of CPU time.
- Ticket 22: a food from there needs the credit where it is shown, with `app-open-food-facts-credit`.
- Ticket 34: `users` has `product_lookups` and `product_lookups_since`, and `foods` has `is_from_open_food_facts`.
- Ticket 35: see there.
- The first load is 429 kB.

Left for the user:

- [ ] Decide about the licence. Their FAQ says that a database that combines theirs with others has to be open as a whole. We open only the products with values from there (ADR-0008). To follow the FAQ, the download would also need the products that users typed and shared, and the form would have to say so. Their address for questions is reuse@openfoodfacts.org.
- [ ] Optional: tell them about the app with the form in their [API documentation](https://openfoodfacts.github.io/openfoodfacts-server/api/).
- [ ] On the test site, scan a well-known product, such as Nutella. It opens ready to log, "From Open Food Facts" is below its name in the search, and scanning it again is quicker.
- [ ] Scan a few Bulgarian products, and compare them with their labels.
