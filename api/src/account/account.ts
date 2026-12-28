import type { ConsentRequest } from '@calorie-tracker/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { deleteSessionCookie, type UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { users } from '../db/schema';

/**
 * Builds the endpoints for giving consent and removing the account. They need a session, but no consent.
 *
 * @param db - The database.
 * @returns The endpoints, relative to `/api`.
 */
export function createAccountRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.post('/consent', async (c) => {
    const body = await c.req.json<Partial<ConsentRequest> | null>().catch(() => null);
    if (body?.storeHealthData !== true || body.atLeast14 !== true) {
      throw new HTTPException(400, { message: 'Both statements must be confirmed' });
    }
    requireSameUser(c, body.userId);
    await db
      .update(users)
      .set({ consentedAt: new Date() })
      .where(and(eq(users.id, c.var.user.id), isNull(users.consentedAt)));
    return c.body(null, 204);
  });

  // Tables with user data reference the user with `onDelete: 'cascade'`, so this removes everything.
  app.delete('/account', async (c) => {
    requireSameUser(c, c.req.query('userId'));
    await db.delete(users).where(eq(users.id, c.var.user.id));
    deleteSessionCookie(c);
    return c.body(null, 204);
  });

  return app;
}

/**
 * Refuses a request from a tab that still shows another user, who signed in earlier.
 *
 * @param c - The request.
 * @param userId - The user that the tab shows.
 * @throws HTTPException when it is not the signed-in user.
 */
export function requireSameUser(c: Context<UserEnv>, userId: string | undefined): void {
  if (userId !== c.var.user.id) {
    throw new HTTPException(409, { message: 'Another user is signed in' });
  }
}

/** Refuses requests of users who have not agreed to their health data being stored. */
export const requireConsent: MiddlewareHandler<UserEnv> = (c, next) => {
  if (!c.var.user.consentedAt) {
    throw new HTTPException(403, { message: 'Give consent first' });
  }
  return next();
};
