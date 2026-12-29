# 28: Goal wizard for adults

**What to build:** A new user answers a few questions and gets goals they can adjust before saving.

**Blocked by:** 08 Goals by hand

**Status:** done

- [x] The wizard opens after consent, and Skip leads to entering goals by hand
- [x] It asks for goal, sex, age, height, weight, activity, and pace when losing or gaining
- [x] Goals are calculated by the rules in the spec, tested with a table of cases
- [x] The lowest suggestion is 1,200 kcal for women and 1,500 kcal for men, and carbs are never below 0
- [x] The result is explained briefly, is marked as a starting point and not medical advice, and can be changed before saving
- [x] Unlikely heights, weights and ages are caught
- [x] Users under 18 are led to entering goals by hand
- [x] The wizard can be run again from Goals

## Comments

Decisions:

- The spec has no activity factors. These are the usual ones for Mifflin-St Jeor: 1.2, 1.375, 1.55, 1.725 and 1.9.
- Only the end result is rounded: calories to whole kcal, macros to a tenth of a gram. Carbs take up the rounding, so that the macros always contain the calories.
- The lowest suggestion also applies to maintaining and gaining. It can be more than maintenance calories. The page then says that the weight may not go down, or may go up.
- When the carbs would be below 0, the calories go up until protein and fat (30%) fit in. Lowering protein or fat would break the spec's rules, and the higher calories are the cautious choice. Because of the rounding, up to 0.3 g of carbs can be left.
- The formula is not changed for a low or high body weight. At a low one, losing weight is not offered, see "Decided by the user".
- The wizard asks for the age, not a birth date, as the spec and the consent text say. It is less data. `profiles` has the day of the answers, so a later age can be estimated.
- The age comes first. Under 18, the wizard asks for nothing more and sends nothing. The API refuses calculated goals under 18, too.
- Limits: age 14 to 100, height 100 to 250 cm, weight 30 to 300 kg. Within them, all results are within the limits of goals by hand. A logged weight can be from 20 to 500 kg. Outside 30 to 300, goals can be entered by hand.
- The weight is not logged, and the page says so. It never replaces a logged one, and nobody logs a weight without wanting to.
- When the wizard runs again, it starts with the last answers and the latest weight, logged or from the last calculation. It says from which day the weight is.
- The wizard opens after consent, which each user gives once, so nothing about it is stored. Users who agreed before are not sent to it. Without goals, Today links to it and to goals by hand.
- Only the step is in the address. The answers stay in the page, and are gone after a reload. Nothing is stored before the user saves.
- Goals and answers are saved in one transaction, with one row per day, so a repeated request changes nothing.
- The answers are kept when goals by hand replace the calculated ones, for the next run.
- Changes to the result are kept when going back, until an answer changes.
- Continue ignores a second tap for half a second on the step that it just opened, so a double tap skips no step.
- The consent text already names what is stored: sex, age, height, activity and what is entered to calculate goals. It is unchanged.

Checked by hand, locally in Chrome at 360 px, light and dark: the whole wizard, with the keyboard for the choices, Back, reload, double taps, saving while the database was stopped and again after, under 18, raised goals, and the API with answers out of range. No weight was logged.

For later tickets:

- Ticket 29: `calculateGoals` and `isAdultAnswers` in `shared/src/goal-wizard.ts` are for adults. The wizard shows its view `minor` below `ADULT_AGE`, before it asks for the aim. `profiles` can hold ages from 14.
- Ticket 30: `goals.calculation_weight` is the weight that the goals were calculated with, and null for goals by hand. `profiles` has the other answers, and `answered_on`. The user can have changed the result before saving: calculate again with the profile and that weight to find out.
- For some seconds during a deploy, the previous version can replace calculated goals by hand on the same day and leave their `calculation_weight`.
- Ticket 31: `goalWizard` has new texts.
- Ticket 34: the export has to include `profiles` and `calculation_weight` in `goals`.

Decided by the user on 2026-12-29:

- Adults with a BMI below 18.5, unrounded and from the answers in the wizard, are not offered losing weight. Exactly 18.5 is allowed. Maintaining, gaining and goals by hand stay available. The API refuses such goals, too.
- When the carbs would be below 0, the calories go up, as built.

Decisions for the low weight:

- The wizard explains it in the step with the aim, without naming the BMI.
- An aim of losing, chosen or stored, is dropped with its pace when the step with the aim opens, not while typing the height or weight. It is not chosen again when losing weight is offered again.

Low weight checked by hand on 2026-12-29, locally in Chrome at 360 px, light and dark: 73.9 and 74 kg at 200 cm, Back and Forward after the result, a stored aim of losing with a lower logged weight, and the API on both sides of the limit.
