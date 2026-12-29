import type { SearchFoodsResponse, SessionResponse } from '@calorie-tracker/shared';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createFakeGoogle } from '../dev/fake-google';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db/database';
import { foods, users } from '../src/db/schema';
import { requireEnv } from '../src/env';
import { readSite } from '../src/site';
import { createBrowser } from './browser';

const db = openDatabase(requireEnv('DATABASE_URL'));
const fake = createFakeGoogle();
const site = readSite({ SITE_OPEN: 'true' });
const app = createApp(db, site, fake.google);
const ANA = { sub: '1001', email: 'ana@example.com' };
const browser = createBrowser(app);

function send(path: string, body: unknown): Promise<Response> {
  return browser.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function search(query: string): Promise<SearchFoodsResponse['foods']> {
  const response = await send('/api/foods/search', { query });
  expect(response.status).toBe(200);
  return ((await response.json()) as SearchFoodsResponse).foods;
}

async function searchNames(query: string): Promise<string[]> {
  return (await search(query)).map(({ name }) => name);
}

beforeAll(async () => {
  await db.delete(users);
  await browser.signIn(fake, ANA);
  const session = await browser.request('/api/session');
  const { userId } = (await session.json()) as SessionResponse;
  await send('/api/consent', { userId, storeHealthData: true, atLeast14: true });
});

afterEach(() => vi.restoreAllMocks());

afterAll(() => db.$client.end());

describe('searching foods', () => {
  it('should return the nutrients per 100 g and the servings', async () => {
    const [banana] = await search('banana');

    expect(banana).toEqual({
      id: expect.any(String) as string,
      addedBy: null,
      barcode: null,
      fromOpenFoodFacts: false,
      name: 'Banana',
      nameBg: 'Банан',
      calories: 89,
      protein: 1.09,
      carbs: 22.84,
      fat: 0.33,
      fibre: 2.6,
      sugar: 12.23,
      saturatedFat: 0.112,
      salt: 0.003,
      servings: expect.arrayContaining([
        { name: 'medium', grams: 118, bg: { one: 'среден', many: 'средни' } },
      ]) as unknown,
    });
  });

  it('should return an unknown nutrient as null', async () => {
    const [{ sugar }] = await db
      .select({ sugar: foods.sugar })
      .from(foods)
      .where(eq(foods.name, 'Quince'));
    expect(sugar).toBeNull();

    expect((await search('quince'))[0]).toMatchObject({ name: 'Quince', sugar: null });
  });

  it.each([
    ['egg', 'Egg, boiled'],
    ['EGGS', 'Egg, boiled'],
    ['raw egg', 'Egg, raw'],
    ['banana', 'Banana'],
    ['bananas', 'Banana'],
    ['strawberry', 'Strawberries'],
    ['tomato', 'Tomato'],
    ['tomatoes', 'Tomato'],
    ['potatoes boiled', 'Potatoes, boiled'],
    ['potatos boiled', 'Potatoes, boiled'],
    ['potatoe baked', 'Potato, baked'],
    ['strawberrys', 'Strawberries'],
    ['icecream', 'Chocolate ice cream'],
    ['wholewheat bread', 'Whole-wheat bread'],
    ['anchovy', 'Anchovies, canned in oil'],
    ['milk', 'Milk, skimmed'],
    ['butter', 'Butter, salted'],
    ['chicken breast', 'Chicken breast, cooked'],
    ['the chicken with rice', undefined],
    ['aubergine', 'Eggplant, cooked'],
    ['crème', 'Creme caramel'],
  ])('should find "%s"', async (query, first) => {
    expect((await searchNames(query))[0]).toBe(first);
  });

  it.each([
    ['bananna', 'Banana'],
    ['brocoli', 'Broccoli, cooked'],
    ['mlik', 'Milk, skimmed'],
    ['appel', 'Apple'],
    ['chikens', 'Chicken, cooked'],
    ['strawbery', 'Strawberries'],
    ['avacado', 'Avocado'],
    ['spagetti', 'Spaghetti with meatballs'],
    ['zuchini raw', 'Zucchini, raw'],
    ['egs', 'Egg, boiled'],
  ])('should find "%s" with a typo', async (query, first) => {
    expect((await searchNames(query))[0]).toBe(first);
  });

  it.each([
    ['e', /^E/],
    ['ba', /^(Ba|.* ba)/i],
    ['chick', /^Chicken, cooked$/],
    ['chikcen', /^Chicken, cooked$/],
    ['chiken b', /^Chicken breast/],
    ['chicken br', /^Chicken breast/],
    ['strawb', /^Strawberries$/],
    ['brocol', /^Broccoli/],
  ])('should find "%s" while typing', async (query, first) => {
    expect((await searchNames(query))[0]).toMatch(first);
  });

  it.each([
    ['яйце', 'Яйце, варено'],
    ['яйца', 'Яйце, варено'],
    ['яйцето', 'Яйце, варено'],
    ['ЯЙЦАТА', 'Яйце, варено'],
    ['сурово яйце', 'Яйце, сурово'],
    ['прясно мляко', /^Прясно мляко/],
    ['млякото', /^(Прясно|Кисело) мляко/],
    ['сирене', 'Сирене, бяло саламурено (фета)'],
    ['баница', 'Баница със сирене'],
    ['баници със спанак', 'Баница със спанак и сирене'],
    ['лютеница', 'Лютеница, домашна'],
    ['фъстъци', /^Фъстъци/],
    ['фъстък', /^Фъстъци/],
    ['пиле', /пиле/i],
    ['пилешко', /^Пилешк|^Горно|^Долно|^Цяло/],
    ['боб', /боб, сварен/],
    ['син домат', /^Патладжан/],
    ['хляба', /хляб/],
  ])('should find "%s" in Bulgarian', async (query, first) => {
    expect((await search(query))[0].nameBg).toMatch(first);
  });

  it.each([
    ['ябалка', /^Ябълка/],
    ['банница', /^Баница/],
    ['кртофи', /^Картоф/],
    ['доамти', /^Домат/],
  ])('should find "%s" with a typo in Bulgarian', async (query, first) => {
    expect((await search(query))[0].nameBg).toMatch(first);
  });

  it.each([
    ['banitsa', /^Баница/],
    ['banica', /^Баница/],
    ['lutenica', /^Лютеница/],
    ['kiselo mlqko', /^Кисело мляко/],
    ['4ushka', /чушка/],
    ['qbulka', /^Ябълка/],
  ])('should find "%s" as Bulgarian in Latin letters', async (query, first) => {
    expect((await search(query))[0].nameBg).toMatch(first);
  });

  it.each([
    ['сок', /сок/i],
    ['мед', /мед(?!у)/i],
    ['лук', /лук|шалот|праз/i],
  ])('should not find much else for the short "%s"', async (query, expected) => {
    const found = await search(query);
    const [first] = found;

    expect(first.nameBg).toMatch(expected);
    const names = await db
      .select({ nameBg: foods.nameBg, otherNames: foods.otherNames })
      .from(foods)
      .where(
        inArray(
          foods.id,
          found.map(({ id }) => id),
        ),
      );
    const starts = new RegExp(`(?<![а-я])${query}`, 'i');
    expect(names.filter((food) => !starts.test(`${food.nameBg} ${food.otherNames}`))).toEqual([]);
  });

  it('should put what was typed before foods made of it', async () => {
    const names = await searchNames('rice');

    expect(names.indexOf('White rice, cooked')).toBeGreaterThanOrEqual(0);
    expect(names.indexOf('White rice, cooked')).toBeLessThan(names.indexOf('Rice cakes'));
  });

  it('should put whole words before the start of longer ones', async () => {
    const names = await searchNames('pea');

    expect(names.slice(0, 3)).toEqual(['Peas, canned', 'Peas, cooked', 'Peas, raw']);
    expect(names.indexOf('Peach')).toBeGreaterThan(2);
  });

  it('should leave out foods that only match with a typo when others match without', async () => {
    const names = await searchNames('beer');

    expect(names).toContain('Beer');
    expect(names.some((name) => name.includes('eef'))).toBe(false);
  });

  it.each(['pizza rocket fuel', 'qwxz', 'xq', '!?', '%', '', '   '])(
    'should find nothing for "%s"',
    async (query) => {
      expect(await search(query)).toEqual([]);
    },
  );

  it('should return at most 25 foods', async () => {
    expect(await search('c')).toHaveLength(25);
  });

  it('should only find generic foods', async () => {
    const [added] = await db
      .insert(foods)
      .values({ name: 'Zzyzx', calories: 1, protein: 0, carbs: 0, fat: 0, servings: [] })
      .returning();
    try {
      expect(await search('zzyzx')).toEqual([]);
    } finally {
      await db.delete(foods).where(eq(foods.id, added.id));
    }
  });

  it('should answer the longest query', async () => {
    expect(await search('ab '.repeat(33) + 'a')).toEqual([]);
    expect(await search('a'.repeat(100))).toEqual([]);
  });

  it.each([{ query: 'a'.repeat(101) }, { query: 5 }, { query: ['egg'] }, {}, null])(
    'should be refused with %j',
    async (body) => {
      expect((await send('/api/foods/search', body)).status).toBe(400);
    },
  );

  it('should not log the query when it fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const query = db.$client.query.bind(db.$client) as (...args: unknown[]) => void;
    const failSearch = (config: { text: string }, values: unknown[]) =>
      config.text.includes('jsonb_to_recordset')
        ? query('SELECT $1::int', values.slice(0, 1))
        : query(config, values);
    vi.spyOn(db.$client, 'query').mockImplementation(failSearch as () => void);

    expect((await send('/api/foods/search', { query: 'zucchini' })).status).toBe(500);

    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain('jsonb_to_recordset');
    expect(logged).toContain('22P02');
    expect(logged).not.toContain('zucchini');
  });
});
