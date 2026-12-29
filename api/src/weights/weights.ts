import {
  canHaveWeight,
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
import { readDay } from '../read-request';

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
      .select({ targetWeight: users.targetWeight })
      .from(users)
      .where(eq(users.id, userId));
    const found = await db
      .select({ day: weights.day, kilograms: weights.kilograms })
      .from(weights)
      .where(and(eq(weights.userId, userId), gte(weights.day, from)))
      .orderBy(weights.day);
    return c.json<WeightsResponse>({
      userId,
      weights: found,
      targetWeight: user?.targetWeight ?? null,
    });
  });

  app.put('/weights/:day', async (c) => {
    const day = readDay(c.req.param('day'));
    const body = await c.req.json<Partial<SaveWeightRequest> | null>().catch(() => null);
    const kilograms = readWeight(body?.kilograms);
    const userId = c.var.user.id;
    const own = and(eq(weights.userId, userId), eq(weights.day, day));
    if (kilograms === null) {
      const shown = body && 'shown' in body ? body.shown : undefined;
      if (!isWeight(shown)) {
        throw weightOutOfRange();
      }
      requireSameUser(c, body?.userId);
      await db.delete(weights).where(and(own, eq(weights.kilograms, shown)));
      // Also succeeds when there was none, so that a repeated request does.
      if ((await db.$count(weights, own)) > 0) {
        throw weightChanged();
      }
      return c.body(null, 204);
    }
    if (!canHaveWeight(day, new Date())) {
      throw new HTTPException(400, { message: 'The day must be today or in the last 3 months' });
    }
    requireSameUser(c, body?.userId);
    const added = db.insert(weights).values({ userId, day, kilograms });
    if (body && 'onlyIfMissing' in body && body.onlyIfMissing === true) {
      await added.onConflictDoNothing();
      // Also succeeds when it is already back, so that a repeated request does.
      if ((await db.$count(weights, and(own, eq(weights.kilograms, kilograms)))) === 0) {
        throw weightChanged();
      }
      return c.body(null, 204);
    }
    await added.onConflictDoUpdate({ target: [weights.userId, weights.day], set: { kilograms } });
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

/** Reads a weight, or `null` for removing it. */
function readWeight(value: unknown): number | null {
  if (value !== null && !isWeight(value)) {
    throw weightOutOfRange();
  }
  return value;
}

function weightChanged(): HTTPException {
  return new HTTPException(412, { message: 'The weight was changed meanwhile' });
}

function weightOutOfRange(): HTTPException {
  return new HTTPException(400, { message: 'The weight is out of range' });
}
