# 16: Search more foods

**What to build:** When search finds nothing, the user can look in a larger database and log what they find.

**Blocked by:** 11 Log a food

**Status:** ready-for-agent

- [ ] An empty search shows a "Search more foods" button
- [ ] It searches USDA through our API, and the key never reaches the app
- [ ] Logging a result saves it to our database, so the next search finds it
- [ ] The same USDA food is saved only once
- [ ] If USDA is slow, down or over its limit, the user sees a clear message and can go on
- [ ] Tests use a fake USDA

## Comments

Left for the user:

- [ ] Get a free USDA FoodData Central API key and add it as a repo secret.
