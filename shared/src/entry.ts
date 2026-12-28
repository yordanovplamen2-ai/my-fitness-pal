import type { Nutrients } from './food';
import type { Meal } from './meal';

/** How much of a food was eaten: grams, or a number of servings. */
export interface Amount {
  readonly amount: number;
  /** The name of the serving, or `null` for grams. */
  readonly serving: string | null;
}

/** Food logged to a meal, with the name and nutrients that the food had then. */
export interface Entry extends Amount {
  readonly id: string;
  readonly meal: Meal;
  readonly foodId: string | null;
  readonly name: string;
  readonly grams: number;
  /** In the whole amount, not rounded. */
  readonly nutrients: Nutrients;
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
 */
export interface SaveEntryRequest extends Amount {
  /** The user who logs it. Another one can have signed in since, in another tab. */
  readonly userId: string;
  /** A date in the user's time zone, as `YYYY-MM-DD`. */
  readonly day: string;
  readonly meal: Meal;
  readonly foodId: string;
}
