import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  type Entry,
  type Food,
  nutrientsForAmount,
  type WholeSavedMeal,
} from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { AppLanguage } from '../core/app-language';
import { provideI18n } from '../core/i18n';

const BANANA: Food = {
  id: 'banana-id',
  name: 'Banana',
  calories: 89,
  protein: 1.09,
  carbs: 22.84,
  fat: 0.33,
  fibre: 2.6,
  sugar: null,
  saturatedFat: 0.112,
  salt: 0.003,
  servings: [{ name: 'medium', grams: 118 }],
};
const DAY_URL = '/api/entries?day=2026-12-28';

function createEntry(id: string, changes: Partial<Entry> = {}): Entry {
  const grams = changes.grams ?? 118;
  return {
    id,
    meal: 'breakfast',
    // Deleted since it was logged.
    foodId: null,
    savedMealId: null,
    isSavedMeal: false,
    whole: null,
    name: 'Banana',
    amount: 1,
    serving: 'medium',
    grams,
    servings: BANANA.servings,
    nutrients: nutrientsForAmount(BANANA, grams),
    ...changes,
  };
}

/** A saved meal of 350 g for one portion. */
const WHOLE: WholeSavedMeal = {
  ...{ portions: 1, cookedGrams: null, grams: 350 },
  nutrients: { ...nutrientsForAmount(BANANA, 350), calories: 767, incomplete: ['sugar'] },
};

const FIRST = createEntry('first');
const APPLE = createEntry('apple', { name: 'Apple', amount: 50, serving: null, grams: 50 });
const AT_LUNCH = createEntry('at-lunch', { meal: 'lunch', name: 'Egg' });

describe('MealPage', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  // The dialog is a child of the body.
  const find = (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  /** Reads the text, with a space between elements. */
  const read = (element: Element | null | undefined) =>
    element?.innerHTML
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const text = (testId: string) => read(find(testId));
  const entries = () => [...document.querySelectorAll('[data-testid="entry"]')].map(read);
  const press = (element: HTMLElement | null | undefined) => {
    element?.focus();
    element?.click();
  };
  const pressInEntry = (index: number, testId: string) =>
    press(document.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`).item(index));
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));
  const answerDay = async (day: readonly Entry[]) =>
    (await expectRequest('GET', DAY_URL)).flush({ entries: day });
  const refuse = (status: number) => [null, { status, statusText: 'Refused' }] as const;

  async function openPage(url: string): Promise<void> {
    const opened = harness.navigateByUrl(url);
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({
      userId: 'ana-id',
      email: 'ana@example.com',
      consented: true,
    });
    await opened;
  }

  async function open(day: readonly Entry[] = [FIRST, AT_LUNCH, APPLE]): Promise<void> {
    await openPage('/meals/breakfast');
    await answerDay(day);
    await vi.waitFor(() => expect(find('meal-total')).not.toBeNull());
  }

  async function openDialog(index: number): Promise<void> {
    pressInEntry(index, 'change-entry');
    await vi.waitFor(() => expect(find('entry-dialog')).not.toBeNull());
    await harness.fixture.whenStable();
  }

  async function type(value: string): Promise<void> {
    const field = find('amount') as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
  }

  const save = () => find('entry-submit')?.querySelector('button')?.click();
  const undo = () => press(find('undo')?.querySelector('button'));

  beforeEach(async () => {
    vi.stubEnv('TZ', 'Europe/Sofia');
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T12:00:00Z') });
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

  it('should show and change foods in Bulgarian, and in English when they have no other name', async () => {
    const servings = [{ name: 'medium', grams: 118, bg: { one: 'среден', many: 'средни' } }];
    const banana = { nameBg: 'Банан', servings, amount: 2, grams: 236 };
    await open([createEntry('first', banana), APPLE]);
    await TestBed.inject(AppLanguage).use('bg');
    await harness.fixture.whenStable();

    expect(entries()).toEqual(['Банан 2 средни (236 г) 210 ккал', 'Apple 50 г 45 ккал']);
    const names = [...document.querySelectorAll('[data-testid="entry"] .name')];
    expect(names.map((name) => name.getAttribute('lang'))).toEqual([null, 'en']);

    await openDialog(0);

    expect(document.querySelector('.p-dialog-title')?.textContent).toBe('Банан');
    expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-labelledby')).toBe(
      document.querySelector('.p-dialog-title')?.id,
    );
    expect(text('serving')).toContain('среден (118 г)');
  });

  it("should show the meal's entries and their total", async () => {
    await open();

    expect(text('meal-title')).toBe('Breakfast');
    expect(entries()).toEqual(['Banana 1 × medium (118 g) 105 kcal', 'Apple 50 g 45 kcal']);
    expect(text('meal-total')).toBe('150 kcal in total');
    expect(find('remove-entry')?.getAttribute('aria-label')).toBe('Remove Banana');
    expect(find('log-meal')?.getAttribute('href')).toBe('/log?meal=breakfast');
  });

  it('should show and change the entries of another day', async () => {
    await openPage('/meals/breakfast?day=2024-05-01');
    const request = () => expectRequest('GET', '/api/entries?day=2024-05-01');
    (await request()).flush({ entries: [FIRST] });
    await vi.waitFor(() => expect(entries()).toHaveLength(1));
    // More than a year ago.
    expect(find('log-meal')).toBeNull();
    expect(text('not-loggable')).toContain('up to a year');

    pressInEntry(0, 'remove-entry');
    (await expectRequest('DELETE', '/api/entries/first?userId=ana-id')).flush(null);
    (await request()).flush({ entries: [] });
    await vi.waitFor(() => expect(find('undo')).not.toBeNull());
    undo();
    (await expectRequest('POST', '/api/entries/first/restore')).flush(FIRST);
    (await request()).flush({ entries: [FIRST] });

    await vi.waitFor(() => expect(entries()).toHaveLength(1));
  });

  it('should say that nothing was logged', async () => {
    await open([AT_LUNCH]);

    expect(text('no-entries')).toBe('Nothing logged yet.');
    expect(text('meal-total')).toBe('0 kcal in total');
  });

  it('should not exist for an unknown meal', async () => {
    await openPage('/meals/brunch');

    await vi.waitFor(() => expect(find('not-found')).not.toBeNull());
  });

  it('should change the amount, also without the food', async () => {
    await open();
    await openDialog(0);
    expect((find('amount') as HTMLInputElement).value).toBe('1');
    expect(text('amount-calories')).toBe('105 kcal');
    await type('1,5');
    expect(text('amount-calories')).toBe('158 kcal');

    save();
    const request = await expectRequest('PATCH', '/api/entries/first');
    expect(request.request.body).toEqual({
      userId: 'ana-id',
      meal: 'breakfast',
      amount: 1.5,
      serving: 'medium',
    });
    const changed = createEntry('first', { amount: 1.5, grams: 177 });
    request.flush(changed);

    await vi.waitFor(() => expect(text('meal-total')).toBe('203 kcal in total'));
    expect(entries()[0]).toBe('Banana 1.5 × medium (177 g) 158 kcal');
    expect(text('notice')).toBe('Changed: Banana');
    await vi.waitFor(() => expect(document.activeElement).toBe(find('change-entry')));
    await answerDay([changed, AT_LUNCH, APPLE]);
  });

  it('should move an entry to another meal', async () => {
    await open([FIRST]);
    await openDialog(0);
    find('meal-dinner')?.querySelector('input')?.click();
    await harness.fixture.whenStable();

    save();
    (await expectRequest('PATCH', '/api/entries/first')).flush({ ...FIRST, meal: 'dinner' });

    await vi.waitFor(() => expect(text('notice')).toBe('Moved to Dinner: Banana'));
    expect(entries()).toEqual([]);
    expect(text('meal-total')).toBe('0 kcal in total');
    // The entry that opened the dialog is gone.
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(find('notice')?.closest('[role="status"]')),
    );
  });

  it('should start with the amount of the entry that is opened next', async () => {
    await open();
    await openDialog(0);
    await type('7');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await vi.waitFor(() => expect(find('entry-dialog')).toBeNull());

    await openDialog(1);

    expect((find('amount') as HTMLInputElement).value).toBe('50');
    expect((find('serving') as HTMLSelectElement).selectedOptions[0].textContent.trim()).toBe(
      'grams',
    );
  });

  it('should say when a change was not saved, and keep it', async () => {
    await open();
    await openDialog(0);
    await type('3');
    save();
    (await expectRequest('PATCH', '/api/entries/first')).flush(...refuse(500));

    await vi.waitFor(() =>
      expect(text('entry-error')).toBe('Could not save this change. Try again.'),
    );
    expect((find('amount') as HTMLInputElement).value).toBe('3');
    expect(text('meal-total')).toBe('150 kcal in total');
  });

  it('should close when the entry was removed elsewhere', async () => {
    await open();
    await openDialog(0);
    save();
    (await expectRequest('PATCH', '/api/entries/first')).flush(...refuse(404));

    await vi.waitFor(() => expect(text('notice')).toBe('Banana is no longer in your diary.'));
    expect(entries()).toEqual(['Apple 50 g 45 kcal']);
    await vi.waitFor(() => expect(find('entry-dialog')).toBeNull());
  });

  it('should remove an entry, and bring it back to its place', async () => {
    await open();
    pressInEntry(0, 'remove-entry');
    (await expectRequest('DELETE', '/api/entries/first?userId=ana-id')).flush(null);

    await vi.waitFor(() => expect(text('notice')).toBe('Removed from Breakfast: Banana Undo'));
    expect(entries()).toEqual(['Apple 50 g 45 kcal']);
    expect(text('meal-total')).toBe('45 kcal in total');
    expect(document.activeElement).toBe(find('notice')?.closest('[role="status"]'));
    await answerDay([AT_LUNCH, APPLE]);

    undo();
    const request = await expectRequest('POST', '/api/entries/first/restore');
    expect(request.request.body).toEqual({ userId: 'ana-id' });
    request.flush(FIRST);
    await answerDay([FIRST, AT_LUNCH, APPLE]);

    await vi.waitFor(() => expect(text('meal-total')).toBe('150 kcal in total'));
    expect(entries()[0]).toContain('Banana');
    expect(text('notice')).toBe('Back in Breakfast: Banana');
  });

  it('should say when removing failed, and keep the entry', async () => {
    await open();
    pressInEntry(0, 'remove-entry');
    (await expectRequest('DELETE', '/api/entries/first?userId=ana-id')).flush(...refuse(500));

    await vi.waitFor(() => expect(text('notice')).toBe('Could not remove Banana. Try again.'));
    expect(entries()).toHaveLength(2);
    expect(document.activeElement).toBe(find('remove-entry'));
  });

  it('should say when undo failed, and try again', async () => {
    await open([FIRST]);
    pressInEntry(0, 'remove-entry');
    (await expectRequest('DELETE', '/api/entries/first?userId=ana-id')).flush(null);
    await vi.waitFor(() => expect(find('undo')).not.toBeNull());
    await answerDay([]);

    undo();
    (await expectRequest('POST', '/api/entries/first/restore')).flush(...refuse(500));
    await vi.waitFor(() =>
      expect(text('notice')).toBe('Could not bring back Banana. Try again. Undo'),
    );

    undo();
    (await expectRequest('POST', '/api/entries/first/restore')).flush(...refuse(404));
    await vi.waitFor(() => expect(text('notice')).toBe('Banana is no longer in your diary.'));
  });

  it('should send one request for a double tap on Remove', async () => {
    await open();
    pressInEntry(0, 'remove-entry');
    pressInEntry(0, 'remove-entry');

    (await expectRequest('DELETE', '/api/entries/first?userId=ana-id')).flush(null);

    await vi.waitFor(() => expect(find('undo')).not.toBeNull());
  });

  it('should lead to the sign-in when the session has ended', async () => {
    await open();
    pressInEntry(0, 'remove-entry');
    (await expectRequest('DELETE', '/api/entries/first?userId=ana-id')).flush(...refuse(401));
    (await expectRequest('GET', '/api/session')).flush(...refuse(401));

    await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
  });

  it('should try again when it could not be loaded', async () => {
    await openPage('/meals/breakfast');
    (await expectRequest('GET', DAY_URL)).flush(...refuse(500));
    await vi.waitFor(() => expect(text('meal-error')).toContain('Could not load this meal.'));

    find('try-again')?.querySelector('button')?.click();
    await answerDay([FIRST]);

    await vi.waitFor(() => expect(entries()).toHaveLength(1));
    expect(document.activeElement).toBe(find('meal-title'));
  });

  it('should show a saved meal in portions, and change only these', async () => {
    await open([
      createEntry('usual', {
        ...{ name: 'Usual', isSavedMeal: true, savedMealId: 'usual-id' },
        ...{ amount: 1, serving: 'portion', grams: 350 },
        servings: [{ name: 'portion', grams: 350 }],
        whole: WHOLE,
        nutrients: WHOLE.nutrients,
      }),
    ]);
    expect(entries()[0]).toContain('1 × portion');
    expect(entries()[0]).not.toContain('350');

    await openDialog(0);
    const units = [...(find('serving')?.querySelectorAll('option') ?? [])].map(read);
    expect(units).toEqual(['portion']);
    await type('0.5');
    // Half of 767, which is not exact per 100 g.
    expect(text('amount-calories')).toBe('384 kcal');
    save();

    const { request } = await expectRequest('PATCH', '/api/entries/usual');
    expect(request.body).toMatchObject({ amount: 0.5, serving: 'portion', meal: 'breakfast' });
  });

  it('should show and change a saved meal in grams of its cooked weight', async () => {
    const whole = { ...WHOLE, portions: 3, cookedGrams: 250 };
    await open([
      createEntry('dish', {
        ...{ name: 'Dish', isSavedMeal: true, savedMealId: 'dish-id', whole },
        ...{ amount: 125, serving: null, grams: 125 },
        servings: [{ name: 'portion', grams: 83.3333 }],
        nutrients: { ...WHOLE.nutrients, calories: 383.5 },
      }),
    ]);
    expect(entries()[0]).toBe('Dish 125 g 384 kcal');

    await openDialog(0);
    const units = [...(find('serving')?.querySelectorAll('option') ?? [])].map(read);
    expect(units).toEqual(['portion (83.3 g)', 'grams']);
    expect(text('amount-calories')).toBe('384 kcal');
    expect(find('change-foods')?.getAttribute('href')).toBe('/meals/breakfast/entries/dish');
    await type('250');
    expect(text('amount-calories')).toBe('767 kcal');
    // The link would lose the new amount.
    expect(find('change-foods')).toBeNull();
    expect(document.body.textContent).toContain('Save this first to change its foods.');
    // 5 kg before cooking.
    await type('3571.5');
    expect(text('amount-problem')).toContain('up to 3,571.4,');
  });

  it('should offer to change the foods only for a saved meal', async () => {
    await open();
    await openDialog(0);

    expect(find('change-foods')).toBeNull();
  });

  it('should start a saved meal with the foods of the meal, when there are some', async () => {
    await open();

    expect(find('save-meal')?.getAttribute('href')).toBe(
      '/saved-meals/new?from=breakfast&day=2026-12-28',
    );
  });

  it('should not offer to save an empty meal', async () => {
    await open([AT_LUNCH]);

    expect(find('save-meal')).toBeNull();
  });
});
