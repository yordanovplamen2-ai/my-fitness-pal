import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type {
  Entry,
  FrequentFood,
  SavedMeal,
  SavedMealFood,
  SaveEntryRequest,
} from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { CurrentDay } from '../core/current-day';
import { provideI18n } from '../core/i18n';
import { SessionService } from '../session/session.service';

const DAY = '2026-12-28';
const NUTRIENTS = {
  calories: 89,
  protein: 1.09,
  carbs: 22.84,
  fat: 0.33,
  fibre: 2.6,
  sugar: null,
  saturatedFat: 0.112,
  salt: 0.003,
};
const BANANA: FrequentFood = {
  ...NUTRIENTS,
  id: 'banana-id',
  name: 'Banana',
  addedBy: null,
  barcode: null,
  fromOpenFoodFacts: false,
  servings: [{ name: 'medium', grams: 118 }],
  usual: { amount: 1, serving: 'medium', grams: 118 },
};
const MILK: FrequentFood = {
  ...BANANA,
  id: 'milk-id',
  name: 'Milk',
  calories: 50,
  fromOpenFoodFacts: true,
  servings: [],
  usual: { amount: 200, serving: null, grams: 200 },
};
const TOAST: SavedMealFood = {
  ...NUTRIENTS,
  foodId: 'toast-id',
  name: 'Toast',
  servings: [],
  amount: 100,
  serving: null,
  grams: 100,
};
const createMeal = (name: string): SavedMeal => ({
  id: `${name}-id`,
  name,
  revision: 'first',
  portions: 1,
  cookedGrams: null,
  foods: [TOAST, { ...TOAST, foodId: null, name: 'Jam', calories: 50, fibre: null }],
});
const BREAKFAST: Entry = {
  id: 'earlier-id',
  meal: 'breakfast',
  foodId: null,
  savedMealId: null,
  isSavedMeal: false,
  whole: null,
  name: 'Porridge',
  amount: 100,
  serving: null,
  grams: 100,
  servings: [],
  nutrients: { ...NUTRIENTS, calories: 200, protein: 5 },
};
const LUNCH: Entry = { ...BREAKFAST, id: 'lunch-id', meal: 'lunch', name: 'Soup' };

describe('Frequent foods', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const find = (testId: string, within = page()) =>
    within.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const text = (testId: string, within = page()) =>
    find(testId, within)?.textContent.replace(/\s+/g, ' ').trim();
  const row = (name: string) =>
    [...page().querySelectorAll<HTMLElement>('[data-testid="frequent-food"]')].find((element) =>
      element.textContent.includes(name),
    ) as HTMLElement;
  const tap = (name: string) => find('add-frequent-food', row(name))?.click();
  const press = (testId: string) => find(testId)?.querySelector('button')?.click();
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));
  const expectText = (testId: string, expected: string, within?: HTMLElement) =>
    vi.waitFor(() => expect(text(testId, within)).toBe(expected));
  const expectSaves = (count: number) =>
    vi.waitFor(() => {
      const found = http.match(({ method, url }) => method === 'PUT' && /entries/.test(url));
      saves.push(...found);
      expect(saves).toHaveLength(count);
      return saves.splice(0);
    });
  const saves: ReturnType<HttpTestingController['match']> = [];
  const idOf = ({ request }: (typeof saves)[number]) => request.url.split('/').at(-1) as string;
  const toEntry = (save: (typeof saves)[number]): Entry => {
    const { foodId, meal, amount, serving } = save.request.body as SaveEntryRequest;
    const food = [BANANA, MILK].find(({ id }) => id === foodId) as FrequentFood;
    const { name, servings, usual, calories } = food;
    return {
      ...{
        id: idOf(save),
        meal,
        foodId: food.id,
        savedMealId: null,
        isSavedMeal: false,
        whole: null,
      },
      ...{ name, amount, serving, servings },
      grams: usual.grams,
      nutrients: { ...NUTRIENTS, calories: (calories * usual.grams) / 100 },
    };
  };
  const answer = (save: (typeof saves)[number]) => save.flush(toEntry(save));
  const expectDiary = (day = DAY) => expectRequest('GET', `/api/entries?day=${day}`);
  /** Gives a navigation the time that it would need. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
  const refuse = (status: number) => [null, { status, statusText: 'Refused' }] as const;

  async function openPage(url: string, settings = {}): Promise<void> {
    const opened = harness.navigateByUrl(url);
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({
      userId: 'ana-id',
      email: 'ana@example.com',
      consented: true,
      ...settings,
    });
    await opened;
  }

  async function open(
    url = '/log?meal=lunch',
    settings = {},
    savedMeals: readonly SavedMeal[] = [],
  ): Promise<void> {
    await openPage(url, settings);
    (await expectRequest('GET', '/api/saved-meals')).flush({ savedMeals });
    (await expectDiary()).flush({ entries: [BREAKFAST, LUNCH] });
    (await expectRequest('GET', '/api/foods/frequent')).flush({ foods: [BANANA, MILK] });
    await vi.waitFor(() => expect(find('frequent-foods')).not.toBeNull());
  }

  beforeEach(async () => {
    vi.stubEnv('TZ', 'Europe/Sofia');
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T21:59:55Z') });
    saves.length = 0;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        provideRouter(routes, withComponentInputBinding()),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('should show a hint to a new user', async () => {
    await openPage('/log?meal=lunch');
    (await expectRequest('GET', '/api/foods/frequent')).flush({ foods: [] });

    await vi.waitFor(() =>
      expect(text('no-frequent-foods')).toContain('Foods that you log appear here'),
    );
    expect(find('frequent-foods')).toBeNull();
  });

  it('should show each food with its usual amount until the user types', async () => {
    await open();

    expect(
      [row('Banana'), row('Milk')].map((food) =>
        ['food-name', 'food-serving', 'food-calories', 'food-note'].map((id) => text(id, food)),
      ),
    ).toEqual([
      ['Banana', '1 × medium (118 g)', '105 kcal', undefined],
      ['Milk', '200 g', '100 kcal', 'From Open Food Facts'],
    ]);
    expect(find('open-food-facts')).not.toBeNull();

    const field = find('food-query') as HTMLInputElement;
    field.value = 'egg';
    field.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(find('frequent-foods')).toBeNull());
    field.value = '';
    field.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(find('frequent-foods')).not.toBeNull());
  });

  it('should try again when they could not be loaded', async () => {
    await openPage('/log?meal=lunch');
    (await expectRequest('GET', '/api/foods/frequent')).flush(...refuse(500));
    await vi.waitFor(() => expect(find('frequent-foods-error')).not.toBeNull());
    expect(find('food-query')).not.toBeNull();

    press('try-again');
    (await expectRequest('GET', '/api/foods/frequent')).flush({ foods: [BANANA] });

    await vi.waitFor(() => expect(row('Banana')).toBeDefined());
  });

  it('should add the usual amount with each tap and show the total', async () => {
    await open();
    expect(text('log-bar-meal')).toBe('Lunch, today');
    await expectText('log-bar-calories', '200 kcal');

    tap('Banana');
    const [first] = await expectSaves(1);
    expect(first.request.body).toEqual({
      userId: 'ana-id',
      day: DAY,
      meal: 'lunch',
      foodId: 'banana-id',
      amount: 1,
      serving: 'medium',
    });
    await expectText('food-added', 'Adding…', row('Banana'));
    expect(text('log-bar-calories')).toBe('200 kcal');
    answer(first);
    await expectText('food-added', 'Added: 1', row('Banana'));
    expect(text('log-bar-calories')).toBe('305 kcal');
    expect(text('notice')).toBe('Added to Lunch: Banana, 105 kcal');

    tap('Banana');
    const [second] = await expectSaves(1);
    expect(idOf(second)).not.toBe(idOf(first));
    answer(second);
    tap('Milk');
    answer((await expectSaves(1))[0]);

    await expectText('food-added', 'Added: 2', row('Banana'));
    await expectText('food-added', 'Added: 200 g', row('Milk'));
    expect(text('log-bar-calories')).toBe('510 kcal');
    expect(find('frequent-foods')).not.toBeNull();
  });

  it('should count every quick tap once, in whatever order they are answered', async () => {
    await open();

    tap('Banana');
    tap('Banana');
    tap('Milk');
    const [first, second, third] = await expectSaves(3);
    expect(new Set([first, second, third].map(idOf)).size).toBe(3);
    answer(third);
    await vi.waitFor(() => expect(text('notice')).toContain('Milk'));
    answer(second);
    answer(first);

    await expectText('food-added', 'Added: 2', row('Banana'));
    expect(text('log-bar-calories')).toBe('510 kcal');
    expect(text('notice')).toContain('Milk');
  });

  it('should say on the row that a tap failed, and send the same entry again', async () => {
    await open();
    tap('Banana');
    const [first] = await expectSaves(1);
    first.flush(...refuse(500));
    (await expectDiary()).flush({ entries: [LUNCH] });

    await expectText('food-problem', 'Could not add Banana. Tap it to try again.', row('Banana'));
    expect(text('food-added', row('Banana'))).toBe('');
    expect(find('food-problem', row('Milk'))).toBeNull();
    expect(text('log-bar-calories')).toBe('200 kcal');

    tap('Banana');
    const [again] = await expectSaves(1);
    expect(idOf(again)).toBe(idOf(first));
    answer(again);

    await expectText('food-added', 'Added: 1', row('Banana'));
    expect(find('food-problem')).toBeNull();
  });

  it('should count a food that was stored without an answer', async () => {
    await open();
    tap('Banana');
    const [save] = await expectSaves(1);
    save.error(new ProgressEvent('error'));
    (await expectDiary()).flush({ entries: [LUNCH, toEntry(save)] });

    await expectText('food-added', 'Added: 1', row('Banana'));
    expect(find('food-problem')).toBeNull();
    expect(text('log-bar-calories')).toBe('305 kcal');
  });

  it('should find out about a tap without an answer once the API answers again', async () => {
    await open();
    tap('Banana');
    const [lost] = await expectSaves(1);
    lost.error(new ProgressEvent('error'));
    (await expectDiary()).error(new ProgressEvent('error'));
    await vi.waitFor(() => expect(find('food-problem')).not.toBeNull());

    tap('Milk');
    const [save] = await expectSaves(1);
    answer(save);
    (await expectDiary()).flush({ entries: [LUNCH, toEntry(lost), toEntry(save)] });

    await expectText('food-added', 'Added: 1', row('Banana'));
    expect(find('food-problem')).toBeNull();
    expect(text('log-bar-calories')).toBe('405 kcal');
  });

  it('should say above the search that a tap failed', async () => {
    await open();
    tap('Banana');
    const field = find('food-query') as HTMLInputElement;
    field.value = 'egg';
    field.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(find('frequent-foods')).toBeNull());
    (await expectSaves(1))[0].flush(...refuse(500));
    (await expectDiary()).flush({ entries: [] });

    await expectText('not-added', 'Could not add to Lunch: Banana');
  });

  it('should say when the food is gone', async () => {
    await open();
    tap('Banana');
    (await expectSaves(1))[0].flush(...refuse(404));
    (await expectDiary()).flush({ entries: [] });

    await vi.waitFor(() => expect(text('food-problem')).toContain('is no longer available'));
  });

  it('should show the new amount when the food was changed meanwhile', async () => {
    await open();
    tap('Banana');
    (await expectSaves(1))[0].flush(...refuse(400));
    (await expectDiary()).flush({ entries: [] });
    const changed = { ...BANANA, servings: [], usual: { amount: 118, serving: null, grams: 118 } };
    (await expectRequest('GET', '/api/foods/frequent')).flush({ foods: [changed, MILK] });

    await expectText('food-serving', '118 g', row('Banana'));
    expect(text('food-problem')).toContain('was changed meanwhile');
    tap('Banana');
    expect((await expectSaves(1))[0].request.body).toMatchObject({ amount: 118, serving: null });
  });

  it('should lead to the sign-in when the session has ended', async () => {
    await open();
    tap('Banana');
    (await expectSaves(1))[0].flush(...refuse(401));
    (await expectDiary()).flush(...refuse(401));
    (await expectRequest('GET', '/api/session')).flush(...refuse(401));

    await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
  });

  describe('Undo', () => {
    const expectRemoval = (save: (typeof saves)[number]) =>
      expectRequest('DELETE', `/api/entries/${idOf(save)}?userId=ana-id`);

    it('should reverse only the last tap', async () => {
      await open();
      tap('Banana');
      const [first] = await expectSaves(1);
      answer(first);
      tap('Banana');
      const [second] = await expectSaves(1);
      answer(second);
      await expectText('food-added', 'Added: 2', row('Banana'));
      expect(text('notice')).toBe('Added to Lunch: Banana, 105 kcal. That makes 236 g.');

      press('undo');
      (await expectRemoval(second)).flush(null);

      await expectText('food-added', 'Added: 1', row('Banana'));
      expect(text('log-bar-calories')).toBe('305 kcal');
      expect(text('notice')).toBe('Removed from Lunch: Banana');
      expect(find('undo')).toBeNull();
    });

    it('should wait for a tap that is still being saved', async () => {
      await open();
      tap('Banana');
      answer((await expectSaves(1))[0]);
      await vi.waitFor(() => expect(find('undo')).not.toBeNull());
      tap('Milk');
      const [milk] = await expectSaves(1);

      press('undo');
      await harness.fixture.whenRenderingDone();
      http.expectNone(({ method }) => method === 'DELETE');
      answer(milk);
      (await expectRemoval(milk)).flush(null);

      await vi.waitFor(() => expect(text('notice')).toBe('Removed from Lunch: Milk'));
      expect(text('log-bar-calories')).toBe('305 kcal');
      expect(text('food-added', row('Banana'))).toBe('Added: 1');
      expect(text('food-added', row('Milk'))).toBe('');
    });

    it('should not remove a food that is added again meanwhile', async () => {
      await open();
      tap('Milk');
      answer((await expectSaves(1))[0]);
      await vi.waitFor(() => expect(find('undo')).not.toBeNull());
      tap('Banana');
      const [first] = await expectSaves(1);
      press('undo');
      first.flush(...refuse(500));
      (await expectDiary()).flush({ entries: [] });
      const removal = await expectRemoval(first);

      tap('Banana');
      const [second] = await expectSaves(1);
      expect(idOf(second)).not.toBe(idOf(first));
      removal.flush(null);
      answer(second);

      await expectText('food-added', 'Added: 1', row('Banana'));
      await vi.waitFor(() => expect(find('food-problem')).toBeNull());
    });

    it('should keep the food when it fails, and work the next time', async () => {
      await open();
      tap('Banana');
      const [save] = await expectSaves(1);
      answer(save);
      await vi.waitFor(() => expect(find('undo')).not.toBeNull());

      press('undo');
      (await expectRemoval(save)).flush(...refuse(500));
      await vi.waitFor(() => expect(text('notice')).toContain('Could not remove Banana'));
      expect(text('food-added', row('Banana'))).toBe('Added: 1');
      press('undo');
      (await expectRemoval(save)).flush(null);

      await vi.waitFor(() => expect(text('notice')).toBe('Removed from Lunch: Banana'));
      expect(text('log-bar-calories')).toBe('200 kcal');
    });
  });

  describe('The meal and the day', () => {
    const choose = async (meal: string) => {
      const select = find('log-meal-choice') as HTMLSelectElement;
      select.selectedIndex = [...select.options].findIndex(({ textContent }) =>
        textContent.includes(meal),
      );
      select.dispatchEvent(new Event('change'));
      await harness.fixture.whenStable();
    };

    it('should ask for a meal before adding', async () => {
      await open('/log');
      expect(text('log-bar-meal')).toBe('No meal chosen');

      tap('Banana');

      await expectText('meal-missing', 'Choose a meal first. Then each tap adds a food to it.');
      expect(document.activeElement).toBe(find('log-meal-choice'));
      http.expectNone(({ method }) => method === 'PUT');

      await choose('Dinner');
      expect(find('meal-missing')).toBeNull();
      expect(text('log-bar-meal')).toBe('Dinner, today');
      tap('Banana');
      expect((await expectSaves(1))[0].request.body).toMatchObject({ meal: 'dinner' });
    });

    it('should add each tap to the meal that is shown', async () => {
      await open();
      tap('Banana');
      await choose('Breakfast');
      tap('Milk');
      const [banana, milk] = await expectSaves(2);
      expect(banana.request.body).toMatchObject({ meal: 'lunch' });
      expect(milk.request.body).toMatchObject({ meal: 'breakfast' });
      answer(banana);
      answer(milk);

      await expectText('food-added', 'Added: 200 g', row('Milk'));
      expect(text('food-added', row('Banana'))).toBe('');
      expect(text('log-bar-calories')).toBe('300 kcal');
      await choose('Lunch');
      expect(text('food-added', row('Banana'))).toBe('Added: 1');
      expect(text('log-bar-calories')).toBe('305 kcal');
    });

    it('should not move a failed tap to another meal', async () => {
      await open();
      tap('Banana');
      const [lost] = await expectSaves(1);
      lost.error(new ProgressEvent('error'));
      (await expectDiary()).error(new ProgressEvent('error'));
      await vi.waitFor(() => expect(find('food-problem')).not.toBeNull());

      await choose('Breakfast');
      expect(find('food-problem')).toBeNull();
      expect(text('not-added')).toBe('Could not add to Lunch: Banana');
      tap('Banana');

      const [save] = await expectSaves(1);
      expect(idOf(save)).not.toBe(idOf(lost));
      answer(save);
      (await expectDiary()).flush({ entries: [toEntry(lost), toEntry(save)] });
      await vi.waitFor(() => expect(find('not-added')).toBeNull());
      expect(text('food-added', row('Banana'))).toBe('Added: 1');
    });

    it('should keep the preselected meal after midnight once it was used', async () => {
      vi.setSystemTime(new Date('2026-12-28T19:59:00Z'));
      await open('/log', { preselectMeal: true });
      expect(text('log-bar-meal')).toBe('Dinner, today');

      vi.setSystemTime(new Date('2026-12-28T22:00:01Z'));
      tap('Banana');

      const [save] = await expectSaves(1);
      expect(save.request.body).toMatchObject({ day: '2026-12-29', meal: 'dinner' });
      answer(save);
      (await expectDiary('2026-12-29')).flush({ entries: [toEntry(save)] });
      await expectText('food-added', 'Added: 1', row('Banana'));
      expect(text('log-bar-meal')).toBe('Dinner, today');
    });

    it('should start the new day after midnight', async () => {
      await open();
      tap('Banana');
      answer((await expectSaves(1))[0]);
      await expectText('log-bar-calories', '305 kcal');

      vi.setSystemTime(new Date('2026-12-28T22:00:01Z'));
      tap('Banana');

      const [save] = await expectSaves(1);
      expect(save.request.body).toMatchObject({ day: '2026-12-29', meal: 'lunch' });
      answer(save);
      (await expectDiary('2026-12-29')).flush({ entries: [toEntry(save)] });
      await expectText('log-bar-calories', '105 kcal');
      expect(text('food-added', row('Banana'))).toBe('Added: 1');
      expect(TestBed.inject(CurrentDay).day()).toBe('2026-12-29');
    });

    it('should name another day', async () => {
      await openPage('/log?meal=lunch&day=2026-12-30');
      (await expectDiary('2026-12-30')).flush({ entries: [] });

      await expectText('log-bar-meal', 'Lunch, Wednesday 30 December');
    });
  });

  describe('Done', () => {
    it('should open the day once everything is saved', async () => {
      await open();
      tap('Banana');
      const [save] = await expectSaves(1);

      press('log-done');
      await settle();
      expect(TestBed.inject(Router).url).toBe('/log?meal=lunch');
      answer(save);

      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
    });

    it('should not stay for a failed tap that was undone', async () => {
      await open();
      tap('Milk');
      answer((await expectSaves(1))[0]);
      await vi.waitFor(() => expect(find('undo')).not.toBeNull());
      tap('Banana');
      const [save] = await expectSaves(1);
      press('undo');
      press('log-done');
      save.flush(...refuse(500));
      (await expectDiary()).flush({ entries: [] });
      (await expectRequest('DELETE', `/api/entries/${idOf(save)}?userId=ana-id`)).flush(null);

      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
    });

    it('should not keep the page of a user who signed out', async () => {
      await open();
      tap('Banana');
      const [save] = await expectSaves(1);
      TestBed.inject(SessionService).user.set(null);
      void harness.navigateByUrl('/');
      save.flush(...refuse(500));
      (await expectDiary()).flush(...refuse(500));

      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
    });

    it('should stay when a food was not added', async () => {
      await open();
      tap('Banana');
      press('log-done');
      (await expectSaves(1))[0].flush(...refuse(500));
      (await expectDiary()).flush({ entries: [] });

      await vi.waitFor(() => expect(find('food-problem')).not.toBeNull());
      await settle();
      expect(TestBed.inject(Router).url).toBe('/log?meal=lunch');
      press('log-done');
      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
    });
  });

  it('should load the calories again when they are missing and a food was added', async () => {
    await openPage('/log?meal=lunch');
    (await expectDiary()).flush(...refuse(500));
    (await expectRequest('GET', '/api/foods/frequent')).flush({ foods: [BANANA] });
    await expectText('log-bar-calories', 'Calories could not be loaded');

    tap('Banana');
    const [save] = await expectSaves(1);
    answer(save);
    (await expectDiary()).flush({ entries: [LUNCH, toEntry(save)] });

    await expectText('log-bar-calories', '305 kcal');
  });

  it('should leave only after a tap that is still being saved', async () => {
    await open();
    tap('Banana');
    const [save] = await expectSaves(1);

    void harness.navigateByUrl('/');
    await settle();
    expect(TestBed.inject(Router).url).toBe('/log?meal=lunch');
    answer(save);

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
  });

  describe('Saved meals', () => {
    const rowsIn = (testId: string) =>
      [...(find(testId)?.querySelectorAll('[data-testid="food-name"]') ?? [])].map((name) =>
        name.textContent.trim(),
      );
    const answerPortion = (save: (typeof saves)[number]) =>
      save.flush({
        ...{ id: idOf(save), meal: 'lunch', foodId: null, savedMealId: 'Usual-id' },
        whole: null,
        ...{ isSavedMeal: true, name: 'Usual', amount: 1, serving: 'portion', grams: 200 },
        servings: [{ name: 'portion', grams: 200 }],
        nutrients: { ...NUTRIENTS, calories: 139, incomplete: ['fibre'] },
      } satisfies Entry);
    const search = (query: string) => {
      const field = find('food-query') as HTMLInputElement;
      field.value = query;
      field.dispatchEvent(new Event('input'));
    };

    it('should ask for the amount of one with several portions', async () => {
      const dish = { ...createMeal('Usual'), portions: 4, cookedGrams: 180 };
      await open(undefined, {}, [dish, createMeal('Simple')]);
      expect(find('other-amount', row('Simple'))).toBeNull();
      expect(text('food-serving', row('Usual'))).toBe('1 of 4 portions: Toast, Jam');
      expect(text('food-calories', row('Usual'))).toBe('35 kcal');

      // The dialog is a child of the body.
      const inDialog = (testId: string) => find(testId, document.body);
      find('other-amount', row('Usual'))?.click();
      await vi.waitFor(() => expect(inDialog('amount')).not.toBeNull());
      await harness.fixture.whenStable();
      expect(text('amount-calories', document.body)).toBe('35 kcal');
      const unit = inDialog('serving') as HTMLSelectElement;
      unit.selectedIndex = 1;
      unit.dispatchEvent(new Event('change'));
      await harness.fixture.whenStable();
      expect((inDialog('amount') as HTMLInputElement).value).toBe('45');
      const amount = inDialog('amount') as HTMLInputElement;
      amount.value = '90';
      amount.dispatchEvent(new Event('input'));
      await harness.fixture.whenStable();
      expect(text('amount-calories', document.body)).toBe('70 kcal');
      inDialog('entry-submit')?.querySelector('button')?.click();

      const [save] = await expectSaves(1);
      expect(save.request.body).toEqual({
        ...{ userId: 'ana-id', day: DAY, meal: 'lunch' },
        ...{ savedMealId: 'Usual-id', amount: 90, serving: null },
      });
      save.flush({
        ...{ ...LUNCH, id: idOf(save), savedMealId: 'Usual-id', isSavedMeal: true },
        ...{ name: 'Usual', amount: 90, serving: null, grams: 90 },
        nutrients: { ...NUTRIENTS, calories: 69.5 },
      } satisfies Entry);
      await expectText('notice', 'Added to Lunch: Usual, 70 kcal');
      tap('Usual');
      answerPortion((await expectSaves(1))[0]);
      // Portions and grams have only the weight in common.
      await expectText('notice', 'Added to Lunch: Usual, 139 kcal. That makes 290 g.');
    });

    it('should be shown before typing, and add one portion with each tap', async () => {
      await open(undefined, {}, [createMeal('Usual')]);
      expect(text('food-serving', row('Usual'))).toBe('Toast, Jam');
      expect(text('food-calories', row('Usual'))).toBe('139 kcal');

      tap('Usual');
      const [first] = await expectSaves(1);
      expect(first.request.body).toEqual({
        ...{ userId: 'ana-id', day: DAY, meal: 'lunch' },
        ...{ savedMealId: 'Usual-id', amount: 1, serving: 'portion' },
      });
      answerPortion(first);
      await expectText('notice', 'Added to Lunch: Usual, 139 kcal');
      tap('Usual');
      answerPortion((await expectSaves(1))[0]);

      await expectText('food-added', 'Added: 2', row('Usual'));
      expect(text('notice')).toBe('Added to Lunch: Usual, 139 kcal. That makes 2 portions.');
      expect(text('log-bar-calories')).toBe('478 kcal');

      press('undo');
      (await vi.waitFor(() => http.expectOne(({ method }) => method === 'DELETE'))).flush(null);
      await expectText('food-added', 'Added: 1', row('Usual'));
    });

    it('should show the first five, and the others when the user wants them', async () => {
      const names = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
      await open(undefined, {}, names.map(createMeal));
      expect(rowsIn('saved-meals')).toEqual(names.slice(0, 5));

      press('show-all-saved-meals');

      await vi.waitFor(() => expect(rowsIn('saved-meals')).toEqual(names));
      expect(find('show-all-saved-meals')).toBeNull();
    });

    it('should be found by every word of the name, also with accents and in plural', async () => {
      await open(undefined, {}, ['Crème omelette', 'Omelette', 'Закуска'].map(createMeal));

      search('omelettes creme');
      await vi.waitFor(() => expect(rowsIn('saved-meals')).toEqual(['Crème omelette']));
      search('заку');
      await vi.waitFor(() => expect(rowsIn('saved-meals')).toEqual(['Закуска']));
      search('%');
      await vi.waitFor(() => expect(find('saved-meals')).toBeNull());
      search('');
      await vi.waitFor(() => expect(rowsIn('saved-meals')).toHaveLength(3));
      search('soup');
      await vi.waitFor(() => expect(find('saved-meals')).toBeNull());
    });

    it('should be found with a typo, unless a food has the words themselves', async () => {
      await open(undefined, {}, [createMeal('Omelette'), createMeal('Ice cream')]);
      const answerSearch = async (query: string, name: string) => {
        search(query);
        const { flush } = await vi.waitFor(() => {
          const request = http.expectOne(({ url }) => url === '/api/foods/search');
          return { flush: request.flush.bind(request) };
        });
        flush({ foods: [{ ...BANANA, id: `${name}-id`, name }] });
        await vi.waitFor(() => expect(text('food')).toContain(name));
      };

      await answerSearch('omlette', 'Omelet');
      await vi.waitFor(() => expect(rowsIn('saved-meals')).toEqual(['Omelette']));
      await answerSearch('rice', 'Brown rice');
      expect(find('saved-meals')).toBeNull();
    });

    it('should say when one was deleted meanwhile', async () => {
      await open(undefined, {}, [createMeal('Usual')]);

      tap('Usual');
      (await expectSaves(1))[0].flush(...refuse(404));
      (await expectDiary()).flush({ entries: [] });

      await expectText(
        'food-problem',
        'Usual is no longer available. Search for another food.',
        row('Usual'),
      );
    });

    it('should say when one got too heavy', async () => {
      await open(undefined, {}, [createMeal('Usual')]);

      tap('Usual');
      (await expectSaves(1))[0].flush(...refuse(422));
      (await expectDiary()).flush({ entries: [] });

      await vi.waitFor(() => expect(text('food-problem', row('Usual'))).toContain('5 kg'));
      // To show its new values.
      await expectRequest('GET', '/api/saved-meals');
    });

    it('should not stop the search when they could not be loaded, and try again', async () => {
      await openPage('/log?meal=lunch');
      (await expectRequest('GET', '/api/saved-meals')).flush(...refuse(500));
      await vi.waitFor(() => expect(find('saved-meals-error')).not.toBeNull());
      expect(find('food-query')).not.toBeNull();

      press('try-again');
      (await expectRequest('GET', '/api/saved-meals')).flush({ savedMeals: [createMeal('Usual')] });

      await vi.waitFor(() => expect(rowsIn('saved-meals')).toEqual(['Usual']));
    });
  });
});
