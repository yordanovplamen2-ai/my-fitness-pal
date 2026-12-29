import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  addUpFoods,
  type ChangeEntryFoodsRequest,
  type Entry,
  type SavedMealFood,
} from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';

const PATH = '/api/entries/dish-id/foods';
const BREAD: SavedMealFood = {
  ...{ calories: 250, protein: 9, carbs: 45, fat: 3 },
  ...{ fibre: null, sugar: null, saturatedFat: null, salt: 1.1 },
  // Deleted since it was logged.
  foodId: null,
  name: 'Bread',
  servings: [{ name: 'slice', grams: 40 }],
  ...{ amount: 1, serving: 'slice', grams: 40 },
};
const JAM: SavedMealFood = {
  ...{ ...BREAD, calories: 200, foodId: 'jam-id', name: 'Jam', servings: [] },
  ...{ amount: 20, serving: null, grams: 20 },
};
const whole = addUpFoods([BREAD, JAM], { portions: 0.5, cookedGrams: null });
const ENTRY: Entry = {
  ...{ id: 'dish-id', meal: 'lunch', foodId: null, savedMealId: 'saved-id', isSavedMeal: true },
  ...{ whole, name: 'Toast', amount: 0.5, serving: 'portion', grams: 60 },
  servings: [{ name: 'portion', grams: 120 }],
  // The foods have 140 kcal when each is rounded.
  nutrients: { ...whole.nutrients, calories: 141.4 },
};

describe('LoggedSavedMealPage', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const findAll = (testId: string) => [
    ...document.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`),
  ];
  const find = (testId: string) => findAll(testId).at(0) ?? null;
  const text = (testId: string) => find(testId)?.textContent.replace(/\s+/g, ' ').trim();
  const settle = () => harness.fixture.whenStable();
  const press = async (element: HTMLElement | null | undefined) => {
    const target = element?.querySelector('button') ?? element;
    target?.focus();
    target?.click();
    await settle();
  };
  const type = async (index: number, value: string) => {
    const field = findAll('food-amount')[index] as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await settle();
  };
  const save = () => press(find('logged-saved-meal-save'));
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));
  const refuse = (status: number) => [null, { status, statusText: 'Refused' }] as const;

  async function openPage(url = '/meals/lunch/entries/dish-id?day=2026-12-20'): Promise<void> {
    const opened = harness.navigateByUrl(url);
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({ userId: 'ana-id', consented: true });
    await opened;
  }

  async function open(): Promise<void> {
    await openPage();
    (await expectRequest('GET', PATH)).flush({ entry: ENTRY, foods: [BREAD, JAM] });
    await vi.waitFor(() => expect(find('logged-saved-meal-form')).not.toBeNull());
    await settle();
  }

  beforeEach(async () => {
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

  it('should change the amounts for this entry, and go back to the meal', async () => {
    await open();
    expect(text('logged-saved-meal-title')).toBe('Change the foods in Toast');
    expect(text('logged-saved-meal-form')).not.toContain('no longer be found');
    // As in the diary, until something changes.
    expect(text('logged-saved-meal-total')).toBe('141 kcal in total');
    await type(0, '2');
    expect(text('logged-saved-meal-total')).toBe('240 kcal in total');

    await save();
    const request = await expectRequest('PUT', PATH);
    expect(request.request.body).toEqual({
      userId: 'ana-id',
      basedOn: [
        { name: 'Bread', amount: 1, serving: 'slice' },
        { name: 'Jam', amount: 20, serving: null },
      ],
      amounts: [
        { amount: 2, serving: 'slice' },
        { amount: 20, serving: null },
      ],
      attempts: [],
    } satisfies ChangeEntryFoodsRequest);
    const changed = { ...ENTRY, nutrients: { ...ENTRY.nutrients, calories: 240 } };
    request.flush(changed);

    (await expectRequest('GET', '/api/entries?day=2026-12-20')).flush({ entries: [changed] });
    await vi.waitFor(() => expect(text('meal-total')).toBe('240 kcal in total'));
    expect(TestBed.inject(Router).url).toBe('/meals/lunch?day=2026-12-20');
    expect(text('notice')).toBe('Changed: Toast');
    expect(document.activeElement).toBe(find('meal-title'));
  });

  it('should leave out a food, but not all of them', async () => {
    await open();
    await press(findAll('remove-food')[0]);
    expect(document.activeElement?.textContent).toBe('Foods');
    expect(text('logged-saved-meal-total')).toBe('40 kcal in total');
    await save();
    const { request } = await expectRequest('PUT', PATH);
    expect((request.body as ChangeEntryFoodsRequest).amounts).toEqual([
      null,
      { amount: 20, serving: null },
    ]);

    await press(find('remove-food'));

    expect(text('logged-saved-meal-foods-problem')).toContain('Keep at least one food.');
  });

  it('should not save an amount that is not valid', async () => {
    await open();
    await type(1, '0');
    await save();
    expect(document.activeElement).toBe(findAll('food-amount')[1]);

    await type(1, '4990');
    expect(text('logged-saved-meal-foods-problem')).toContain('more than 5 kg');
    await save();

    http.expectNone(({ method }) => method === 'PUT');
  });

  it('should keep what was typed when saving fails', async () => {
    await open();
    await type(0, '3');
    await save();
    (await expectRequest('PUT', PATH)).flush(...refuse(500));

    await vi.waitFor(() =>
      expect(text('logged-saved-meal-error')).toBe('Could not save this change. Try again.'),
    );
    expect((find('food-amount') as HTMLInputElement).value).toBe('3');

    // It can have been stored without an answer.
    await type(0, '4');
    await save();
    const { request } = await expectRequest('PUT', PATH);
    const jam = { amount: 20, serving: null };
    expect(request.body).toMatchObject({
      amounts: [{ amount: 4, serving: 'slice' }, jam],
      attempts: [[{ amount: 3, serving: 'slice' }, jam]],
    });
  });

  it('should show what another device changed when the user wants that', async () => {
    await open();
    await type(0, '3');
    await save();
    (await expectRequest('PUT', PATH)).flush(...refuse(412));
    await vi.waitFor(() => expect(find('load-changed-entry')).not.toBeNull());

    void press(find('load-changed-entry'));
    (await expectRequest('GET', PATH)).flush({ entry: ENTRY, foods: [JAM] });

    await vi.waitFor(() => expect(findAll('food-amount')).toHaveLength(1));
    expect(find('logged-saved-meal-error')).toBeNull();
  });

  it('should say when the entry is gone, before and while saving', async () => {
    await open();
    await save();
    (await expectRequest('PUT', PATH)).flush(...refuse(404));

    await vi.waitFor(() =>
      expect(text('logged-saved-meal-missing')).toBe('This is no longer in your diary.'),
    );
  });

  it('should say when there is no such entry', async () => {
    await openPage();
    (await expectRequest('GET', PATH)).flush(...refuse(404));

    await vi.waitFor(() => expect(find('logged-saved-meal-missing')).not.toBeNull());
  });

  it('should try again when it could not be loaded', async () => {
    await openPage();
    (await expectRequest('GET', PATH)).flush(...refuse(500));
    await vi.waitFor(() => expect(find('logged-saved-meal-load-error')).not.toBeNull());

    void press(find('try-again'));
    (await expectRequest('GET', PATH)).flush({ entry: ENTRY, foods: [BREAD] });

    await vi.waitFor(() => expect(findAll('food-amount')).toHaveLength(1));
  });

  it('should not exist for an unknown meal', async () => {
    await openPage('/meals/brunch/entries/dish-id');

    await vi.waitFor(() => expect(find('not-found')).not.toBeNull());
  });
});
