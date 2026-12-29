import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { FoundFood, SaveEntryRequest } from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';
import { PreselectedMeal } from '../diary/preselected-meal';
import { answerEmptyDiary } from './answer-empty-diary';

const BANANA: FoundFood = {
  id: 'banana-id',
  addedBy: null,
  barcode: null,
  fromOpenFoodFacts: false,
  name: 'Banana',
  calories: 89,
  protein: 1.09,
  carbs: 22.84,
  fat: 0.33,
  fibre: 2.6,
  sugar: null,
  saturatedFat: 0.112,
  salt: 0.003,
  servings: [
    { name: 'medium', grams: 118 },
    { name: 'large', grams: 136 },
  ],
};

describe('AddFood', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  // The dialog is a child of the body.
  const find = (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  /** Reads the text, with a space between elements. */
  const text = (testId: string) =>
    find(testId)
      ?.innerHTML.replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const amount = () => find('amount') as HTMLInputElement;
  const submit = () => find('entry-submit')?.querySelector('button') as HTMLButtonElement;
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));
  const expectSave = () =>
    vi.waitFor(() => http.expectOne(({ method, url }) => method === 'PUT' && /entries/.test(url)));
  const refuse = (status: number) => [null, { status, statusText: 'Refused' }] as const;
  const type = async (value: string) => {
    amount().value = value;
    amount().dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
  };
  const chooseUnit = async (label: string) => {
    const select = find('serving') as HTMLSelectElement;
    select.selectedIndex = [...select.options].findIndex((option) =>
      option.textContent.includes(label),
    );
    select.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
  };
  const chooseMeal = async (meal: string) => {
    find(`meal-${meal}`)?.querySelector('input')?.click();
    await harness.fixture.whenStable();
  };
  const answer = (request: Awaited<ReturnType<typeof expectSave>>) => {
    const { meal, foodId, amount, serving } = request.request.body as SaveEntryRequest;
    const nutrients = { ...BANANA, calories: 105.02 };
    const id = request.request.url.split('/').at(-1);
    request.flush({
      id,
      meal,
      foodId,
      name: 'Banana',
      amount,
      serving,
      grams: 118,
      servings: BANANA.servings,
      nutrients,
    });
  };

  async function open(url: string, food = BANANA, settings = {}): Promise<void> {
    const opened = harness.navigateByUrl(url);
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({
      userId: 'ana-id',
      email: 'ana@example.com',
      consented: true,
      ...settings,
    });
    await opened;
    await vi.waitFor(() => expect(find('food-query')).not.toBeNull());
    const field = find('food-query') as HTMLInputElement;
    field.value = 'food';
    field.dispatchEvent(new Event('input'));
    (await expectRequest('POST', '/api/foods/search')).flush({ foods: [food] });
    await openFood();
  }

  async function openFood(): Promise<void> {
    await vi.waitFor(() => expect(find('food')).not.toBeNull());
    find('food')?.focus();
    find('food')?.click();
    await vi.waitFor(() => expect(find('entry-dialog')).not.toBeNull());
    await harness.fixture.whenStable();
  }

  // The first load compiles PrimeNG, which would count towards the time limit of the first test.
  beforeAll(async () => {
    await Promise.all([import('./food-search'), import('../diary/entry-dialog')]);
  });

  beforeEach(async () => {
    vi.stubEnv('TZ', 'Europe/Sofia');
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T21:59:55Z') });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([answerEmptyDiary])),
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

  it('should log a serving to the meal whose Log button was used', async () => {
    await open('/log?meal=lunch');
    expect(text('chosen-meal')).toBe('Adding to Lunch');
    expect(amount().value).toBe('1');
    expect(text('amount-calories')).toBe('105 kcal');

    submit().click();
    const request = await expectSave();
    expect(request.request.body).toEqual({
      userId: 'ana-id',
      day: '2026-12-28',
      meal: 'lunch',
      foodId: 'banana-id',
      amount: 1,
      serving: 'medium',
    });
    answer(request);

    await vi.waitFor(() => expect(find('entry-dialog')).toBeNull());
    expect(text('notice')).toBe('Added to Lunch: Banana, 105 kcal');
    expect(document.activeElement).toBe(find('food'));
  });

  describe('Correcting a food', () => {
    const OIL = {
      ...BANANA,
      name: 'Lard',
      calories: 902,
      carbs: 0,
      sugar: null,
      fat: 100,
      protein: 0,
    };
    const expectCopy = () =>
      vi.waitFor(() =>
        http.expectOne(({ method, url }) => method === 'PUT' && /my-foods/.test(url)),
      );

    it.each([null, 'other'] as const)(
      'should save a copy that starts with its values when it was added by %s',
      async (addedBy) => {
        await open('/log?meal=lunch', { ...OIL, addedBy });
        find('correct-food')?.querySelector('button')?.click();

        await vi.waitFor(() => expect(find('food-form')).not.toBeNull());
        await vi.waitFor(() => expect(find('entry-dialog')).toBeNull());
        expect(text('food-search-title')).toBe('Correct a food');
        expect(text('correct-hint')).toContain('only you can see');
        expect((find('food-name') as HTMLInputElement).value).toBe('Lard');
        expect(find('food-shared')).toBeNull();
        expect(document.activeElement).toBe(find('food-search-title'));

        find('food-save')?.querySelector('button')?.click();
        const request = await expectCopy();
        expect(request.request.body).toMatchObject({
          basedOn: null,
          calories: 900,
          shared: false,
          copyOf: 'banana-id',
        });
        const copy = { ...OIL, id: 'copy-id', addedBy: 'me' };
        request.flush({ ...copy, revision: 'first', shared: false, copyOf: 'banana-id' });
        (await expectRequest('POST', '/api/foods/search')).flush({ foods: [copy] });

        await vi.waitFor(() => expect(find('entry-dialog')).not.toBeNull());
        expect(find('correct-food')).toBeNull();
      },
    );

    it('should say so when the original was gone, and keep what was entered', async () => {
      await open('/log?meal=lunch', { ...OIL, addedBy: 'other' });
      find('correct-food')?.querySelector('button')?.click();
      await vi.waitFor(() => expect(find('food-form')).not.toBeNull());
      find('food-save')?.querySelector('button')?.click();
      const copy = { ...OIL, id: 'copy-id', addedBy: 'me' };
      (await expectCopy()).flush({ ...copy, revision: 'first', shared: false, copyOf: null });
      (await expectRequest('POST', '/api/foods/search')).flush({ foods: [copy] });

      await vi.waitFor(() =>
        expect(text('without-original')).toContain('The original of Lard is no longer available.'),
      );
    });

    it("should not be offered for the user's own food", async () => {
      await open('/log?meal=lunch', { ...BANANA, addedBy: 'me' });

      expect(find('correct-food')).toBeNull();
    });
  });

  it.each([
    [404, 'This food is no longer available. Choose another one.'],
    [400, 'This food was changed meanwhile. Close this and choose it again.'],
  ])('should say so and search again when the answer is %s', async (status, expected) => {
    await open('/log?meal=lunch', { ...BANANA, addedBy: 'other' });

    submit().click();
    (await expectSave()).flush(...refuse(status));
    (await expectRequest('POST', '/api/foods/search')).flush({ foods: [] });

    await vi.waitFor(() => expect(text('entry-error')).toBe(expected));
    expect(find('correct-food') === null).toBe(status === 404);
    await vi.waitFor(() => expect(find('food')).toBeNull());
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await vi.waitFor(() => expect(find('entry-dialog')).toBeNull());
    expect(document.activeElement).toBe(find('food-query'));
  });

  it.each(['/log', '/log?meal=brunch'])('should ask for the meal at %s', async (url) => {
    await open(url);
    expect(find('chosen-meal')).toBeNull();
    expect(submit().disabled).toBe(true);
    expect(submit().textContent).toContain('Choose a meal to add it');

    await chooseMeal('dinner');

    expect(submit().disabled).toBe(false);
    expect(text('chosen-meal')).toBe('Adding to Dinner');
  });

  describe('Preselected meal', () => {
    const ON = { preselectMeal: true };
    const setTime = (localTime: string) => vi.setSystemTime(new Date(localTime));
    const checked = () =>
      document.querySelector<HTMLInputElement>('[data-testid^="meal-"] input:checked')?.id;

    it.each([
      ['2026-12-28T00:00:00', 'Snacks'],
      ['2026-12-28T04:59:59', 'Snacks'],
      ['2026-12-28T05:00:00', 'Breakfast'],
      ['2026-12-28T12:30:00', 'Lunch'],
      ['2026-12-28T19:00:00', 'Dinner'],
      ['2026-12-28T23:59:59', 'Snacks'],
    ])('should at %s be %s, and show it before adding', async (time, meal) => {
      setTime(time);
      await open('/log', BANANA, ON);

      expect(text('chosen-meal')).toBe(`Adding to ${meal}`);
      expect(find('food-query')?.getAttribute('aria-describedby')).toContain('chosen-meal');
      expect(checked()).toBe(`meal-${meal.toLowerCase()}`);
      submit().click();
      expect((await expectSave()).request.body).toMatchObject({ meal: meal.toLowerCase() });
    });

    it('should be the one whose Log button was used at any time', async () => {
      setTime('2026-12-28T08:00:00');
      await open('/log?meal=dinner', BANANA, ON);

      expect(text('chosen-meal')).toBe('Adding to Dinner');
      expect(checked()).toBe('meal-dinner');
    });

    const passMidnight = async (localTime: string) => {
      setTime(localTime);
      document.dispatchEvent(new Event('visibilitychange'));
      await harness.fixture.whenStable();
    };

    it('should stay while the search is open, and follow the time with the next "+"', async () => {
      setTime('2026-12-28T10:59:00');
      await open('/log', BANANA, ON);
      setTime('2026-12-28T11:01:00');
      submit().click();
      const request = await expectSave();
      expect(request.request.body).toMatchObject({ meal: 'breakfast' });
      answer(request);
      await vi.waitFor(() => expect(find('entry-dialog')).toBeNull());
      expect(text('chosen-meal')).toBe('Adding to Breakfast');

      TestBed.inject(PreselectedMeal).open();

      await vi.waitFor(() => expect(text('chosen-meal')).toBe('Adding to Lunch'));
    });

    it('should not replace the meal that the user picked until the next "+"', async () => {
      setTime('2026-12-28T10:59:00');
      await open('/log', BANANA, ON);
      await chooseMeal('dinner');
      await passMidnight('2026-12-29T08:00:00');
      expect(checked()).toBe('meal-dinner');
      expect(text('chosen-meal')).toBe('Adding to Dinner');

      TestBed.inject(PreselectedMeal).open();

      await vi.waitFor(() => expect(text('chosen-meal')).toBe('Adding to Breakfast'));
    });

    it.each([
      ['2026-12-29T00:00:05', 'Snacks'],
      ['2026-12-29T08:00:00', 'Breakfast'],
    ])('should fit the new day when the search of an evening is used at %s', async (time, meal) => {
      setTime('2026-12-28T21:00:00');
      await open('/log', BANANA, ON);
      expect(text('chosen-meal')).toBe('Adding to Dinner');

      await passMidnight(time);

      expect(text('chosen-meal')).toBe(`Adding to ${meal}`);
    });

    it('should be asked for again with the next "+" when it is turned off', async () => {
      await open('/log', BANANA, { preselectMeal: false });
      await chooseMeal('dinner');

      TestBed.inject(PreselectedMeal).open();

      await vi.waitFor(() => expect(find('chosen-meal')).toBeNull());
      expect(submit().disabled).toBe(true);
    });

    it.each([
      ['on a past day', '/log?day=2026-12-27', ON],
      ['on a future day', '/log?day=2026-12-29', ON],
      ['when it is turned off', '/log', { preselectMeal: false }],
      ['when the setting is not known', '/log', {}],
    ])('should be left to the user %s', async (_, url, settings) => {
      setTime('2026-12-28T12:30:00');
      await open(url, BANANA, settings);

      expect(find('chosen-meal')).toBeNull();
      expect(checked()).toBeUndefined();
      expect(submit().disabled).toBe(true);
    });
  });

  it('should start with 100 g for a food without servings', async () => {
    await open('/log?meal=lunch', { ...BANANA, servings: [] });

    expect(amount().value).toBe('100');
    expect(text('amount-calories')).toBe('89 kcal');
  });

  it('should update the calories, and convert the amount to another unit', async () => {
    await open('/log?meal=lunch');
    await type('1,5');
    expect(text('amount-calories')).toBe('158 kcal');

    await chooseUnit('grams');
    expect(amount().value).toBe('177');
    expect(text('amount-calories')).toBe('158 kcal');

    await type('200.5');
    expect(text('amount-calories')).toBe('178 kcal');
    await chooseUnit('large');
    expect(amount().value).toBe('1.47');
  });

  it.each(['0', '1,555', '43', 'two', '-1'])('should refuse %s servings', async (value) => {
    await open('/log?meal=lunch');
    await type(value);

    expect(text('amount-problem')).toBe(
      'Enter a number above 0 and up to 42.37, with at most 2 after the decimal point.',
    );
    expect(amount().getAttribute('aria-describedby')).toBe('amount-problem');
    expect(submit().disabled).toBe(true);
  });

  it('should log to the new day when midnight passes while it is open', async () => {
    await open('/log?meal=snacks');
    vi.setSystemTime(new Date('2026-12-28T22:00:05Z'));

    submit().click();

    expect((await expectSave()).request.body).toMatchObject({ day: '2026-12-29' });
  });

  it('should log to the day in the address, also after midnight', async () => {
    await open('/log?meal=snacks&day=2026-12-20');
    vi.setSystemTime(new Date('2026-12-28T22:00:05Z'));

    submit().click();

    expect((await expectSave()).request.body).toMatchObject({ day: '2026-12-20' });
  });

  it('should send one request for a double tap', async () => {
    await open('/log?meal=lunch');
    const form = find('entry-dialog');
    form?.dispatchEvent(new Event('submit'));
    form?.dispatchEvent(new Event('submit'));

    answer(await expectSave());
    await vi.waitFor(() => expect(find('entry-dialog')).toBeNull());
    http.verify();
  });

  it('should stay with the food being saved when Escape closed it meanwhile', async () => {
    await open('/log?meal=lunch');
    submit().click();
    const request = await expectSave();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await vi.waitFor(() => expect(find('entry-dialog')).toBeNull());

    await openFood();
    expect(submit().disabled).toBe(true);
    answer(request);

    await vi.waitFor(() => expect(find('entry-dialog')).toBeNull());
    expect(text('notice')).toContain('Added to Lunch: Banana');
    http.verify();
  });

  it('should keep the ID after a lost answer, and use a new one after a success', async () => {
    await open('/log?meal=lunch');
    submit().click();
    const lost = await expectSave();
    lost.error(new ProgressEvent('error'));
    await vi.waitFor(() => expect(text('entry-error')).toContain('Could not add this food.'));

    await type('2');
    submit().click();
    const repeated = await expectSave();
    expect(repeated.request.url).toBe(lost.request.url);
    expect(repeated.request.body).toMatchObject({ amount: 2 });
    answer(repeated);
    await vi.waitFor(() => expect(find('entry-dialog')).toBeNull());

    await openFood();
    submit().click();
    expect((await expectSave()).request.url).not.toBe(lost.request.url);
  });

  it.each([
    [404, 'This food is no longer available.'],
    [429, 'Could not add this food. Try again.'],
    [502, 'Could not add this food. Try again.'],
    [503, 'Could not add this food. Try again.'],
  ])('should not blame USDA for the answer %s', async (status, message) => {
    await open('/log?meal=lunch');
    submit().click();
    (await expectSave()).flush(...refuse(status));

    await vi.waitFor(() => expect(text('entry-error')).toContain(message));
  });

  it.each([401, 409])('should check who is signed in after the answer %s', async (status) => {
    await open('/log?meal=lunch');
    submit().click();
    (await expectSave()).flush(...refuse(status));
    (await expectRequest('GET', '/api/session')).flush(...refuse(401));

    await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
    expect(find('entry-dialog')).toBeNull();
  });

  describe('Undo', () => {
    let entryUrl: string;
    const undo = () => {
      const button = find('undo')?.querySelector('button');
      button?.focus();
      button?.click();
    };
    const expectRemoval = () => expectRequest('DELETE', `${entryUrl}?userId=ana-id`);

    beforeEach(async () => {
      await open('/log?meal=lunch');
      submit().click();
      const request = await expectSave();
      entryUrl = request.request.url;
      answer(request);
      await vi.waitFor(() => expect(find('undo')).not.toBeNull());
    });

    it('should remove the entry just added', async () => {
      undo();
      (await expectRemoval()).flush(null);

      await vi.waitFor(() => expect(text('notice')).toBe('Removed from Lunch: Banana'));
      expect(find('undo')).toBeNull();
      expect(document.activeElement).toBe(find('notice')?.parentElement);
    });

    it('should say when it failed after another food was added', async () => {
      undo();
      const removal = await expectRemoval();
      await openFood();
      await chooseMeal('dinner');
      submit().click();
      answer(await expectSave());
      await vi.waitFor(() => expect(text('notice')).toContain('Added to Dinner'));

      removal.flush(...refuse(500));

      await vi.waitFor(() =>
        expect(text('notice')).toContain('Could not remove Banana from Lunch.'),
      );
    });

    it('should leave the focus where the user went meanwhile', async () => {
      undo();
      const removal = await expectRemoval();
      find('food-query')?.focus();
      removal.flush(null);

      await vi.waitFor(() => expect(text('notice')).toBe('Removed from Lunch: Banana'));
      expect(document.activeElement).toBe(find('food-query'));
    });

    it('should say when it failed, and try again', async () => {
      undo();
      (await expectRemoval()).flush(...refuse(500));
      await vi.waitFor(() =>
        expect(text('notice')).toBe('Could not remove Banana from Lunch. Try again.'),
      );

      undo();
      (await expectRemoval()).flush(null);

      await vi.waitFor(() => expect(text('notice')).toBe('Removed from Lunch: Banana'));
    });
  });
});
