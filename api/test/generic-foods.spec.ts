import { textLanguage } from '@calorie-tracker/shared';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import type { GenericFood } from '../foods/generic-food';
import { openDatabase } from '../src/db/database';
import { foods } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { loadGenericFoods, readGenericFoods } from '../src/foods/load-generic-foods';

const db = openDatabase(requireEnv('DATABASE_URL'));
const list = await readGenericFoods();
const [EGG, ...others] = list;
const EGG_ID = EGG.usdaId ?? 0;

/** Foods with alcohol or acetic acid, and two that USDA gives much less energy per gram. */
const WITH_OTHER_ENERGY =
  /^(Beer|(Red|White|Rose) wine|Vodka|Whiskey|Rum|Gin|.* vinegar|Vanilla extract|Oat bran|Cocoa)/;

function getKey({ usdaId, localId }: Pick<GenericFood, 'usdaId' | 'localId'>): string {
  return String(usdaId ?? localId);
}

async function readFoods() {
  const found = await db.select().from(foods);
  return found.sort((a, b) => getKey(a).localeCompare(getKey(b)));
}

async function readEgg() {
  const [egg] = await db.select().from(foods).where(eq(foods.usdaId, EGG_ID));
  return egg;
}

afterEach(() => loadGenericFoods(db));

afterAll(() => db.$client.end());

describe('loading the generic foods', () => {
  it('should store every food, with unknown nutrients as unknown', async () => {
    const stored = await readFoods();

    expect(stored).toEqual(
      [...list]
        .sort((a, b) => getKey(a).localeCompare(getKey(b)))
        .map((food) => ({
          ...food,
          id: expect.any(String) as string,
          ownerId: null,
          isShared: false,
          copyOf: null,
          barcode: null,
          revision: '',
          isGeneric: true,
          isFromUsda: false,
          isFromOpenFoodFacts: false,
        })),
    );
    expect(stored.some((food) => food.sugar === null)).toBe(true);
  });

  it('should change nothing when repeated', async () => {
    const before = await readFoods();

    await loadGenericFoods(db);

    expect(await readFoods()).toEqual(before);
  });

  it('should update a changed food and keep its ID', async () => {
    const { id } = await readEgg();

    await loadGenericFoods(db, [{ ...EGG, name: 'Hen egg', fibre: null }, ...others]);

    expect(await readEgg()).toMatchObject({ id, name: 'Hen egg', fibre: null });
  });

  it('should keep a food that is no longer in the list, and its ID when it returns', async () => {
    const { id } = await readEgg();

    await loadGenericFoods(db, others);
    expect(await readEgg()).toMatchObject({ id, isGeneric: false });

    await loadGenericFoods(db);
    expect(await readEgg()).toMatchObject({ id, isGeneric: true });
  });

  it('should do the same with a dish that is not from USDA', async () => {
    const readTarator = async () => {
      const [food] = await db.select().from(foods).where(eq(foods.localId, 'tarator'));
      return food;
    };
    const { id } = await readTarator();
    const change = (food: GenericFood) => ({ ...food, nameBg: 'Супа таратор' });

    await loadGenericFoods(db, list.map(change));
    expect(await readTarator()).toMatchObject({ id, nameBg: 'Супа таратор', isGeneric: true });

    await loadGenericFoods(db, [EGG]);
    expect(await readTarator()).toMatchObject({ id, isGeneric: false });

    await loadGenericFoods(db);
    expect(await readTarator()).toMatchObject({ id, isGeneric: true });
  });

  it('should take over a food that was stored with the same USDA ID', async () => {
    await db.delete(foods).where(eq(foods.usdaId, EGG_ID));
    const [{ id }] = await db
      .insert(foods)
      .values({ ...EGG, name: 'Egg, whole, raw, fresh' })
      .returning();

    await loadGenericFoods(db);

    expect(await readEgg()).toMatchObject({ id, name: EGG.name, isGeneric: true });
  });
});

describe('the list of generic foods', () => {
  /** Numbers can also stand in it. */
  function isBulgarian(text = ''): boolean {
    return textLanguage(text) === 'bg' && !/[a-z]/i.test(text);
  }

  function findNames(isWrong: (food: GenericFood) => boolean): string[] {
    return list.filter(isWrong).map(({ name }) => name);
  }

  it('should have a few hundred foods, each once', () => {
    expect(list.length).toBeGreaterThan(300);
    expect(new Set(list.map(getKey)).size).toBe(list.length);
    expect(new Set(list.map(({ name }) => name.toLowerCase())).size).toBe(list.length);
  });

  it('should have every name and serving in both languages', () => {
    expect(new Set(list.map(({ nameBg }) => nameBg.toLowerCase())).size).toBe(list.length);
    expect(
      findNames(
        ({ name, nameBg, servings }) =>
          textLanguage(name) !== 'en' ||
          !isBulgarian(nameBg) ||
          servings.some(
            (serving) => !isBulgarian(serving.bg?.one) || !isBulgarian(serving.bg?.many),
          ),
      ),
    ).toEqual([]);
  });

  it('should have at most 100 g of macros in 100 g', () => {
    expect(
      findNames(
        ({ protein, carbs, fat }) =>
          Math.min(protein, carbs, fat) < 0 || protein + carbs + fat > 101,
      ),
    ).toEqual([]);
  });

  it('should have calories that fit the macros', () => {
    expect(
      findNames(({ name, calories, protein, carbs, fat, fibre }) => {
        const digestible = carbs - (fibre ?? 0);
        // Fibre has 0 to 4 kcal per gram, and USDA's factors differ by food.
        const least = 3.3 * protein + 3.3 * digestible + 8.3 * fat - 10;
        const most = 4.4 * protein + 4.2 * carbs + 9.1 * fat + 12;
        return !WITH_OTHER_ENERGY.test(name) && (calories < least || calories > most);
      }),
    ).toEqual([]);
  });

  it('should not have more of a part than of the whole', () => {
    expect(
      findNames(
        ({ carbs, fat, fibre, sugar, saturatedFat }) =>
          (fibre ?? 0) > carbs + 0.1 ||
          (sugar ?? 0) > carbs + 0.6 ||
          (saturatedFat ?? 0) > fat + 0.1,
      ),
    ).toEqual([]);
  });

  it('should have salt only as high as in seasonings, except salt itself', () => {
    expect(findNames(({ salt }) => (salt ?? 0) > 20)).toEqual(['Salt']);
  });

  it('should have servings with a plausible weight and different names', () => {
    expect(
      findNames(
        ({ servings }) =>
          servings.some(({ name, grams }) => !name || grams <= 0 || grams > 1200) ||
          new Set(servings.map(({ name }) => name)).size < servings.length ||
          new Set(servings.map(({ bg }) => bg?.one)).size < servings.length,
      ),
    ).toEqual([]);
  });
});
