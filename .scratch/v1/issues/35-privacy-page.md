# 35: Privacy page

**What to build:** Anyone can read what the app stores and why, in English and Bulgarian.

**Blocked by:** 09 Today page, 31 Bulgarian interface

**Status:** ready-for-agent

- [ ] The page can be opened without signing in
- [ ] It is linked from sign-in, consent and the menu
- [ ] It says what is stored, why, where, for how long, who processes it, and how to export and delete it
- [ ] It says that shared foods stay after an account is deleted
- [ ] It gives a way to contact the developer, chosen by them
- [ ] It is available in English and Bulgarian
- [ ] The app makes no requests to ads, analytics or trackers, and a test checks this

## Comments

From ticket 20:

- Scanned and typed barcodes that we don't have are sent to Open Food Facts, without anything about the user. We keep them for about an hour, without who scanned them.
- Shared products with values from there are under the Open Database License (ADR-0008).
- Open Food Facts asks for a contact in the `User-Agent`. Add the chosen address in `fetchProduct` in `api/src/foods/open-food-facts.ts`.
- The requests to USDA and Google are made with `fetch`, so Cloudflare adds the site's address, which contains the developer's name.

From ticket 34:

- Settings > "Export my data" gives a JSON file with everything stored, except the tokens that keep the user signed in and technical values.
- The page has to mention when each sign-in ends, the lookups counted per hour, the last removed entry and the copies, because they are stored, too.

Left for the user:

- [ ] Choose the contact address to publish.
