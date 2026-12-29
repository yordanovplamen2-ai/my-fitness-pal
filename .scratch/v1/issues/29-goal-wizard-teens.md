# 29: Goal wizard for ages 14 to 17

**What to build:** A user aged 14 to 17 gets maintenance calories that suit their age.

**Blocked by:** 28 Goal wizard for adults

**Status:** done

- [x] Maintenance calories come from a published formula for teenagers, with its source noted
- [x] Losing weight and gaining muscle aren't offered, and the wizard explains why
- [x] Goals from a doctor or dietitian can still be entered by hand
- [x] The formula is tested against published example values

## Comments

Source of the formula:

- The coefficients come from [Health Canada's page](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html). The user accepted this source on 2026-12-29.
- The original report, "Dietary Reference Intakes for Energy" (US National Academies, 2023), was not read, because its site blocks automated reading.
- The tests use the eight results of its tables M-1 and M-2. They come from search excerpts of the report. The excerpts don't state the age. 16 is inferred: all eight match at 16 after rounding, and at no other age from 14 to 18.
- Not known: the heights and weights that the equations were made for, and their expected error.

Decisions:

- Ages 14 to 17 choose from 4 activities, one per equation. Merging two of the 5 for adults would hide a difference of hundreds of kcal.
- The descriptions of the 4 activities are our own wording. They were not checked against the definitions in the report.
- The 4 activities have their own names in `profiles.activity`, such as `teenActive`, because `active` means something else for adults. The column is text without a check, so there is no migration.
- When the age crosses 18 in the wizard, in either direction, the activity, aim, pace and result are dropped. A user who turned 18 is asked for them again. Other answers stay.
- Protein (1.4 g per kg), fat (30%) and carbs follow the spec's rules, which are not limited to adults.
- The lowest suggestion does not apply. The spec gives it for women and men, and says "maintenance only" for ages 14 to 17. The calories are always the maintenance calories, never less or more.
- The wizard has 2 steps instead of 3. The second one explains why losing weight and gaining muscle are not offered, and names goals by hand.
- The weight is limited to 250 kg instead of 300. Above it, the formula can give more than the 10,000 kcal that goals allow.
- The result does not say that the weight stays the same, because teenagers grow and the formula includes that.
- An address with an unknown step is corrected. The correction no longer cancels a tap on a link, which could happen before this ticket, too.

Checked by hand, locally in Chrome at 360 px, light and dark: the wizard at 13, 16, from 16 to 18 and from 18 to 17, the browser's Forward after a change of age, the limit for the weight, saving, goals by hand, and the API with an aim, pace, activity or age that does not fit.

For later tickets:

- Ticket 30: `calculateGoals` covers both ages, and `isWizardAnswers` replaces `isAdultAnswers`. For a user who has turned 18 since `answered_on`, the stored activity and aim don't fit anymore: send them to the wizard instead of calculating.
- Ticket 31: `goalWizard.body.teenActivities`, `goalWizard.body.growing` and `goalWizard.result.teenMaintenance` are new texts, and `goalWizard.minor` is gone.
- Ticket 34: `profiles.activity` can have 4 more values.
- After a rollback, the previous version leads ages 14 to 17 to goals by hand, and refuses their calculated goals.
