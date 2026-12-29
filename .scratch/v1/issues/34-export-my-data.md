# 34: Export my data

**What to build:** A user downloads everything the app stores about them.

**Blocked by:** 18 Share a food, 24 Portions and cooked weight, 26 Weight trend, 28 Goal wizard for adults

**Status:** ready-for-agent

- [ ] Settings has an Export button that downloads one JSON file
- [ ] It contains the account, settings, profile, goals, diary, weights, foods and saved meals
- [ ] It contains nothing about other users
- [ ] The download works on Android and iPhone, also when the app is installed
- [ ] A test fails if a table with user data isn't covered by the export

## Comments

From ticket 32: entries, removed entries and foods have a `name_bg` next to `name`, and their servings can have `bg`. The export needs both names.
