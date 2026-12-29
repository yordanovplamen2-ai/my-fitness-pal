import { createHash } from 'node:crypto';
import type { Language } from '@calorie-tracker/shared';
import { and, eq, gt, lt, or } from 'drizzle-orm';
import type { Database } from '../db/database';
import { sessions, users } from '../db/schema';
import type { GoogleAccount } from './google';
import { randomToken } from './token';

/** How long a user stays signed in. */
export const SESSION_SECONDS = 90 * 24 * 60 * 60;

export interface User {
  readonly id: string;
  readonly email: string;
  readonly consentedAt: Date | null;
  readonly preselectMeal: boolean;
  readonly language: Language | null;
}

/**
 * Starts a session, and creates the user at the first sign-in.
 *
 * @param db - The database.
 * @param account - The Google account that signed in.
 * @param previousToken - The token of the browser's earlier session, which ends.
 * @returns The token of the new session.
 */
export async function startSession(
  db: Database,
  account: GoogleAccount,
  previousToken: string | undefined,
): Promise<string> {
  const [user] = await db
    .insert(users)
    .values(account)
    .onConflictDoUpdate({ target: users.googleId, set: { email: account.email } })
    .returning({ id: users.id });
  await db
    .delete(sessions)
    .where(
      or(
        lt(sessions.expiresAt, new Date()),
        previousToken ? eq(sessions.tokenHash, hash(previousToken)) : undefined,
      ),
    );
  const token = randomToken();
  await db.insert(sessions).values({
    tokenHash: hash(token),
    userId: user.id,
    expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000),
  });
  return token;
}

/**
 * Finds the user of a session.
 *
 * @param db - The database.
 * @param token - The session's token.
 * @returns The user, or `undefined` when the session does not exist or has expired.
 */
export async function findUser(db: Database, token: string): Promise<User | undefined> {
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      consentedAt: users.consentedAt,
      preselectMeal: users.preselectMeal,
      language: users.language,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hash(token)), gt(sessions.expiresAt, new Date())));
  return user;
}

/**
 * Ends a session.
 *
 * @param db - The database.
 * @param token - The session's token.
 */
export async function endSession(db: Database, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hash(token)));
}

function hash(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}
