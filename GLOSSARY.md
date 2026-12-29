# Calorie tracker

A free calorie and macro tracker, in English and Bulgarian.

## Foods

**Food**:
Anything that can be logged, with nutrients per 100 g and names in one or both languages.
_Avoid_: Item, ingredient

**Generic food**:
A food without a brand or barcode, from the curated list.
_Avoid_: Basic food, common food

**Calculated food**:
A generic food that USDA does not have, with nutrients added up from a recipe with other generic foods.
_Avoid_: Recipe, dish

**Product**:
A packaged food identified by a barcode.
_Avoid_: Branded food

**Lookup**:
Asking USDA or Open Food Facts for a food that our database lacks.
_Avoid_: Import, sync

**Import**:
Adding the products sold in Bulgaria from the published download of Open Food Facts.
_Avoid_: Lookup, sync

**Shop barcode**:
A barcode that a shop gives out itself, which can mean something else in another shop. A product with one can't be shared.
_Avoid_: Internal barcode, store code

**Shared food**:
A food added by a user and visible to everyone. Only its owner can edit it, and nobody once the owner's account is deleted.
_Avoid_: Public food, community food

**Private food**:
A food only its owner can see.
_Avoid_: Custom food

**Corrected copy**:
A private food made from a food of someone else, which it replaces in its owner's search.
_Avoid_: Override, fork, copy

**Serving**:
A named amount of a food with a weight in grams, such as 1 slice = 30 g.
_Avoid_: Unit, portion

**Frequent food**:
A food the user logs often.
_Avoid_: Recent food, favourite

**Usual amount**:
The amount of a frequent food that the user logged most often lately, in grams or servings.
_Avoid_: Default amount, last amount

**Saved meal**:
A named list of foods and amounts that makes one or more portions and is logged as one entry. Only its owner can see it. It uses its foods as they are now, and its amounts are for all portions together.
_Avoid_: Recipe, set

**Portion**:
An equal share of a saved meal.
_Avoid_: Serving

**Cooked weight**:
What all portions of a saved meal weigh together once they are cooked. It differs from the weight of its foods, and only with it can the saved meal be logged in grams.
_Avoid_: Final weight

## Account

**Export**:
A file with everything stored about a user, which they download in Settings.
_Avoid_: Backup, import

## Diary

**Diary**:
Everything a user has logged, by day. Its screen is called Today, and can also show another day.
_Avoid_: Journal, log

**Meal**:
One of the four parts of a day: Breakfast, Lunch, Dinner or Snacks.
_Avoid_: Category

**Description**:
Words that name several foods and their amounts, for "Describe it". It is never stored.
_Avoid_: Prompt

**Part**:
The words in a description about one food.
_Avoid_: Item

**Entry**:
An amount of a food or saved meal logged to a meal on a day, with the nutrients and servings it had when logged.
_Avoid_: Record, log item

**Copy**:
The entries added by copying a meal to a meal, or a day to a day. They are undone together.
_Avoid_: Duplicate

**Draft**:
The foods and amounts read from a description, waiting for the user to confirm them.
_Avoid_: Suggestion

**Describe it**:
Logging by typing or dictating a description, such as "two eggs and 200g yoghurt".
_Avoid_: Quick-add, voice logging

## Goals and progress

**Goals**:
The daily calorie and macro amounts a user aims for, valid from a given day until replaced.
_Avoid_: Budget, limit, target

**Macros**:
Protein, carbs and fat.

**Optional nutrients**:
Fibre, sugar, saturated fat and salt. A missing value is unknown, not zero.
_Avoid_: Micros

**Goal wizard**:
The questions that calculate a user's goals.
_Avoid_: Onboarding, calculator

**Profile**:
A user's answers in the goal wizard from the last time they saved its goals. The weight is kept with the goals instead.
_Avoid_: Account, personal data

**Aim**:
What a user wants to do with their weight: lose weight, maintain it or gain muscle. Under 18, it is always to maintain. Adults whose weight is already low for their height can't choose to lose weight.
_Avoid_: Goal, target

**Teenager**:
A user aged 14 to 17. The goal wizard has another formula for them.
_Avoid_: Minor, child

**Pace**:
How far the calories are below or above maintenance calories, in percent, to lose weight or gain muscle.
_Avoid_: Speed, deficit

**Offer**:
The question whether to replace calculated goals, because the weight trend is at least 3 kg away from the weight they were calculated with. A dismissed offer returns once the trend has moved another 3 kg.
_Avoid_: Reminder, suggestion

**Maintenance calories**:
The daily calories that keep a user's weight the same. For a teenager, they include a little for growing.
_Avoid_: TDEE, burned calories

**Lowest suggestion**:
The fewest calories that the goal wizard suggests to adults. Goals by hand can be lower.
_Avoid_: Minimum, limit

**Weight**:
What a user weighs on a day, in kg. There is at most one per day.
_Avoid_: Measurement, weigh-in

**Weight trend**:
The smoothed line through a user's logged weights.
_Avoid_: Average weight

**Target weight**:
An optional weight that the user would like to have, without a deadline. It does not change the goals.
_Avoid_: Goal weight

**Period**:
The time that Progress shows: a week, a month or 3 months, up to today.
_Avoid_: Range

**Average**:
What a user ate per day over the days with entries in a period, without today. Its goal is the one of the same days.
_Avoid_: Mean, score

## Bulgarian texts

The app says "ти" and uses the imperative, such as "Запази". It avoids forms that show the user's gender.

| Term                                   | Bulgarian                                         |
| -------------------------------------- | ------------------------------------------------- |
| Food, product                          | храна, продукт                                    |
| Serving                                | мярка                                             |
| Portion                                | порция                                            |
| Meal: breakfast, lunch, dinner, snacks | хранене: закуска, обяд, вечеря, междинни хранения |
| Saved meal                             | запазено ястие                                    |
| Frequent foods                         | често записвани храни                             |
| Corrected copy                         | поправено копие                                   |
| Diary, entry                           | дневник, запис                                    |
| To log                                 | записвам                                          |
| Goals                                  | цели                                              |
| Macros: protein, carbs, fat            | макроси: белтъци, въглехидрати, мазнини           |
| Fibre, sugar, saturated fat, salt      | влакнини, захари, наситени мазнини, сол           |
| Target weight                          | желано тегло                                      |
| Weight trend                           | тенденция на теглото                              |
| Pace                                   | темпо                                             |
| Account                                | акаунт                                            |
| To export my data                      | изтеглям моите данни                              |
| Privacy, consent                       | поверителност, съгласие                           |
| Dietitian                              | диетолог                                          |
| kcal, g, kg, cm                        | ккал, г, кг, см                                   |
