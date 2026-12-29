import {
  type AnswerGoalOfferRequest,
  type CalculatedBefore,
  canBeToday,
  findGoalOffer,
  firstTrendDay,
  type GoalOffer,
  type GoalOfferResponse,
  type Goals,
  isCalorieGoal,
  isDay,
  isMacroGoal,
  isOfferDismissed,
  isSameGoals,
  isWeight,
  type ShownOffer,
  toShownOffer,
} from '@calorie-tracker/shared';
import { and, desc, eq, gte } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { requireSameUser, type UserEnv } from '../auth/auth';
import type { Database } from '../db/database';
import { goals, profiles, weights } from '../db/schema';
import { lockGoals, storeGoals } from './goals';

/** The latest calculated goals, with what an offer to replace them depends on. */
interface Stored {
  readonly before: CalculatedBefore;
  /** The trend in the offer that the user dismissed last, or `null` without one. */
  readonly dismissedWeight: number | null;
  /** The offer, also when the user dismissed it. */
  readonly offer: GoalOffer | null;
}

/**
 * Builds the endpoints for the offer to recalculate goals after the weight has changed. They need a
 * session and consent.
 *
 * Weights are only in bodies, because addresses can end up in logs.
 *
 * @param db - The database.
 * @returns The endpoints, relative to `/api`.
 */
export function createGoalOfferRoutes(db: Database) {
  const app = new Hono<UserEnv>();

  app.get('/goal-offer', async (c) => {
    const day = readToday(c.req.query('day'));
    const userId = c.var.user.id;
    const stored = await read(db, userId, day);
    const isOffered = stored?.offer && !isOfferDismissed(stored.offer, stored.dismissedWeight);
    return c.json<GoalOfferResponse>({ userId, offer: isOffered ? stored.offer : null });
  });

  app.put('/goal-offer', async (c) => {
    const body = await c.req.json<Partial<AnswerGoalOfferRequest> | null>().catch(() => null);
    const day = readToday(body?.day);
    const accepted = body?.accepted;
    const shown = readShown(body?.shown);
    if (typeof accepted !== 'boolean' || (accepted && !shown.goals)) {
      throw new HTTPException(400, { message: 'The answer to the offer is not valid' });
    }
    requireSameUser(c, body?.userId);
    const userId = c.var.user.id;
    await db.transaction(async (transaction) => {
      await lockGoals(transaction, userId);
      const stored = await read(transaction, userId, day);
      if (!stored) {
        throw offerChanged();
      }
      if (isAnswered(stored, shown, accepted)) {
        return;
      }
      if (!stored.offer || !isSameOffer(toShownOffer(stored.offer), shown)) {
        throw offerChanged();
      }
      if (accepted && shown.goals) {
        // Also after a dismissal on another device, because the user agrees now.
        const values = { ...shown.goals, calculationWeight: shown.weight };
        await storeGoals(transaction, userId, day, values);
      } else {
        await transaction
          .update(goals)
          .set({ dismissedOfferWeight: shown.weight })
          .where(and(eq(goals.userId, userId), eq(goals.startsOn, stored.before.startsOn)));
      }
    });
    return c.body(null, 204);
  });

  return app;
}

async function read(
  db: Pick<Database, 'select'>,
  userId: string,
  today: string,
): Promise<Stored | null> {
  const [found] = await db
    .select({
      goals: {
        calories: goals.calories,
        protein: goals.protein,
        carbs: goals.carbs,
        fat: goals.fat,
      },
      startsOn: goals.startsOn,
      calculationWeight: goals.calculationWeight,
      dismissedWeight: goals.dismissedOfferWeight,
      profile: {
        sex: profiles.sex,
        age: profiles.age,
        height: profiles.height,
        activity: profiles.activity,
        aim: profiles.aim,
        pace: profiles.pace,
      },
      answeredOn: profiles.answeredOn,
    })
    .from(goals)
    .innerJoin(profiles, eq(profiles.userId, goals.userId))
    .where(eq(goals.userId, userId))
    .orderBy(desc(goals.startsOn))
    .limit(1);
  if (!found || found.calculationWeight === null) {
    return null;
  }
  const { dismissedWeight, calculationWeight, ...rest } = found;
  const before = { ...rest, calculationWeight };
  const logged = await db
    .select({ day: weights.day, kilograms: weights.kilograms })
    .from(weights)
    // The same weights as under Progress, which shows the same trend.
    .where(and(eq(weights.userId, userId), gte(weights.day, firstTrendDay(today))))
    .orderBy(weights.day);
  return { before, dismissedWeight, offer: findGoalOffer(before, logged, today) };
}

/** Checks that the same answer was stored before, such as by a double tap. */
function isAnswered({ before, dismissedWeight }: Stored, shown: ShownOffer, accepted: boolean) {
  return accepted
    ? before.calculationWeight === shown.weight && isSameGoals(before.goals, shown.goals)
    : dismissedWeight === shown.weight &&
        before.calculationWeight === shown.calculationWeight &&
        isSameGoals(before.goals, shown.current);
}

function isSameOffer(a: ShownOffer, b: ShownOffer): boolean {
  return (
    a.weight === b.weight &&
    a.calculationWeight === b.calculationWeight &&
    isSameGoals(a.current, b.current) &&
    isSameGoals(a.goals, b.goals)
  );
}

function readToday(value: unknown): string {
  if (!isDay(value) || !canBeToday(value, new Date())) {
    throw new HTTPException(400, { message: 'The day must be today' });
  }
  return value;
}

function readShown(value: Partial<ShownOffer> | null | undefined): ShownOffer {
  const { weight, calculationWeight, current, goals: offered } = value ?? {};
  if (
    !isWeight(weight) ||
    !isWeight(calculationWeight) ||
    !isGoals(current) ||
    !(offered === null || isGoals(offered))
  ) {
    throw new HTTPException(400, { message: 'The offer is not valid' });
  }
  return { weight, calculationWeight, current, goals: offered && pickGoals(offered) };
}

function isGoals(value: Partial<Goals> | null | undefined): value is Goals {
  return (
    isCalorieGoal(value?.calories) &&
    isMacroGoal(value.protein) &&
    isMacroGoal(value.carbs) &&
    isMacroGoal(value.fat)
  );
}

/** Leaves out anything else that was sent, because these are stored. */
function pickGoals({ calories, protein, carbs, fat }: Goals): Goals {
  return { calories, protein, carbs, fat };
}

function offerChanged(): HTTPException {
  return new HTTPException(412, { message: 'The goals or weights were changed meanwhile' });
}
