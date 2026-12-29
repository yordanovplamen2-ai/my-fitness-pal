import type { ConsentRequest } from '@calorie-tracker/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { Hono, type MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { deleteSessionCookie, requireSameUser, type UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { foods, users } from '../db/schema';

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

  // Tables with user data reference the user with `onDelete: 'cascade'`, so this removes everything
  // but the shared foods, which stay without an owner.
  app.delete('/account', async (c) => {
    requireSameUser(c, c.req.query('userId'));
    // A tab that still shows the consent step did not say that the diary is deleted, too.
    if (c.req.query('consented') === 'false' && c.var.user.consentedAt) {
      throw new HTTPException(409, { message: 'Consent was given meanwhile' });
    }
    const userId = c.var.user.id;
    await db.transaction(async (transaction) => {
      // Waits for a save of a food, which could share it after the shared ones were kept.
      await transaction
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for('update');
      await transaction
        .update(foods)
        .set({ ownerId: null })
        .where(and(eq(foods.ownerId, userId), eq(foods.isShared, true)));
      await transaction.delete(users).where(eq(users.id, userId));
    });
    deleteSessionCookie(c);
    return c.body(null, 204);
  });

  return app;
}

/** Refuses requests of users who have not agreed to their health data being stored. */
export const requireConsent: MiddlewareHandler<UserEnv> = (c, next) => {
  if (!c.var.user.consentedAt) {
    throw new HTTPException(403, { message: 'Give consent first' });
  }
  return next();
};
