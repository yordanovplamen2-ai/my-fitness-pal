import type { Meal } from './meal';

/** How many entries one copy can add. */
export const MAX_COPIED_ENTRIES = 200;

/** A meal or a whole day of the diary. */
export interface DiaryPart {
  /** A date in the user's time zone, as `YYYY-MM-DD`. */
  readonly day: string;
  /** The meal, or `null` for the whole day. */
  readonly meal: Meal | null;
}

/**
 * The body of `PUT /api/copies/<id>`, which copies a meal to a meal, or a day to a day.
 *
 * It adds to what is already there, and answers with 404 when there is nothing to copy and with 422
 * above {@link MAX_COPIED_ENTRIES}. The app chooses the ID, a new one for each copy. A repeated
 * request adds nothing, and one with another `from` or `to` replaces the copy. `DELETE` on the same
 * address undoes it.
 */
export interface CopyRequest {
  /** The user who copies. Another one can have signed in since, in another tab. */
  readonly userId: string;
  readonly from: DiaryPart;
  readonly to: DiaryPart;
}
