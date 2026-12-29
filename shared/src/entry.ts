import type { Nutrients, Serving } from './food';
import type { FoodNames } from './food-names';
import type { Meal } from './meal';
import type { NutrientTotals } from './nutrition';
import type { SavedMealFood, WholeSavedMeal } from './saved-meal';

/** How much of a food was eaten: grams, or a number of servings. */
export interface Amount {
  readonly amount: number;
  /** The name of the serving, or `null` for grams. */
  readonly serving: string | null;
}

/** An amount with its weight. */
export interface WeighedAmount extends Amount {
  readonly grams: number;
}

/** A food or saved meal logged to a meal, with the name and nutrients that it had then. */
export interface Entry extends FoodNames, WeighedAmount {
  readonly id: string;
  readonly meal: Meal;
  readonly foodId: string | null;
  /** The saved meal, or `null` for a food and after the saved meal was deleted. */
  readonly savedMealId: string | null;
  /** Whether it is a saved meal. It is in portions then, or in grams of the cooked weight. */
  readonly isSavedMeal: boolean;
  /** The whole saved meal as it was logged, or `null` for a food. */
  readonly whole: WholeSavedMeal | null;
  /** The servings that the food had then. */
  readonly servings: readonly Serving[];
  /** In the whole amount, not rounded. For a saved meal, with the ones that some foods don't know. */
  readonly nutrients: Nutrients | NutrientTotals;
}

/** The body of `GET /api/entries?day=<day>`: what the user logged that day, oldest first. */
export interface EntriesResponse {
  readonly entries: readonly Entry[];
}

/**
 * The body of `PUT /api/entries/<id>`, which is answered with the {@link Entry}.
 *
 * The app chooses the ID, a new one for each entry. Sending an entry again replaces it, so a
 * repeated request never logs the food twice.
 *
 * The food is either one of ours or one from USDA, which is saved to our database with the entry. In
 * place of it, a saved meal can be logged, whose only serving is `PORTION`. Grams of it are refused
 * without a cooked weight. The status is 422 when one portion got too heavy, because its foods were
 * changed.
 */
export interface SaveEntryRequest extends Amount {
  /** The user who logs it. Another one can have signed in since, in another tab. */
  readonly userId: string;
  /** A date in the user's time zone, as `YYYY-MM-DD`. */
  readonly day: string;
  readonly meal: Meal;
  readonly foodId?: string;
  /** The food's ID in USDA FoodData Central, in place of `foodId`. */
  readonly usdaId?: number;
  /** One of the user's saved meals, in place of `foodId`. */
  readonly savedMealId?: string;
}

/**
 * The body of `PATCH /api/entries/<id>`, which is answered with the {@link Entry}.
 *
 * The entry keeps its food as it was when logged. Only the amount of it and the meal change.
 */
export interface ChangeEntryRequest extends Amount {
  /** The user who changes it, as in {@link SaveEntryRequest}. */
  readonly userId: string;
  readonly meal: Meal;
}

/** An amount of a food in a logged saved meal. */
export interface NamedAmount extends Amount {
  readonly name: string;
}

/** The body of `GET /api/entries/<id>/foods`. The status is 404 when it is not a saved meal. */
export interface EntryFoodsResponse {
  readonly entry: Entry;
  /** The foods in the amount that was logged, as they were then. */
  readonly foods: readonly SavedMealFood[];
}

/**
 * The body of `PUT /api/entries/<id>/foods`, which is answered with the {@link Entry}.
 *
 * It changes the amounts of the foods in a logged saved meal, and nothing else: not the saved meal,
 * and no other entry. The entry keeps its own amount. The status is 412 when the entry was changed
 * elsewhere.
 */
export interface ChangeEntryFoodsRequest {
  /** The user who changes it, as in {@link SaveEntryRequest}. */
  readonly userId: string;
  /** The foods that were edited, all of them as they were read. */
  readonly basedOn: readonly NamedAmount[];
  /** The new amount of each, or `null` to leave the food out. At least one stays. */
  readonly amounts: readonly (Amount | null)[];
  /**
   * The `amounts` of earlier requests without an answer, which can be stored already. At most
   * `MAX_SAVE_ATTEMPTS`.
   */
  readonly attempts: readonly (readonly (Amount | null)[])[];
}

/**
 * The body of `POST /api/entries/<id>/restore`, which is answered with the {@link Entry}.
 *
 * It brings back the entry that the user removed last, as it was.
 */
export interface RestoreEntryRequest {
  /** The user who restores it, as in {@link SaveEntryRequest}. */
  readonly userId: string;
}
