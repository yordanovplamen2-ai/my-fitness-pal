# 30: Offer to recalculate goals

**What to build:** When a user's weight has clearly changed, the app offers to update their goals.

**Blocked by:** 26 Weight trend, 28 Goal wizard for adults

**Status:** ready-for-agent

- [ ] The offer appears when the weight trend is about 3 kg away from the weight the goals were calculated with
- [ ] It shows the current and the new goals side by side
- [ ] Goals change only when the user agrees
- [ ] A dismissed offer doesn't return until the trend moves about another 3 kg
- [ ] Users who set their goals by hand don't get the offer
- [ ] The text is neutral about the change

## Comments

- From ticket 28: at the new weight, a stored aim of losing may not be allowed anymore. The offer has to follow the same rule, `canLoseWeight` in `shared/src/goal-wizard.ts`, which `isWizardAnswers` includes.
