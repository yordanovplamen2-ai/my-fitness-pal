# v1: calorie tracker

Status: ready-for-agent

## Problem Statement

MyFitnessPal puts everyday features, such as barcode scanning, behind a paywall. It also nags with streaks and warnings, and is weak on Bulgarian products and language. The user wants to track calories, macros and weight for free, on their phone, without being judged, and wants friends to be able to use the same app in Bulgarian.

## Solution

A free, installable web app for Android and iPhone. Anyone aged 14 or over signs in with Google, gets goals from a short wizard or sets them by hand, and logs food by searching, scanning a barcode, or describing it in words. Today shows what was eaten and what is left. Progress shows the weight trend and averages. Missing products can be added from their label and shared with everyone. The app is in English and Bulgarian.

## User Stories

### Account and privacy

1. As a visitor, I want to sign in with Google, so that I don't need another password.
2. As a visitor, I want to sign up without approval, so that I can start right away.
3. As a new user, I want to be asked for consent before my diet and weight data is stored, so that I know what I agree to.
4. As a new user, I want to read a short privacy page in my language, so that I understand what is kept.
5. As a visitor under 14, I want to be told I can't sign up, so that my data isn't stored without a parent's consent.
6. As a user, I want my diary, weights, goals and private foods to be visible only to me, so that my data stays private.
7. As a user, I want to delete my account and data with one button, so that I can leave completely.
8. As a user, I want foods I shared to stay available without my name after I delete my account, so that others don't lose them.
9. As a user, I want to download all my data as a file, so that I'm not locked in.
10. As a user, I want no ads, analytics or third-party trackers, so that my habits aren't sold.
11. As a user, I want to sign out, so that others can't use my account on a shared device.

### Goals

12. As a new user, I want a wizard that asks for my goal, sex, age, height, weight, activity and pace, so that I get sensible goals without knowing the formulas.
13. As a new user, I want to choose between losing weight, maintaining and gaining muscle, so that my goals fit what I want.
14. As a new user, I want to see and adjust the wizard's result before saving, so that I stay in control.
15. As a new user, I want to skip the wizard and enter goals by hand, so that I can use numbers I already have.
16. As a user, I want to change my goals at any time, so that they follow my needs.
17. As a user, I want to enter macros in grams or as a percentage of calories, so that I can use the form I know.
18. As a user, I want past days to keep the goals they had, so that my history stays true.
19. As a user aged 14 to 17, I want maintenance calories from a formula for teenagers, so that the number suits my age.
20. As a user aged 14 to 17, I want to enter goals from a doctor or dietitian by hand, so that I can follow their advice.
21. As a user, I want an offer to recalculate my goals when my weight trend has changed by about 3 kg, so that they stay relevant.
22. As a user, I want goals to change only when I agree, so that nothing shifts behind my back.

### Today

23. As a user, I want to see calories eaten, my goal and what is left, with a progress bar, so that I know where I stand.
24. As a user, I want to see protein, carbs and fat against their goals, so that I can balance my day.
25. As a user, I want to see each meal with only its calories, so that the page stays calm.
26. As a user, I want to open a meal to see, change and remove its entries, so that I can fix mistakes.
27. As a user, I want a Log button on each meal, so that I can add to that meal directly.
28. As a user, I want to move between days with a row of dates, so that I can check a day or log something I forgot.
29. As a user, I want to log to future days, so that I can plan ahead.
30. As a user, I want to copy a meal or a whole day to another date, so that I don't log the same things again.
31. As a user, I want to see fibre, sugar, saturated fat and salt in the day's breakdown when known, so that I can look closer when I want to.
32. As a user, I want going over my goal shown neutrally, so that I don't feel judged.
33. As a user, I want no streaks and no messages about missed days, so that a break has no consequences.

### Logging

34. As a user, I want a "+" button that opens a drawer with Search foods, Scan barcode and Describe it, so that I can pick the quickest way.
35. As a user, I want the meal preselected by the time of day, so that I save a tap.
36. As a user, I want to turn that preselection off, so that the app doesn't guess for me.
37. As a user, I want to log without entering a time, so that logging stays simple.
38. As a user, I want to search foods in English or Bulgarian, so that I can use the name I know.
39. As a user, I want search to tolerate typos and word forms, so that I find `яйца` when the food is called `яйце`.
40. As a user, I want foods I've logged before ranked first, so that I find my usual ones quickly.
41. As a user, I want my frequent foods as a list where each tap adds a serving, so that I can log several in a row.
42. As a user, I want to undo the last addition or removal, so that a wrong tap costs nothing.
43. As a user, I want to enter an amount in grams or servings, so that I can log the way I measure.
44. As a user, I want to search more foods when nothing is found, so that a gap in the database doesn't stop me.

### Barcodes

45. As a user, I want to scan a barcode with my phone's camera, so that I can log a product without typing.
46. As a user, I want to be told when camera access is denied and to type the barcode instead, so that I can still log.
47. As a user, I want an unknown barcode to open a form to add the product, so that I can log it anyway.
48. As a user, I want the scanned product to be available to everyone afterwards, so that each barcode is typed in only once.

### Describe it

49. As a user, I want to type "200g chicken breast and two eggs", so that I can log a meal in one go.
50. As a user, I want to dictate that phrase with my keyboard's microphone, so that I don't have to type.
51. As a user, I want to check and correct the draft before it is added, so that wrong matches don't reach my diary.
52. As a user, I want to see which parts had no match, so that I can handle them myself.
53. As a user, I want to describe food in Bulgarian, so that I can use my own language.

### My foods

54. As a user, I want to add a food with its nutrients per 100 g, so that I can log what the database lacks.
55. As a user, I want to choose with a checkbox whether to share a food, so that I decide what others see.
56. As a user, I want to edit and delete foods I added, so that I can correct them.
57. As a user, I want a warning when the numbers don't add up, so that I catch typing mistakes.
58. As a user, I want to see that a food was added by a user, so that I know how far to trust it.
59. As a user, I want to save a corrected copy of someone else's food, so that I'm not stuck with their mistake.
60. As a user, I want to enter fibre, sugar, saturated fat and salt when the label has them, so that my data is complete.
61. As a user, I want my past entries unchanged when a food is edited, so that my history stays true.

### Saved meals

62. As a user, I want to save a list of foods as one saved meal, so that I can log my usual breakfast at once.
63. As a user, I want to create a saved meal from a meal in my diary, so that I don't build it twice.
64. As a user, I want to set how many portions a saved meal makes, so that I can cook for several people or days.
65. As a user, I want to enter the cooked weight and log by grams, so that I can weigh my plate.
66. As a user, I want to change the amounts of a logged saved meal for that day only, so that small differences don't need a new saved meal.
67. As a user, I want past entries unchanged when I edit a saved meal, so that my history stays true.

### Progress

68. As a user, I want to log my weight at most once a day, and only when I want to, so that weighing stays optional.
69. As a user, I want logging again on the same day to replace the value, so that I can fix it.
70. As a user, I want to see a smoothed weight trend, so that daily swings don't mislead me.
71. As a user, I want to see average calories and macros next to my goals, so that I can see how I'm doing over time.
72. As a user, I want to switch between a week, a month and 3 months, so that I can see the short and the long view.
73. As a user, I want days I didn't log left out of averages, so that the numbers mean something.
74. As a user, I want to set an optional target weight without a deadline, so that I have a direction without pressure.

### App

75. As a user, I want to install the app on my home screen, so that it opens like any other app.
76. As a user, I want to switch between English and Bulgarian, so that I can use the language I prefer.
77. As a user, I want light and dark themes that follow my phone, so that it's comfortable to read.
78. As a user, I want to be told when I'm offline, so that I know why logging doesn't work.
79. As a user, I want to be told when a new version is available, so that I can refresh.
80. As a user of assistive technology, I want labelled controls, visible focus and keyboard access, so that I can use every feature.

### Building and releasing

81. As the developer, I want every pull request checked automatically, so that broken code can't be merged.
82. As the developer, I want merges to `main` deployed to a test site, so that I can try changes on my phone.
83. As the developer, I want to deploy `release` by hand with a version tag, so that I decide when users get changes.
84. As the developer, I want to deploy an earlier version again, so that I can undo a bad release.
85. As the developer, I want the running version shown in Settings, so that a bug report points to exact code.

## Implementation Decisions

### Architecture

- One TypeScript repo with three parts: an Angular app using PrimeNG, a Hono API, and a shared package of pure logic used by both.
- The app talks only to the API (ADR-0003). It runs on Cloudflare Workers, with PostgreSQL on Neon in an EU region, on free plans. Recheck the plan limits when setting this up.
- The app is a PWA (ADR-0001) and needs internet for everything except opening. Offline, it opens and says so.
- Camera access and sign-in sit behind small interfaces in the app, so a native wrapper can replace them.
- All interface texts go through i18n from the first ticket. English ships first.

### Shared logic

- **Description parser:** text and language in, draft items out. It has no access to the database; matching foods is the API's job.
  1. Split on commas, new lines and separator words ("and", "with", `и`, `с`), unless the unsplit text matches a known food name.
  2. Read an amount in digits or words, then an optional unit.
  3. Without a unit, the amount counts servings.
  4. Without an amount, use the user's last amount for that food, or else 100 g.
  5. The rest is the food name.
- **Goal calculator:** wizard answers in, goals out.

  | Step | Rule |
  |---|---|
  | Maintenance calories, 18 and over | Mifflin-St Jeor × activity level |
  | Lose weight | 10, 15 or 20% below maintenance, by pace |
  | Gain muscle | 5 or 10% above maintenance, by pace |
  | Protein | 1.8 g per kg to lose or gain, 1.4 g to maintain |
  | Fat | 30% of calories |
  | Carbs | The remaining calories, never below 0 |
  | Lowest suggestion | 1,200 kcal for women, 1,500 kcal for men |
  | Ages 14 to 17 | Maintenance only, from a published formula for teenagers |

  The wizard says that the result is a starting point, not medical advice.
- **Nutrition maths:** nutrients for an amount, totals, averages over logged days, and the weight trend. An unknown nutrient stays unknown and never counts as 0.

### Data

- **User:** Google account ID, email, language, settings, and when consent was given. No name or picture.
- **Profile:** the wizard answers.
- **Goals:** one row per change with a start date. A day uses the latest goals that started on or before it.
- **Food:** names per language, optional barcode, calories, macros and optional nutrients per 100 g, servings, source (curated, Open Food Facts, USDA or user), owner, shared or not.
- **Entry:** day, meal, amount, a reference to the food or saved meal, and a copy of the nutrients at logging (ADR-0004). No time.
- **Saved meal:** name, foods with amounts, portions (1 by default), optional cooked weight. Private in v1.
- **Weight:** one per user per day, in kg.
- A day is a calendar date in the user's time zone, sent by the app.
- There is at most one shared product per barcode. A user's private copy wins over the shared one for that user.

### Foods

- Search uses only our own database (ADR-0002): typo-tolerant, in both languages, with previously logged foods first.
- Starting data: a curated list of a few hundred generic foods from USDA with Bulgarian names, plus local foods such as `баница` and `лютеница`, and Open Food Facts products sold in Bulgaria from their published download.
- Unknown barcode: look it up at Open Food Facts and save the result, otherwise open the form to add the product.
- Empty search: a "Search more foods" button queries USDA and saves the food the user picks.
- "Share with everyone" is ticked by default for products and unticked for foods without a barcode.
- The add form rejects protein, carbs and fat that add up to more than 100 g per 100 g. It warns, without blocking, when calories don't roughly match the macros.
- Follow the licence and attribution terms of Open Food Facts and USDA.

### Screens

Settled with a prototype of the Today, log food and Progress screens:

- **Bottom bar:** Today, "+", Progress.
- **Top right menu:** My foods, Goals, Settings, Sign out.
- **Today:** a row of dates with the selected day highlighted and no marks for logged days, a calories card, a macros card, and one card per meal with its calories and a Log button. Foods are not listed.
- **"+"** opens the drawer. A meal's **Log** button opens search for that meal.
- **Search foods:** frequent foods and saved meals until the user types. Tapping one adds it and keeps the screen open. The meal's running total and Done are at the bottom.
- **Describe it:** a text box, then the draft with amounts to adjust.
- **Progress:** period switch, weight trend with logged values as dots, weight field, then average calories with a goal line and macro averages. 3 months uses weekly averages.
- **Look:** blue as the main colour, with other colours only to tell things apart. No colour means good or bad (ADR-0006).

### Privacy

- Consent and confirming an age of at least 14 come before any health data is stored, also when the wizard is skipped.
- Deleting an account removes the profile, goals, diary, weights, saved meals and private foods permanently, and detaches the user from shared foods.
- Export is a single JSON file with everything stored about the user.
- The live site opens only when consent, account deletion, export and the privacy page are done.

### Releases

- Branches and deploys follow ADR-0005.
- Database changes work with both the new and the previous version of the app.
- The live version number is chosen at deploy: the middle number for features, the last for fixes.

## Testing Decisions

A good test checks behaviour a user or caller can see, not how the code does it. Each acceptance criterion of a ticket has a test. There are three seams:

| Seam | Covers | Tool |
|---|---|---|
| HTTP API, with a real PostgreSQL | The main seam: every endpoint, search, rules on foods and entries, and that nobody can read or change another user's data | Vitest |
| Browser | Key journeys only: sign in and consent, set goals, search and log, scan an unknown barcode and add it, describe a meal, log weight, delete account | Cypress |
| Shared logic and Angular components | The parser, the goal calculator and nutrition maths with tables of cases in both languages, and components with logic of their own | Vitest |

- Google, Open Food Facts and USDA are replaced with fakes in all tests.
- A test-only sign-in replaces Google. It can't be enabled on the live site, and a test proves that.
- Scanning is tested below the camera, by feeding in a barcode or an image. Camera, dictation and installing are checked by hand on a real Android phone and iPhone.
- Lint, build and all tests run in GitHub Actions on every pull request. A failure blocks merging into `main` and `release`.
- There is no prior art in this repo. The first ticket sets the pattern with one small test per seam.

## Out of Scope

- Logging from photos of meals.
- Quick calories without a food.
- A microphone button in the app. Dictation uses the keyboard.
- Logging offline.
- Health app sync, exercise and steps, widgets, watch apps and native apps.
- Social features and sharing saved meals.
- Importing from MyFitnessPal.
- Different goals per weekday, and renaming or adding meals.
- Vitamins and minerals, body measurements and progress photos.
- Reminders.
- Pounds, ounces and other imperial units.
- Connecting a personal AI. This is the first candidate for v2: the app as a connector in the user's own AI assistant, using the same API.

## Further Notes

Build order:

1. Skeleton: app, API and database running locally, the checks pipeline, the test site, and the live release.
2. Google sign-in, consent and account deletion.
3. Goals by hand, and Today.
4. Generic foods, search and logging, and other days.
5. My foods.
6. Barcode scan, adding products and the Open Food Facts lookup.
7. Frequent foods and saved meals.
8. Describe it, in English.
9. Weight and Progress.
10. Goal wizard for adults, then for ages 14 to 17.
11. Bulgarian: interface, food names and Describe it.
12. Export, privacy page and installing, then `v1.0`.

- The Cloudflare and Neon accounts and the Google sign-in credentials have to be created by the developer.
- How well Open Food Facts covers Bulgarian products is unknown, which is why adding missing products is a core feature.
- The privacy page is not legal advice and needs a proper review if the app grows beyond friends.
