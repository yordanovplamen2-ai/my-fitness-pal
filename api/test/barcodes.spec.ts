import { randomUUID } from 'node:crypto';
import type { MyFood } from '@calorie-tracker/shared';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { foods, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { loadGenericFoods } from '../src/foods/load-generic-foods';
import { readSite } from '../src/site';
import {
  add,
  MEKITSA,
  createStart,
  DAY,
  edit,
  findByBarcode,
  list,
  log,
  remove,
  save,
  search,
  type User,
} from './food-users';

const db = openDatabase(requireEnv('DATABASE_URL'));
const google = createFakeGoogle();
const start = createStart(createApp(db, readSite({ SITE_OPEN: 'true' }), google.google), google);
const BARCODE = '3800123456787';
const SHOP_BARCODE = '20123451';

async function removeFoods(): Promise<void> {
  await db.delete(users);
  await db.delete(foods).where(eq(foods.isShared, true));
}

function deleteAccount(user: User) {
  return user.send('DELETE', `/api/account?userId=${user.userId}`);
}

beforeEach(async () => {
  await removeFoods();
  // Only the date, because the database connection needs real timers.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${DAY}T12:00:00Z`) });
});

afterEach(() => vi.useRealTimers());

afterAll(async () => {
  await removeFoods();
  await db.$client.end();
});

describe('finding a barcode', () => {
  it('should find the shared product of another user, who is not named, to log it', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const food = await add(ana, { barcode: BARCODE, shared: true });

    expect(food.barcode).toBe(BARCODE);
    expect(await findByBarcode(boris, BARCODE)).toEqual({
      id: food.id,
      addedBy: 'other',
      barcode: BARCODE,
      fromOpenFoodFacts: false,
      nameBg: null,
      ...MEKITSA,
    });
    expect((await log(boris, food.id)).status).toBe(200);
  });

  it('should find nothing for a barcode that nobody added', async () => {
    const ana = await start('ana');
    await add(ana);

    expect(await findByBarcode(ana, BARCODE)).toBeNull();
  });

  it('should find UPC-E, UPC-A and EAN-13 of one product, whichever was saved', async () => {
    const forms = ['04252614', '042100005264', '0042100005264'];
    const boris = await start('boris');
    for (const [index, saved] of forms.entries()) {
      const owner = await start(`owner-${index}`);
      const { id, barcode } = await add(owner, { barcode: saved, shared: true });

      expect(barcode).toBe('0042100005264');
      for (const form of forms) {
        expect((await findByBarcode(boris, form))?.id).toBe(id);
      }
      await remove(owner, id);
    }
  });

  it.each([undefined, null, 3800123456787, '', 'abc', '3800123456788', '380012345678'])(
    'should refuse %j',
    async (barcode) => {
      const ana = await start('ana');

      expect((await ana.send('POST', '/api/foods/find-barcode', { barcode })).status).toBe(400);
    },
  );

  it.each(['3800123456788', 3800123456787, 'abc', ''])(
    'should not save a food with the barcode %j',
    async (barcode) => {
      const ana = await start('ana');

      expect((await save(ana, { barcode })).status).toBe(400);
      expect(await list(ana)).toEqual([]);
    },
  );

  it('should need consent', async () => {
    const ana = await start('ana', false);

    const response = await ana.send('POST', '/api/foods/find-barcode', { barcode: BARCODE });

    expect(response.status).toBe(403);
  });
});

describe('a private product', () => {
  it('should not be noticeable for others, whatever they do with its barcode', async () => {
    const [ana, boris, vera] = [await start('ana'), await start('boris'), await start('vera')];
    await add(ana, { name: 'Secret', barcode: BARCODE });

    expect(await findByBarcode(boris, BARCODE)).toBeNull();
    expect((await add(boris, { barcode: BARCODE })).barcode).toBe(BARCODE);
    expect((await add(vera, { barcode: BARCODE, shared: true })).shared).toBe(true);
    expect((await findByBarcode(ana, BARCODE))?.name).toBe('Secret');
  });

  it('should win over the shared one, for its owner only', async () => {
    const [ana, boris, vera] = [await start('ana'), await start('boris'), await start('vera')];
    const shared = await add(ana, { barcode: BARCODE, shared: true });
    const own = await add(boris, { barcode: BARCODE });

    expect(await findByBarcode(boris, BARCODE)).toMatchObject({ id: own.id, addedBy: 'me' });
    expect((await findByBarcode(vera, BARCODE))?.id).toBe(shared.id);
    expect((await findByBarcode(ana, BARCODE))?.id).toBe(shared.id);

    await remove(boris, own.id);
    expect((await findByBarcode(boris, BARCODE))?.id).toBe(shared.id);
  });
});

describe('a corrected copy', () => {
  it('should take over the barcode of its original', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const original = await add(ana, { barcode: BARCODE, shared: true });

    // As the previous version of the app sends it, and with another barcode.
    for (const barcode of [undefined, null, '96385074']) {
      const copy = await add(boris, { copyOf: original.id, barcode });

      expect(copy).toMatchObject({ copyOf: original.id, barcode: BARCODE, shared: false });
      expect(await findByBarcode(boris, BARCODE)).toMatchObject({ id: copy.id, addedBy: 'me' });
      expect((await findByBarcode(ana, BARCODE))?.id).toBe(original.id);
      await remove(boris, copy.id);
    }
  });

  it('should win over another private product of its owner', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const original = await add(ana, { barcode: BARCODE, shared: true });
    await add(boris, { barcode: BARCODE });
    const copy = await add(boris, { copyOf: original.id });
    await add(boris, { barcode: BARCODE });

    expect((await findByBarcode(boris, BARCODE))?.id).toBe(copy.id);
  });

  it('should keep the barcode when the original is gone, also before it was saved', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const original = await add(ana, { barcode: BARCODE, shared: true });
    const copy = await add(boris, { copyOf: original.id });
    await remove(ana, original.id);

    const late = await add(boris, { copyOf: original.id, barcode: BARCODE });

    expect(late).toMatchObject({ copyOf: null, barcode: BARCODE });
    expect(await list(boris)).toContainEqual({ ...copy, copyOf: null });
  });
});

describe('sharing a product', () => {
  it('should allow one per barcode, also when two users save at once', async () => {
    for (let round = 0; round < 10; round++) {
      const ids = [randomUUID(), randomUUID()];
      const pair = [await start(`ana-${round}`), await start(`boris-${round}`)];

      const responses = await Promise.all(
        pair.map((user, index) => save(user, { barcode: BARCODE, shared: true }, ids[index])),
      );

      expect(responses.map(({ status }) => status).sort()).toEqual([200, 423]);
      const loser = responses.findIndex(({ status }) => status === 423);
      const { error } = (await responses[loser].json()) as { error: string };
      expect(error).toBe('A product with this barcode is already shared');
      expect(await list(pair[loser])).toEqual([]);
      expect((await findByBarcode(pair[loser], BARCODE))?.id).toBe(ids[1 - loser]);
      // What they entered can still be saved for themselves.
      expect((await save(pair[loser], { barcode: BARCODE }, ids[loser])).status).toBe(200);
      expect((await findByBarcode(pair[loser], BARCODE))?.id).toBe(ids[loser]);
      await removeFoods();
    }
  });

  it('should refuse a private one later, and leave it as it was', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const own = await add(boris, { barcode: BARCODE });
    const shared = await add(ana, { barcode: BARCODE, shared: true });

    expect((await edit(boris, own, { shared: true, calories: 300 })).status).toBe(423);
    expect(await list(boris)).toEqual([own]);

    await edit(ana, shared, { shared: false });
    expect((await edit(boris, own, { shared: true })).status).toBe(200);
    expect((await findByBarcode(await start('vera'), BARCODE))?.id).toBe(own.id);
  });

  it('should still be refused after the owner of the shared one deleted their account', async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const shared = await add(ana, { barcode: BARCODE, shared: true });
    await add(ana, { barcode: '96385074' });
    await deleteAccount(ana);

    expect(await findByBarcode(boris, BARCODE)).toMatchObject({ id: shared.id, addedBy: 'other' });
    expect(await findByBarcode(boris, '96385074')).toBeNull();
    expect((await save(boris, { barcode: BARCODE, shared: true })).status).toBe(423);
    expect((await add(boris, { copyOf: shared.id })).barcode).toBe(BARCODE);
  });

  it("should be refused with a shop's own barcode, which is only for the user", async () => {
    const [ana, boris] = [await start('ana'), await start('boris')];
    const own = await add(ana, { barcode: SHOP_BARCODE });

    expect((await save(ana, { barcode: SHOP_BARCODE, shared: true })).status).toBe(400);
    expect((await edit(ana, own, { shared: true })).status).toBe(400);
    expect((await findByBarcode(ana, SHOP_BARCODE))?.id).toBe(own.id);
    expect(await findByBarcode(boris, SHOP_BARCODE)).toBeNull();
  });

  it('should have no limit for foods without a barcode', async () => {
    const ana = await start('ana');

    await add(ana, { shared: true });
    await add(ana, { shared: true });

    expect((await search(ana, 'mekitsa')).map(({ barcode }) => barcode)).toEqual([null, null]);
  });
});

describe('the barcode of a food', () => {
  it('should stay when the food is changed, also by the previous version of the app', async () => {
    const ana = await start('ana');
    const food = await add(ana, { barcode: BARCODE, shared: true });

    for (const barcode of [undefined, null, '96385074']) {
      const [current] = await list(ana);
      expect((await edit(ana, current, { barcode, calories: 300 })).status).toBe(200);
    }

    expect(await list(ana)).toMatchObject([{ id: food.id, barcode: BARCODE, calories: 300 }]);
  });

  it('should be saved once when the answer was lost and the food is sent again', async () => {
    const ana = await start('ana');
    const [id, revision] = [randomUUID(), randomUUID()];
    const product = { barcode: BARCODE, shared: true, revision };

    const answers = await Promise.all([1, 2].map(() => save(ana, product, id)));
    answers.push(await save(ana, { ...product, revision: randomUUID(), attempts: [revision] }, id));

    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200]);
    const foodsOfAna: readonly MyFood[] = await list(ana);
    expect(foodsOfAna.map(({ barcode }) => barcode)).toEqual([BARCODE]);
  });

  it('should stay when the generic foods are loaded again', async () => {
    const ana = await start('ana');
    await add(ana, { barcode: BARCODE, shared: true });
    await deleteAccount(ana);

    await loadGenericFoods(db);

    expect(await findByBarcode(await start('boris'), BARCODE)).not.toBeNull();
  });

  it('should be refused by the database in any other form', async () => {
    for (const barcode of ['042100005264', '3800123456787 ', 'abcdefgh']) {
      await expect(
        db.insert(foods).values({ ...MEKITSA, barcode, isShared: true }),
      ).rejects.toThrow();
    }
  });
});
