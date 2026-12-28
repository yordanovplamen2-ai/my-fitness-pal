/**
 * The body of every API error.
 */
export interface ErrorResponse {
  /** What went wrong, in English, for developers. */
  readonly error: string;
}
