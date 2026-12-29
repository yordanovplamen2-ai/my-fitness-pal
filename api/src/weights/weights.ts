import {
  canHaveWeight,
  isDay,
  isWeight,
  type SaveTargetWeightRequest,
  type SaveWeightRequest,
  type WeightsResponse,
} from '@calorie-tracker/shared';
import { and, eq, gte } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { requireSameUser, type UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { users, weights } from '../db/schema';

/**
 * Builds the endpoints for the user's weights and target weight. They need a session and consent.
 *
 * Weights are only in bodies, because addresses can end up in logs.
 *
 * @param db - The database.
 * @returns The endpoints, relative to `/api`.
 */
export function createWeightsRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.get('/weights', async (c) => {
    const from = readDay(c.req.query('from'));
    const userId = c.var.user.id;
    const [user] = await db
      .select({ target: users.targetWeight })
      .from(users)
      .where(eq(users.id, userId));
    const found = await db
      .select({ day: weights.day, kilograms: weights.kilograms })
      .from(weights)
      .where(and(eq(weights.userId, userId), gte(weights.day, from)))
      .orderBy(weights.day);
    return c.json<WeightsResponse>({ weights: found, target: user?.target ?? null });
  });

  app.put('/weights/:day', async (c) => {
    const day = readDay(c.req.param('day'));
    const body = await c.req.json<Partial<SaveWeightRequest> | null>().catch(() => null);
    const kilograms = readWeight(body?.kilograms);
    const userId = c.var.user.id;
    if (kilograms === null) {
      const shown = body && 'shown' in body ? body.shown : undefined;
      if (!isWeight(shown)) {
        throw weightOutOfRange();
      }
      requireSameUser(c, body?.userId);
      const own = and(eq(weights.userId, userId), eq(weights.day, day));
      await db.delete(weights).where(and(own, eq(weights.kilograms, shown)));
      // Also succeeds when there was none, so that a repeated request does.
      if ((await db.$count(weights, own)) > 0) {
        throw new HTTPException(412, { message: 'The weight was changed meanwhile' });
      }
      return c.body(null, 204);
    }
    if (!canHaveWeight(day, new Date())) {
      throw new HTTPException(400, { message: 'The day must be today or in the last 3 months' });
    }
    requireSameUser(c, body?.userId);
    await db
      .insert(weights)
      .values({ userId, day, kilograms })
      .onConflictDoUpdate({ target: [weights.userId, weights.day], set: { kilograms } });
    return c.body(null, 204);
  });

  app.put('/target-weight', async (c) => {
    const body = await c.req.json<Partial<SaveTargetWeightRequest> | null>().catch(() => null);
    const targetWeight = readWeight(body?.kilograms);
    requireSameUser(c, body?.userId);
    await db.update(users).set({ targetWeight }).where(eq(users.id, c.var.user.id));
    return c.body(null, 204);
  });

  return app;
}

function readDay(value: unknown): string {
  if (!isDay(value)) {
    throw new HTTPException(400, { message: 'The day must be a date as YYYY-MM-DD' });
  }
  return value;
}

/** Reads a weight, or `null` for removing it. */
function readWeight(value: unknown): number | null {
  if (value !== null && !isWeight(value)) {
    throw weightOutOfRange();
  }
  return value;
}

function weightOutOfRange(): HTTPException {
  return new HTTPException(400, { message: 'The weight is out of range' });
}
