import type { SaveSettingsRequest } from '@calorie-tracker/shared';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { requireSameUser, type UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { users } from '../db/schema';

/**
 * Builds the endpoint that changes the user's settings. It needs a session and consent.
 *
 * `GET /api/session` returns the settings, so that the app knows them from the start.
 *
 * @param db - The database.
 * @returns The endpoint, relative to `/api`.
 */
export function createSettingsRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.put('/settings', async (c) => {
    const body = await c.req.json<Partial<SaveSettingsRequest> | null>().catch(() => null);
    const { userId, preselectMeal } = body ?? {};
    if (typeof preselectMeal !== 'boolean') {
      throw new HTTPException(400, { message: 'preselectMeal must be true or false' });
    }
    requireSameUser(c, userId);
    await db.update(users).set({ preselectMeal }).where(eq(users.id, c.var.user.id));
    return c.body(null, 204);
  });

  return app;
}
