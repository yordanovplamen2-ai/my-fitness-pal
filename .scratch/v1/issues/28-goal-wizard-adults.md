# 28: Goal wizard for adults

**What to build:** A new user answers a few questions and gets goals they can adjust before saving.

**Blocked by:** 08 Goals by hand

**Status:** ready-for-agent

- [ ] The wizard opens after consent, and Skip leads to entering goals by hand
- [ ] It asks for goal, sex, age, height, weight, activity, and pace when losing or gaining
- [ ] Goals are calculated by the rules in the spec, tested with a table of cases
- [ ] The lowest suggestion is 1,200 kcal for women and 1,500 kcal for men, and carbs are never below 0
- [ ] The result is explained briefly, is marked as a starting point and not medical advice, and can be changed before saving
- [ ] Unlikely heights, weights and ages are caught
- [ ] Users under 18 are led to entering goals by hand
- [ ] The wizard can be run again from Goals
