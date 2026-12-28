# 21: Bulgarian products import

**What to build:** Products sold in Bulgaria can be found by search and barcode without waiting for a lookup.

**Blocked by:** 19 Scan a barcode

**Status:** ready-for-agent

- [ ] The products come from the published Open Food Facts download, not from its search
- [ ] Only products sold in Bulgaria, with calories and macros, are imported
- [ ] Products with impossible values are skipped and counted in a report
- [ ] Running the import again updates products without duplicates and doesn't overwrite foods added by users
- [ ] The database stays well within the free plan's storage, and the report shows the size
- [ ] Search stays fast with the imported products
