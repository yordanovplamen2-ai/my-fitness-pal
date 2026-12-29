import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type {
  Entry,
  FoundFood,
  MatchedPart,
  SavedMeal,
  SaveEntryRequest,
} from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';

const DAY = '2026-12-28';
const EGG: FoundFood = {
  ...{ id: 'egg-id', name: 'Egg, boiled', addedBy: null, barcode: null, fromOpenFoodFacts: false },
  ...{ calories: 155, protein: 12.6, carbs: 1.1, fat: 10.6 },
  ...{ fibre: null, sugar: null, saturatedFat: null, salt: null },
  servings: [{ name: 'large', grams: 50 }],
};
const RICE: FoundFood = { ...EGG, id: 'rice-id', name: 'White rice', calories: 130, servings: [] };
const STEW: SavedMeal = {
  ...{ id: 'stew-id', name: 'Stew', revision: 'r', portions: 2, cookedGrams: null },
  foods: [{ ...RICE, foodId: RICE.id, amount: 400, serving: null, grams: 400 }],
};

const part = (text: string, changes: Partial<MatchedPart> = {}): MatchedPart => ({
  ...{ text, name: text, amount: null, state: 'found', food: null, savedMeal: null },
  lastAmount: null,
  ...changes,
});
const EGGS = part('two eggs', { name: 'eggs', amount: { amount: 2, unit: null }, food: EGG });
const RICE_PART = part('200g rice', {
  ...{ name: 'rice', amount: { amount: 200, unit: 'g' }, food: RICE },
});
const UNKNOWN = part('qwxz', { state: 'unknown' });

describe('DescribePage', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const find = <T extends HTMLElement>(testId: string, index = 0) =>
    document.querySelectorAll<T>(`[data-testid="${testId}"]`)[index];
  const texts = (testId: string) =>
    [...document.querySelectorAll(`[data-testid="${testId}"]`)].map((element) =>
      element.textContent.replace(/\s+/g, ' ').trim(),
    );
  const settle = () => harness.fixture.whenStable();
  const click = async (testId: string, index = 0) => {
    const target = find(testId, index);
    (target.querySelector('button') ?? target).click();
    await settle();
  };
  const type = async (testId: string, value: string, index = 0) => {
    const field = find<HTMLInputElement>(testId, index);
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await settle();
  };
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));
  const expectSave = () =>
    vi.waitFor(() =>
      http.expectOne(({ method, url }) => method === 'PUT' && url.startsWith('/api/entries/')),
    );
  const refuse = (status: number) => [null, { status, statusText: 'Refused' }] as const;

  /** Reads a text whose answer has the given parts. */
  const read = async (...parts: MatchedPart[]) => {
    const text = parts.map((one) => one.text).join(', ');
    await type('description', text);
    await click('read-description');
    const request = await expectRequest('POST', '/api/foods/describe');
    expect(request.request.body).toEqual({ text, language: 'en' });
    request.flush({ parts });
    await vi.waitFor(() => expect(document.activeElement).toBe(find('draft-title')));
  };
  /** Answers a save as the API does. Returns the ID of the entry and what was sent. */
  const answerSave = async () => {
    const { request, flush } = await expectSave().then((test) => ({
      request: test.request,
      flush: (body: object) => test.flush(body),
    }));
    flush({});
    await settle();
    return { id: request.url.split('/').at(-1), body: request.body as SaveEntryRequest };
  };

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${DAY}T12:30:00`) });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes, withComponentInputBinding()),
        provideI18n(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    const opened = harness.navigateByUrl('/describe');
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({
      ...{ userId: 'ana-id', email: 'ana@example.com', consented: true, preselectMeal: true },
    });
    await opened;
    await vi.waitFor(() => expect(find('description')).toBeDefined());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should start with the focus on its title and a hint about the microphone', () => {
    expect(document.activeElement).toBe(find('describe-title'));
    expect(texts('description-hint')[0]).toContain('microphone on your keyboard');
  });

  it('should show each food with its amount and calories, and save nothing yet', async () => {
    await read(EGGS, RICE_PART);

    expect(texts('part-food')).toEqual(['Egg, boiled', 'White rice']);
    expect(texts('part-text')).toEqual(['You wrote: two eggs', 'You wrote: 200g rice']);
    expect(find<HTMLInputElement>('part-amount').value).toBe('2');
    expect(texts('part-calories')).toEqual(['155 kcal', '260 kcal']);
    expect(texts('draft-total')).toEqual(['Total: 415 kcal']);
    http.verify();
  });

  it('should add all with one tap, also when it is a double tap', async () => {
    await read(EGGS, RICE_PART);

    find('add-described').querySelector('button')?.click();
    await click('add-described');
    const eggs = await answerSave();
    const rice = await answerSave();

    expect(eggs.body).toEqual({
      ...{ userId: 'ana-id', day: DAY, meal: 'lunch' },
      ...{ foodId: EGG.id, amount: 2, serving: 'large' },
    });
    expect(rice.body).toMatchObject({ foodId: RICE.id, amount: 200, serving: null });
    await vi.waitFor(() => expect(texts('notice')[0]).toContain('added to Lunch: 2, 415 kcal'));
    expect(find<HTMLTextAreaElement>('description').value).toBe('');
    http.verify();

    await click('undo');
    for (const { id } of [eggs, rice]) {
      (await expectRequest('DELETE', `/api/entries/${id}?userId=ana-id`)).flush(null);
    }
    await vi.waitFor(() => expect(texts('notice')).toEqual(['Foods removed from Lunch: 2']));
  });

  it('should correct the amount and the unit', async () => {
    await read(EGGS);

    await type('part-amount', '3');
    expect(texts('part-calories')).toEqual(['233 kcal']);
    const unit = find<HTMLSelectElement>('part-unit');
    unit.selectedIndex = 1;
    unit.dispatchEvent(new Event('change'));
    await settle();
    expect(find<HTMLInputElement>('part-amount').value).toBe('150');

    await type('part-amount', '0');
    expect(texts('part-calories')).toEqual([]);
    expect(texts('part-amount-problem')[0]).toContain('up to 5,000');
    expect(find('part-amount').getAttribute('aria-invalid')).toBe('true');
    expect(find('add-described').querySelector('button')?.disabled).toBe(true);
  });

  it('should show what it assumed until the amount is changed', async () => {
    const lastAmount = { amount: 3, serving: 'large', grams: 150 };
    const milk = part('a cup of milk', { amount: { amount: 1, unit: 'cup' }, food: RICE });
    const unclear = part('1,500 g rice', { amount: { amount: null, unit: 'g' }, food: RICE });
    await read(part('egg', { food: EGG, lastAmount }), part('rice', { food: RICE }), milk, unclear);

    expect(texts('part-note')).toEqual([
      'You gave no amount, so this is your last one.',
      'You gave no amount, so this is 100 g.',
      'The weight of this volume is not known, so 1 ml counts as 1 g.',
      'This amount is not clear. Enter it here.',
    ]);
    expect(texts('part-calories')).toEqual(['233 kcal', '130 kcal', '312 kcal']);

    await type('part-amount', '150', 3);
    expect(texts('part-note')).toHaveLength(3);
  });

  it('should add the rest and keep a part without a match', async () => {
    await read(UNKNOWN, EGGS, part('tea', { state: 'skipped' }));
    expect(texts('part-food')).toEqual([
      'No match. Check the spelling, choose a food, or leave this out.',
      'Egg, boiled',
      expect.stringContaining('at most 20 foods'),
    ]);

    await click('add-described');
    await answerSave();

    await vi.waitFor(() =>
      expect(texts('part-text')).toEqual(['You wrote: qwxz', 'You wrote: tea']),
    );
    expect(texts('notice')[0]).toContain('added to Lunch: 1');
    http.verify();
  });

  it('should let the user choose a food, in the amount that was described', async () => {
    await read(part('two qwxz', { ...UNKNOWN, name: 'qwxz', amount: { amount: 2, unit: null } }));

    // The search starts at once, so that the page is not stable.
    void click('choose-food');
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('picker-query'));
    const search = await expectRequest('POST', '/api/foods/search');
    expect(search.request.body).toEqual({ query: 'qwxz' });
    search.flush({ foods: [EGG] });
    await vi.waitFor(() => expect(find('food')).toBeDefined());
    await click('food');

    expect(texts('part-food')).toEqual(['Egg, boiled']);
    expect(texts('part-calories')).toEqual(['155 kcal']);
    expect(document.activeElement).toBe(find('part-amount'));
    http.verify();
  });

  it('should ask for the last amount of a chosen food when none was described', async () => {
    await read(part('rice', { food: RICE }));
    void click('choose-food');
    (await expectRequest('POST', '/api/foods/search')).flush({ foods: [EGG] });
    await vi.waitFor(() => expect(find('food')).toBeDefined());
    await click('food');

    (await expectRequest('GET', '/api/foods/egg-id/last-amount')).flush({
      lastAmount: { amount: 3, serving: 'large', grams: 150 },
    });

    await vi.waitFor(() => expect(texts('part-calories')).toEqual(['233 kcal']));
  });

  it('should start the search with a name that it accepts', async () => {
    await read(part('x'.repeat(150), { state: 'unknown' }));

    void click('choose-food');

    const search = await expectRequest('POST', '/api/foods/search');
    expect(search.request.body).toEqual({ query: 'x'.repeat(100) });
  });

  it('should log a saved meal in portions', async () => {
    const third = { amount: 1 / 3, unit: null };
    await read(
      part('stew', { savedMeal: STEW }),
      part('a third', { savedMeal: STEW, amount: third }),
    );
    expect(texts('part-calories')).toEqual(['260 kcal', '86 kcal']);
    expect(texts('part-note')).toEqual(['You gave no amount, so this is one portion.']);

    await click('add-described');

    const { body } = await answerSave();
    await answerSave();
    expect(body).toMatchObject({ savedMealId: 'stew-id', amount: 1, serving: 'portion' });
    expect(body).not.toHaveProperty('foodId');
  });

  it('should count a food as added when only the answer was lost', async () => {
    await read(EGGS);
    await click('add-described');
    const save = await expectSave();
    const id = save.request.url.split('/').at(-1);

    save.flush(...refuse(500));
    const stored = { id, meal: 'lunch', foodId: EGG.id, savedMealId: null, amount: 2 };
    (await expectRequest('GET', `/api/entries?day=${DAY}`)).flush({
      entries: [{ ...stored, serving: 'large' } as Entry],
    });

    await vi.waitFor(() => expect(texts('notice')[0]).toContain('added to Lunch: 1'));
    expect(find('draft-title')).toBeUndefined();
  });

  it('should stop without an answer, keep the rest and try again with the same ID', async () => {
    await read(EGGS, RICE_PART, part('stew', { savedMeal: STEW }));
    await click('add-described');
    await answerSave();
    const lost = await expectSave();
    lost.flush(...refuse(500));
    (await expectRequest('GET', `/api/entries?day=${DAY}`)).flush(...refuse(500));

    await vi.waitFor(() => expect(texts('not-added')[0]).toContain('Could not add: 2'));
    expect(document.activeElement).toBe(find('draft-title'));
    expect(texts('part-food')).toEqual(['White rice', 'Stew']);
    expect(texts('part-problem')).toEqual(['Could not add this. Try again.']);
    http.verify();

    await click('add-described');
    const again = await expectSave();
    expect(again.request.url).toBe(lost.request.url);
    again.flush({});
    await answerSave();
    await vi.waitFor(() => expect(texts('notice')[0]).toContain('added to Lunch: 2'));
  });

  it('should remove a part from the diary that may be there before leaving it out', async () => {
    await read(EGGS);
    await click('add-described');
    const lost = await expectSave();
    lost.flush(...refuse(500));
    (await expectRequest('GET', `/api/entries?day=${DAY}`)).flush(...refuse(500));
    await vi.waitFor(() => expect(find('part-problem')).toBeDefined());

    await click('change-description');
    const removal = `${lost.request.url}?userId=ana-id`;
    (await expectRequest('DELETE', removal)).flush(...refuse(500));
    await vi.waitFor(() => expect(texts('describe-problem')[0]).toContain('may already be'));
    expect(find('part')).toBeDefined();

    await click('remove-part');
    (await expectRequest('DELETE', removal)).flush(null);
    await vi.waitFor(() => expect(document.activeElement).toBe(find('description')));
  });

  it('should go on after a food that is gone', async () => {
    await read(EGGS, RICE_PART);
    await click('add-described');
    (await expectSave()).flush(...refuse(404));
    await answerSave();

    await vi.waitFor(() => expect(texts('part-food')).toEqual(['Egg, boiled']));
    expect(texts('part-problem')[0]).toContain('no longer available');
    expect(texts('notice')[0]).toContain('added to Lunch: 1');
  });

  it('should go back to the text without the parts that were left out', async () => {
    await read(EGGS, UNKNOWN);
    await click('remove-part', 1);
    expect(document.activeElement).toBe(find('draft-title'));

    await click('change-description');

    expect(find<HTMLTextAreaElement>('description').value).toBe('two eggs');
    http.verify();
  });

  it('should keep the text and say so when it can not be read', async () => {
    await type('description', 'two eggs');
    await click('read-description');
    (await expectRequest('POST', '/api/foods/describe')).flush(...refuse(500));

    await vi.waitFor(() => expect(texts('describe-problem')[0]).toContain('Could not read this'));
    expect(find<HTMLTextAreaElement>('description').value).toBe('two eggs');
  });

  it.each([
    ['', 'describe-problem', 'Write at least one food.'],
    ['a'.repeat(501), 'too-long', 'This has 501 characters'],
  ])('should not send a text that is empty or too long', async (text, testId, problem) => {
    await type('description', text);
    await click('read-description');

    expect(texts(testId)[0]).toContain(problem);
    expect(document.activeElement).toBe(find('description'));
    http.verify();
  });

  it('should ask for a meal on another day before it adds something', async () => {
    await TestBed.inject(Router).navigateByUrl('/describe?day=2026-12-20');
    await read(EGGS);
    await click('add-described');

    expect(texts('meal-missing')).toEqual(['Choose a meal first.']);
    expect(document.activeElement).toBe(find('describe-meal'));
    http.verify();
  });

  it('should wait for a food that is being saved before it is left, and stay when that fails', async () => {
    await read(EGGS);
    await click('add-described');
    const left = TestBed.inject(Router).navigateByUrl('/not-a-page');
    (await expectSave()).flush(...refuse(500));
    (await expectRequest('GET', `/api/entries?day=${DAY}`)).flush({ entries: [] });

    expect(await left).toBe(false);
    await settle();
    expect(texts('part-problem')).toHaveLength(1);
    expect(await TestBed.inject(Router).navigateByUrl('/not-a-page')).toBe(true);
  });
});
