import {
  addDays,
  type AnswerGoalOfferRequest,
  calculateGoals,
  type GoalOffer,
  type GoalOfferResponse,
  toShownOffer,
  type WizardAnswers,
} from '@calorie-tracker/shared';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { goals, profiles, users, weights } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import { createBrowser } from './browser';
import { createStart, type User } from './food-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const fake = createFakeGoogle();
const app = createApp(db, readSite({ SITE_OPEN: 'true' }), fake.google);
const start = createStart(app, fake);
const FIRST_DAY = '2026-12-01';
const TODAY = '2026-12-28';
const ANSWERS: WizardAnswers = {
  sex: 'male',
  age: 30,
  height: 180,
  activity: 'moderate',
  aim: 'lose',
  pace: 20,
  weight: 84,
};
const goalsAt = (weight: number) => calculateGoals({ ...ANSWERS, weight }).goals;

function setDay(day: string): void {
  // Only the date, because the database connection needs real timers.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${day}T12:00:00Z`) });
}

async function saveGoals(user: User, day: string, answers?: WizardAnswers, changes: object = {}) {
  const suggested = answers ? calculateGoals(answers).goals : goalsAt(84);
  const body = { userId: user.userId, day, ...suggested, answers, ...changes };
  expect((await user.send('PUT', '/api/goals', body)).status).toBe(204);
}

/** Makes a weight the trend, and removes the ones before. */
async function setTrend(user: User, kilograms: number, today = TODAY): Promise<void> {
  await db.delete(weights).where(eq(weights.userId, user.userId));
  const days = [addDays(today, -1), today];
  await db.insert(weights).values(days.map((day) => ({ userId: user.userId, day, kilograms })));
}

/** Signs in a user who calculated goals with 84 kg on the first day. */
async function startWithGoals(name = 'ana', trend = 80): Promise<User> {
  setDay(FIRST_DAY);
  const user = await start(name);
  await saveGoals(user, FIRST_DAY, ANSWERS);
  setDay(TODAY);
  await setTrend(user, trend);
  return user;
}

async function read(user: User, day = TODAY): Promise<GoalOffer | null> {
  const response = await user.send('GET', `/api/goal-offer?day=${day}`);
  expect(response.status).toBe(200);
  const { userId, offer } = (await response.json()) as GoalOfferResponse;
  expect(userId).toBe(user.userId);
  return offer;
}

async function readOffer(user: User): Promise<GoalOffer> {
  const offer = await read(user);
  if (!offer) {
    throw new Error('There is no offer');
  }
  return offer;
}

async function answer(
  user: User,
  offer: GoalOffer,
  accepted: boolean,
  changes: Partial<AnswerGoalOfferRequest> = {},
): Promise<number> {
  const body = { userId: user.userId, day: TODAY, accepted, shown: toShownOffer(offer) };
  return (await user.send('PUT', '/api/goal-offer', { ...body, ...changes })).status;
}

const readRows = (user: User) =>
  db.select().from(goals).where(eq(goals.userId, user.userId)).orderBy(goals.startsOn);

beforeEach(async () => {
  await db.delete(users);
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await db.delete(users);
  await db.$client.end();
});

describe('the offer to recalculate goals', () => {
  it.each([
    [81.1, false],
    [81, true],
    [86.9, false],
    [87, true],
  ])('should be there at a trend of %s kg after 84 kg: %s', async (trend, expected) => {
    expect((await read(await startWithGoals('ana', trend))) !== null).toBe(expected);
  });

  it('should have the current and the new goals, and change nothing by itself', async () => {
    const user = await startWithGoals();

    expect(await read(user)).toEqual({
      weight: 80,
      calculationWeight: 84,
      current: goalsAt(84),
      isChanged: false,
      aim: 'lose',
      calculated: calculateGoals({ ...ANSWERS, weight: 80 }),
    });
    expect(await readRows(user)).toMatchObject([{ startsOn: FIRST_DAY, ...goalsAt(84) }]);
  });

  it('should not be there without goals, or for goals by hand', async () => {
    setDay(TODAY);
    const user = await start('ana');
    await setTrend(user, 80);
    expect(await read(user)).toBeNull();

    await saveGoals(user, TODAY);
    expect(await read(user)).toBeNull();
  });

  it('should go when goals by hand replace the calculated ones', async () => {
    const user = await startWithGoals();
    await saveGoals(user, TODAY, undefined, { calories: 1900 });

    expect(await read(user)).toBeNull();
  });

  it('should say when the user had changed the result', async () => {
    const user = await startWithGoals();
    await db.update(goals).set({ calories: 2500 });

    expect(await read(user)).toMatchObject({ isChanged: true, current: { calories: 2500 } });
  });

  it.each(['2026-12-26', '2026-12-30', 'today', ''])('should refuse the day "%s"', async (day) => {
    const user = await startWithGoals();
    const offer = await readOffer(user);

    expect((await user.send('GET', `/api/goal-offer?day=${day}`)).status).toBe(400);
    expect(await answer(user, offer, true, { day })).toBe(400);
  });
});

describe('accepting the offer', () => {
  it('should apply the new goals from today, and keep those of earlier days', async () => {
    const user = await startWithGoals();
    expect(await answer(user, await readOffer(user), true)).toBe(204);

    expect(await readRows(user)).toMatchObject([
      { startsOn: FIRST_DAY, ...goalsAt(84), calculationWeight: 84 },
      { startsOn: TODAY, ...goalsAt(80), calculationWeight: 80 },
    ]);
    expect(await db.select().from(profiles)).toMatchObject([{ answeredOn: FIRST_DAY, age: 30 }]);
    expect(await read(user)).toBeNull();
  });

  it('should make the next offer 3 kg from the new weight', async () => {
    const user = await startWithGoals();
    await answer(user, await readOffer(user), true);

    await setTrend(user, 77.1);
    expect(await read(user)).toBeNull();
    await setTrend(user, 77);
    expect(await read(user)).toMatchObject({ calculationWeight: 80, isChanged: false });
  });

  it('should not make the trend the weight that the goal wizard starts with', async () => {
    const user = await startWithGoals();
    await db.delete(weights);
    const logged = { userId: user.userId, kilograms: 80 };
    const days = ['2026-12-20', '2026-12-27'];
    await db.insert(weights).values([
      { ...logged, day: days[0], kilograms: 82 },
      { ...logged, day: days[1] },
    ]);
    const offer = await readOffer(user);
    expect(offer.weight).toBe(81);
    await answer(user, offer, true);

    const response = await user.send('GET', '/api/goal-wizard');
    expect(await response.json()).toMatchObject({ weight: { day: days[1], kilograms: 80 } });
  });

  it('should save once when sent twice, at the same moment or later', async () => {
    const user = await startWithGoals();
    const offer = await readOffer(user);

    const twice = [1, 2].map(() => answer(user, offer, true));
    expect(await Promise.all(twice)).toEqual([204, 204]);
    expect(await answer(user, offer, true)).toBe(204);

    expect(await readRows(user)).toHaveLength(2);
  });

  it('should not replace goals that were saved meanwhile, also not with a repeated request', async () => {
    const user = await startWithGoals();
    const offer = await readOffer(user);
    await saveGoals(user, TODAY, undefined, { calories: 1900 });
    expect(await answer(user, offer, true)).toBe(412);
    expect(await readRows(user)).toMatchObject([{}, { calories: 1900, calculationWeight: null }]);

    await saveGoals(user, TODAY, ANSWERS);
    const next = await readOffer(user);
    expect(await answer(user, next, true)).toBe(204);
    await saveGoals(user, TODAY, undefined, { calories: 1900 });
    expect(await answer(user, next, true)).toBe(412);
    expect(await readRows(user)).toMatchObject([{}, { calories: 1900, calculationWeight: null }]);
  });

  it('should not lose goals by hand that are saved at the same moment', async () => {
    const user = await startWithGoals();
    const offer = await readOffer(user);

    await Promise.all([
      answer(user, offer, true),
      saveGoals(user, TODAY, undefined, { calories: 1900 }),
    ]);

    // They win in either order, because they don't depend on what was stored.
    expect(await readRows(user)).toMatchObject([{}, { calories: 1900, calculationWeight: null }]);
  });

  it('should not save when the trend has changed meanwhile', async () => {
    const user = await startWithGoals();
    const offer = await readOffer(user);
    await setTrend(user, 79);

    expect(await answer(user, offer, true)).toBe(412);
    expect(await readRows(user)).toHaveLength(1);
  });

  it('should save after a dismissal on another device', async () => {
    const user = await startWithGoals();
    const offer = await readOffer(user);
    await answer(user, offer, false);

    expect(await answer(user, offer, true)).toBe(204);
    expect(await readRows(user)).toMatchObject([{}, { ...goalsAt(80) }]);
  });

  it('should save only goals that were offered', async () => {
    const user = await startWithGoals();
    const offer = await readOffer(user);
    const shown = toShownOffer(offer);

    expect(
      await answer(user, offer, true, { shown: { ...shown, goals: { ...goalsAt(80), fat: 1 } } }),
    ).toBe(412);
    expect(await answer(user, offer, true, { shown: { ...shown, goals: null } })).toBe(400);
    expect(await readRows(user)).toHaveLength(1);
  });

  it.each([
    [null],
    [{}],
    [{ weight: '80' }],
    [{ calculationWeight: null }],
    [{ current: null }],
    [{ goals: undefined }],
    [{ goals: { calories: 1 } }],
  ])('should refuse the offer with %j', async (wrong) => {
    const user = await startWithGoals();
    const offer = await readOffer(user);
    const shown = wrong && Object.keys(wrong).length > 0 && { ...toShownOffer(offer), ...wrong };

    const body = { userId: user.userId, day: TODAY, accepted: true, shown: shown || wrong };
    expect((await user.send('PUT', '/api/goal-offer', body)).status).toBe(400);
  });
});

describe('dismissing the offer', () => {
  it('should hide it until the trend moves another 3 kg', async () => {
    const user = await startWithGoals();
    expect(await answer(user, await readOffer(user), false)).toBe(204);
    expect(await read(user)).toBeNull();

    await setTrend(user, 77.1);
    expect(await read(user)).toBeNull();
    await setTrend(user, 77);
    expect(await read(user)).toMatchObject({ weight: 77, calculationWeight: 84 });
    expect(await readRows(user)).toMatchObject([{ ...goalsAt(84), calculationWeight: 84 }]);
  });

  it('should end with new goals, also on the same day', async () => {
    const user = await startWithGoals();
    await saveGoals(user, TODAY, { ...ANSWERS, weight: 85 });
    await answer(user, await readOffer(user), false);
    expect(await read(user)).toBeNull();

    await saveGoals(user, TODAY, { ...ANSWERS, weight: 83 });
    expect(await read(user)).toMatchObject({ weight: 80, calculationWeight: 83 });
  });

  it('should not hide a newer offer', async () => {
    const user = await startWithGoals();
    const offer = await readOffer(user);
    await setTrend(user, 77);
    expect(await answer(user, offer, false)).toBe(412);
    expect(await read(user)).toMatchObject({ weight: 77 });

    await setTrend(user, 80);
    expect(await answer(user, offer, false)).toBe(204);
    await setTrend(user, 77);
    // Such as a request that was repeated late.
    expect(await answer(user, offer, false)).toBe(204);
    expect(await read(user)).toMatchObject({ weight: 77 });
  });

  it('should not hide the offer for goals that were saved meanwhile', async () => {
    const user = await startWithGoals();
    const offer = await readOffer(user);
    await saveGoals(user, TODAY, { ...ANSWERS, weight: 83 });

    expect(await answer(user, offer, false)).toBe(412);
    expect(await read(user)).toMatchObject({ calculationWeight: 83 });
  });
});

describe('an offer whose answers do not fit anymore', () => {
  it('should have no goals, and can only be dismissed', async () => {
    const user = await startWithGoals();
    await db.update(profiles).set({ height: 200 });
    await setTrend(user, 73.9);
    const offer = await readOffer(user);
    expect(offer).toMatchObject({ weight: 73.9, calculated: null });

    expect(await answer(user, offer, true)).toBe(400);
    expect(await answer(user, offer, false)).toBe(204);
    expect(await read(user)).toBeNull();
  });
});

describe("another user's offer", () => {
  it('should not be read or answered', async () => {
    const ana = await startWithGoals('ana');
    const boris = await startWithGoals('boris', 84);
    const offer = await readOffer(ana);
    expect(await read(boris)).toBeNull();

    expect(await answer(boris, offer, true, { userId: ana.userId })).toBe(409);
    expect(await answer(boris, offer, true)).toBe(412);
    expect(await answer(boris, offer, false)).toBe(412);

    await setTrend(boris, 80);
    expect(await answer(boris, await readOffer(boris), false)).toBe(204);
    expect(await read(ana)).toEqual(offer);
  });

  it('should not be read or answered without consent or a session', async () => {
    const offer = await readOffer(await startWithGoals('ana'));
    const user = await start('boris', false);
    expect((await user.send('GET', `/api/goal-offer?day=${TODAY}`)).status).toBe(403);
    expect(await answer(user, offer, true)).toBe(403);

    const response = await createBrowser(app).request(`/api/goal-offer?day=${TODAY}`);
    expect(response.status).toBe(401);
  });
});
