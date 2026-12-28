# 20: Open Food Facts lookup

**What to build:** Scanning a barcode that isn't in our database finds the product at Open Food Facts when it is there.

**Blocked by:** 19 Scan a barcode

**Status:** ready-for-agent

- [ ] An unknown barcode is looked up at Open Food Facts before the add form opens
- [ ] A found product is saved to our database and opens ready to log
- [ ] A product without calories or macros opens the add form with the known values filled in
- [ ] If the lookup is slow or fails, the add form opens
- [ ] Requests identify the app as Open Food Facts asks, without personal details
- [ ] Open Food Facts is credited, and its licence terms are followed
- [ ] Tests use a fake Open Food Facts
