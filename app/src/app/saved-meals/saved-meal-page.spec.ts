import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type {
  FoundFood,
  SavedMeal,
  SavedMealFood,
  SaveSavedMealRequest,
} from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';

const LIST = '/api/saved-meals';
const NUTRIENTS = {
  ...{ calories: 250, protein: 9, carbs: 45, fat: 3 },
  ...{ fibre: null, sugar: null, saturatedFat: null, salt: 1.1 },
};
const BREAD: SavedMealFood = {
  ...NUTRIENTS,
  foodId: 'bread-id',
  name: 'Bread',
  servings: [{ name: 'slice', grams: 40 }],
  amount: 2,
  serving: 'slice',
  grams: 80,
};
const JAM: SavedMealFood = {
  ...{ ...NUTRIENTS, calories: 200, foodId: null, name: 'Jam', servings: [] },
  ...{ amount: 20, serving: null, grams: 20 },
};
const EGG: FoundFood = {
  ...{ ...NUTRIENTS, calories: 150, id: 'egg-id', name: 'Egg' },
  servings: [{ name: 'medium', grams: 50 }],
  ...{ addedBy: null, barcode: null, fromOpenFoodFacts: false },
};
const USUAL: SavedMeal = { id: 'usual-id', name: 'Usual', revision: 'first', foods: [BREAD, JAM] };

describe('SavedMealPage', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  // The dialog is a child of the body.
  const findAll = (testId: string) => [
    ...document.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`),
  ];
  const find = (testId: string) => findAll(testId).at(0) ?? null;
  const read = (element?: Element | null) => element?.textContent.replace(/\s+/g, ' ').trim();
  const text = (testId: string) => read(find(testId));
  const settle = () => harness.fixture.whenStable();
  const click = (element: HTMLElement | null | undefined) => {
    const target = element?.querySelector('button') ?? element;
    target?.focus();
    target?.click();
  };
  const press = (testId: string) => click(find(testId));
  const type = async (element: HTMLElement | null, value: string) => {
    const field = element as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(new Event('blur'));
    await settle();
  };
  const choose = async (element: HTMLElement, option: number) => {
    const field = element as HTMLSelectElement;
    field.selectedIndex = option;
    field.dispatchEvent(new Event('change'));
    await settle();
  };
  const amounts = () => findAll('food-amount').map((field) => (field as HTMLInputElement).value);
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));
  const expectSave = () => vi.waitFor(() => http.expectOne(({ method }) => method === 'PUT'));
  const bodyOf = ({ request }: Awaited<ReturnType<typeof expectSave>>) =>
    request.body as SaveSavedMealRequest;
  const refuse = (status: number) => [null, { status, statusText: 'Refused' }] as const;

  async function openPage(url: string): Promise<void> {
    const opened = harness.navigateByUrl(url);
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({ userId: 'ana-id', consented: true });
    await opened;
  }

  async function edit(): Promise<void> {
    await openPage('/saved-meals/usual-id');
    (await expectRequest('GET', LIST)).flush({ savedMeals: [USUAL] });
    await vi.waitFor(() => expect(find('saved-meal-form')).not.toBeNull());
    await settle();
  }

  async function startNew(): Promise<void> {
    await openPage('/saved-meals/new');
    await vi.waitFor(() => expect(find('saved-meal-form')).not.toBeNull());
    await settle();
  }

  async function addEgg(): Promise<void> {
    const field = find('picker-query') as HTMLInputElement;
    field.value = 'egg';
    field.dispatchEvent(new Event('input'));
    (await expectRequest('POST', '/api/foods/search')).flush({ foods: [EGG] });
    await vi.waitFor(() => expect(find('food')).not.toBeNull());
    press('food');
    await vi.waitFor(() => expect(find('food')).toBeNull());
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

  it('should create one with a name and foods, and show it under My foods', async () => {
    await startNew();
    expect(text('saved-meal-title')).toBe('Create a saved meal');
    await type(find('saved-meal-name'), 'Eggs');
    await addEgg();
    expect(document.activeElement).toBe(find('food-amount'));
    expect(amounts()).toEqual(['1']);
    await type(find('food-amount'), '2,5');
    expect(text('saved-meal-total')).toBe('188 kcal in total');

    press('saved-meal-save');
    const save = await expectSave();

    expect(bodyOf(save)).toMatchObject({ userId: 'ana-id', basedOn: null, name: 'Eggs' });
    const { id, name, servings } = EGG;
    expect(bodyOf(save).foods).toEqual([
      {
        ...NUTRIENTS,
        calories: 150,
        foodId: id,
        name,
        servings,
        amount: 2.5,
        serving: 'medium',
        grams: 125,
      },
    ]);
    save.flush({ ...USUAL, name: 'Eggs' });
    (await expectRequest('GET', '/api/my-foods')).flush({ foods: [] });
    (await expectRequest('GET', LIST)).flush({ savedMeals: [{ ...USUAL, name: 'Eggs' }] });
    await vi.waitFor(() => expect(text('saved-meal')).toContain('EggsBread, Jam240 kcal'));
    expect(text('my-foods-status')).toBe('Saved: Eggs');
    expect(find('saved-meal')?.getAttribute('href')).toBe('/saved-meals/usual-id');
  });

  it('should start with a meal of the diary, and go back to it', async () => {
    await openPage('/saved-meals/new?from=lunch&day=2026-12-20');
    (await expectRequest('GET', `${LIST}/from-diary?day=2026-12-20&meal=lunch`)).flush({
      foods: [BREAD, JAM],
    });

    await vi.waitFor(() => expect(amounts()).toEqual(['2', '20']));
    expect(findAll('saved-meal-food').map((row) => read(row.querySelector('.name')))).toEqual([
      'Bread',
      'Jam',
    ]);
    expect(findAll('food-gone')).toHaveLength(1);
    await settle();

    press('saved-meal-cancel');
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/meals/lunch?day=2026-12-20'));
  });

  it('should change the name, the amounts and the foods', async () => {
    await edit();
    expect((find('saved-meal-name') as HTMLInputElement).value).toBe('Usual');
    expect(text('saved-meal-total')).toBe('240 kcal in total');

    await choose(findAll('food-unit')[0], 1);
    expect(amounts()).toEqual(['80', '20']);
    click(findAll('remove-food')[1]);
    await settle();
    await type(find('saved-meal-name'), 'Toast');
    press('saved-meal-save');

    const save = await expectSave();
    expect(save.request.url).toBe(`${LIST}/usual-id`);
    expect(bodyOf(save)).toMatchObject({
      ...{ basedOn: 'first', attempts: [], name: 'Toast' },
      foods: [{ foodId: 'bread-id', amount: 80, serving: null, grams: 80 }],
    });
  });

  it('should say what is wrong before saving', async () => {
    await startNew();
    press('saved-meal-save');
    await settle();
    expect(text('saved-meal-name-problem')).toBe('Enter a name.');
    expect(text('saved-meal-foods-problem')).toBe('Add at least one food.');

    await type(find('saved-meal-name'), 'Eggs');
    await addEgg();
    await type(find('food-amount'), '1.500');
    expect(text('food-amount-problem')).toContain('up to 100');
    press('saved-meal-save');
    await vi.waitFor(() => expect(document.activeElement).toBe(find('food-amount')));

    await type(find('food-amount'), '100');
    await addEgg();
    expect(text('saved-meal-foods-problem')).toContain('more than 5 kg');
    press('saved-meal-save');
    await settle();
    http.expectNone(({ method }) => method === 'PUT');
  });

  it('should keep what was typed when saving fails, and name the lost attempt', async () => {
    await edit();
    await type(find('saved-meal-name'), 'First');
    press('saved-meal-save');
    const first = await expectSave();
    first.flush(...refuse(500));
    await vi.waitFor(() => expect(text('saved-meal-error')).toContain('Try again.'));

    await type(find('saved-meal-name'), 'Second');
    press('saved-meal-save');

    expect(bodyOf(await expectSave())).toMatchObject({
      ...{ name: 'Second', basedOn: 'first', attempts: [bodyOf(first).revision] },
    });
  });

  it('should keep foods that are gone when the user saves again', async () => {
    await edit();
    press('saved-meal-save');
    const refused = { error: 'Some foods do not exist', missing: ['bread-id'] };
    (await expectSave()).flush(refused, { status: 424, statusText: 'Refused' });
    await vi.waitFor(() => expect(text('saved-meal-error')).toContain('Save again'));
    expect(findAll('food-gone')).toHaveLength(2);

    press('saved-meal-save');

    expect(bodyOf(await expectSave()).foods).toEqual([{ ...BREAD, foodId: null }, JAM]);
  });

  it.each([
    [404, "This saved meal was deleted, so it can't be changed anymore."],
    [422, 'You have 100 saved meals'],
  ])('should explain the status %s', async (status, expected) => {
    await edit();
    press('saved-meal-save');
    (await expectSave()).flush(...refuse(status));

    await vi.waitFor(() => expect(text('saved-meal-error')).toContain(expected));
  });

  it('should show what another device saved when the user wants that', async () => {
    await edit();
    await type(find('saved-meal-name'), 'Mine');
    press('saved-meal-save');
    (await expectSave()).flush(...refuse(412));
    await vi.waitFor(() => expect(find('load-changed-saved-meal')).not.toBeNull());

    press('load-changed-saved-meal');
    (await expectRequest('GET', LIST)).flush({
      savedMeals: [{ ...USUAL, name: 'Theirs', revision: 'second' }],
    });

    await vi.waitFor(() =>
      expect((find('saved-meal-name') as HTMLInputElement).value).toBe('Theirs'),
    );
    expect(find('saved-meal-error')).toBeNull();
  });

  it('should ask before it deletes', async () => {
    await edit();
    press('delete-saved-meal');
    await vi.waitFor(() =>
      expect(text('delete-saved-meal-text')).toContain('What you logged stays in your diary'),
    );

    press('delete-saved-meal-confirm');
    const url = `${LIST}/usual-id?userId=ana-id`;
    (await expectRequest('DELETE', url)).flush(...refuse(500));
    await vi.waitFor(() => expect(find('delete-saved-meal-error')).not.toBeNull());
    press('delete-saved-meal-confirm');
    (await expectRequest('DELETE', url)).flush(null);

    (await expectRequest('GET', '/api/my-foods')).flush({ foods: [] });
    (await expectRequest('GET', LIST)).flush({ savedMeals: [] });
    await vi.waitFor(() => expect(text('my-foods-status')).toBe('Deleted: Usual'));
    await vi.waitFor(() => expect(text('saved-meal-list')).toContain('Save foods that you eat'));
  });

  it('should say when it does not exist', async () => {
    await openPage('/saved-meals/other-id');
    (await expectRequest('GET', LIST)).flush({ savedMeals: [USUAL] });

    await vi.waitFor(() => expect(text('saved-meal-missing')).toBe('This saved meal was deleted.'));
  });

  it('should try again when it could not be loaded', async () => {
    await openPage('/saved-meals/usual-id');
    (await expectRequest('GET', LIST)).flush(...refuse(500));
    await vi.waitFor(() => expect(find('saved-meal-load-error')).not.toBeNull());

    press('try-again');
    (await expectRequest('GET', LIST)).flush({ savedMeals: [USUAL] });

    await vi.waitFor(() => expect(amounts()).toEqual(['2', '20']));
  });
});
