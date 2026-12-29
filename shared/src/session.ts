import type { Settings } from './settings';

/**
 * The body of `GET /api/session`.
 */
export interface SessionResponse extends Settings {
  /** The ID of the signed-in user in our database. */
  readonly userId: string;
  /** The email of the signed-in user. */
  readonly email: string;
  /** Whether the user agreed to their health data being stored. Without it, the API refuses to. */
  readonly consented: boolean;
}

/**
 * Why a sign-in did not work, or is needed again. The app reads it from the address, as in
 * `/?signInProblem=<problem>`.
 */
export const SIGN_IN_PROBLEMS = [
  'cancelled',
  'failed',
  'unavailable',
  'underAge',
  'ended',
] as const;

export type SignInProblem = (typeof SIGN_IN_PROBLEMS)[number];
