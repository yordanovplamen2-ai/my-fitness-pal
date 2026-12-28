/**
 * The body of `POST /api/consent`. The API refuses anything but `true` for the two statements.
 */
export interface ConsentRequest {
  /** The user who was asked. Another one can have signed in since, in another tab. */
  readonly userId: string;
  /** The user agrees to their diet and weight data being stored. */
  readonly storeHealthData: true;
  /** The user confirms that they are at least 14. */
  readonly atLeast14: true;
}
