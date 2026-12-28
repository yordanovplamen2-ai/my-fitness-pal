/**
 * The body of `GET /api/session`.
 */
export interface SessionResponse {
  /** The email of the signed-in user. */
  readonly email: string;
}

/** Why a sign-in did not work. The API passes it to the app as `/?signIn=<problem>`. */
export type SignInProblem = 'cancelled' | 'failed' | 'unavailable';
