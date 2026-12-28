/**
 * The body of `GET /api/session`.
 */
export interface SessionResponse {
  /** The email of the signed-in user. */
  readonly email: string;
}

/** Why a sign-in did not work. The API passes it to the app as `/?signInProblem=<problem>`. */
export const SIGN_IN_PROBLEMS = ['cancelled', 'failed', 'unavailable'] as const;

export type SignInProblem = (typeof SIGN_IN_PROBLEMS)[number];
