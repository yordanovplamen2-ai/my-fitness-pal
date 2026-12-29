import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { FoundFood } from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';
import { answerEmptyDiary } from './answer-empty-diary';

const URL = '/api/foods/search';
const SESSION = { userId: 'ana-id', email: 'ana@example.com', consented: true };

function createFood(name: string, changes: Partial<FoundFood> = {}): FoundFood {
  return {
    id: name,
    addedBy: null,
    barcode: null,
    fromOpenFoodFacts: false,
    name,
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
    ...changes,
  };
}

describe('FoodSearch', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const find = (testId: string) => page().querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const text = (testId: string) => find(testId)?.textContent.replace(/\s+/g, ' ').trim();
  const names = () =>
    [...page().querySelectorAll('[data-testid="food-name"]')].map((name) => name.textContent);
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));
  const type = (query: string) => {
    const field = find('food-query') as HTMLInputElement;
    field.value = query;
    field.dispatchEvent(new Event('input'));
  };
  const finishTyping = () => vi.advanceTimersByTime(250);
  const expectSearch = async (query: string) => {
    const request = await expectRequest('POST', URL);
    expect(request.request.body).toEqual({ query });
    return request;
  };
  const search = async (query: string) => {
    type(query);
    finishTyping();
    return expectSearch(query);
  };
  const refuse = (status: number) => [null, { status, statusText: 'Refused' }] as const;
  const tryAgain = async () => {
    await vi.waitFor(() => expect(find('try-again')).not.toBeNull());
    find('try-again')?.querySelector('button')?.click();
  };

  beforeEach(async () => {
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
    const opened = harness.navigateByUrl('/log');
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush(SESSION);
    await opened;
    await vi.waitFor(() => expect(find('food-query')).not.toBeNull());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
    http.expectNone(URL);
  });

  it('should show each food with its first serving and the calories in it', async () => {
    (await search('ban')).flush({
      foods: [
        createFood('Banana'),
        createFood('Banana chips', { calories: 519, servings: [] }),
        createFood('Whole pizza', { calories: 266, servings: [{ name: 'pizza', grams: 853.5 }] }),
      ],
    });

    await vi.waitFor(() => expect(names()).toEqual(['Banana', 'Banana chips', 'Whole pizza']));
    expect(
      [...page().querySelectorAll('[data-testid="food"]')].map((food) =>
        [...food.children].map((part) => part.textContent.trim()),
      ),
    ).toEqual([
      ['Banana', 'medium (118 g)', '105 kcal'],
      ['Banana chips', '100 g', '519 kcal'],
      ['Whole pizza', 'pizza (853.5 g)', '2,270 kcal'],
    ]);
    expect(page().querySelector('[role="status"]')?.textContent).toContain('Foods found: 3');
  });

  it('should search once when the user stops typing', async () => {
    type('b');
    vi.advanceTimersByTime(200);
    type('ba');
    vi.advanceTimersByTime(200);
    http.expectNone(URL);

    type(' ban ');
    finishTyping();

    (await expectSearch('ban')).flush({ foods: [] });
  });

  it('should ignore a late answer to an earlier search', async () => {
    const earlier = await search('ban');
    const later = await search('egg');

    later.flush({ foods: [createFood('Egg, raw')] });
    await vi.waitFor(() => expect(names()).toEqual(['Egg, raw']));
    earlier.flush({ foods: [createFood('Banana')] });
    await harness.fixture.whenStable();

    expect(names()).toEqual(['Egg, raw']);
  });

  it('should keep the foods while the next search loads', async () => {
    (await search('ban')).flush({ foods: [createFood('Banana')] });
    await vi.waitFor(() => expect(names()).toEqual(['Banana']));

    const next = await search('bana');
    await vi.waitFor(() => expect(find('foods')?.ariaBusy).toBe('true'));
    expect(names()).toEqual(['Banana']);

    next.flush({ foods: [] });
    await vi.waitFor(() => expect(names()).toEqual([]));
  });

  it('should say when nothing was found', async () => {
    (await search('qwxz')).flush({ foods: [] });

    await vi.waitFor(() =>
      expect(text('no-foods')).toBe(
        'No food matches "qwxz". Check the spelling, or try a more general word.',
      ),
    );
  });

  it('should say that it is loading, also after nothing was found', async () => {
    const first = await search('qwxz');
    await vi.waitFor(() => expect(page().querySelector('[aria-label="Loading"]')).not.toBeNull());
    first.flush({ foods: [] });
    await vi.waitFor(() => expect(find('no-foods')).not.toBeNull());
    expect(page().querySelector('[aria-label="Loading"]')).toBeNull();

    const next = await search('ban');
    await vi.waitFor(() => expect(page().querySelector('[aria-label="Loading"]')).not.toBeNull());
    next.flush({ foods: [createFood('Banana')] });
    await vi.waitFor(() => expect(names()).toEqual(['Banana']));
  });

  it('should clear the foods with the field, without a search', async () => {
    (await search('ban')).flush({ foods: [createFood('Banana')] });
    await vi.waitFor(() => expect(names()).toEqual(['Banana']));

    type('  ');
    vi.advanceTimersByTime(0);

    await vi.waitFor(() => expect(find('foods')).toBeNull());
    expect(find('no-foods')).toBeNull();
  });

  it('should try again when the search failed', async () => {
    (await search('ban')).flush(...refuse(500));
    await vi.waitFor(() =>
      expect(text('food-search-error')).toContain('Could not search for foods.'),
    );

    await tryAgain();
    await vi.waitFor(() => expect(text('food-search-error')).toContain('Loading'));
    (await expectSearch('ban')).flush({ foods: [createFood('Banana')] });

    await vi.waitFor(() => expect(names()).toEqual(['Banana']));
    expect(find('food-search-error')).toBeNull();
    expect(document.activeElement).toBe(find('food-query'));
  });

  it('should replace the error with the answer to another search', async () => {
    (await search('ban')).flush(...refuse(500));
    await vi.waitFor(() => expect(find('food-search-error')).not.toBeNull());

    (await search('egg')).flush({ foods: [createFood('Egg, raw')] });

    await vi.waitFor(() => expect(names()).toEqual(['Egg, raw']));
    expect(find('food-search-error')).toBeNull();
  });

  it('should lead to the sign-in when the session has ended', async () => {
    (await search('ban')).flush(...refuse(401));
    await tryAgain();
    (await expectRequest('GET', '/api/session')).flush(...refuse(401));

    await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
  });

  it('should keep the error when it cannot be checked who is signed in', async () => {
    (await search('ban')).flush(...refuse(401));
    await tryAgain();
    await vi.waitFor(() => expect(text('food-search-error')).toContain('Loading'));
    (await expectRequest('GET', '/api/session')).flush(...refuse(500));

    await vi.waitFor(() =>
      expect(text('food-search-error')).toContain('Could not search for foods.'),
    );
  });

  it('should not search after the page was left', async () => {
    type('ban');
    const left = harness.navigateByUrl('/settings');
    await left;

    finishTyping();
    await harness.fixture.whenStable();

    http.expectNone(URL);
  });

  it('should show who added a food, but not for our own foods', async () => {
    (await search('ban')).flush({
      foods: [
        createFood('Banana'),
        createFood('Banitsa', { addedBy: 'other' }),
        createFood('Bandy pie', { addedBy: 'me' }),
      ],
    });

    await vi.waitFor(() => expect(names()).toHaveLength(3));
    const notes = [...page().querySelectorAll('[data-testid="food"]')].map((food) =>
      food.querySelector('[data-testid="food-note"]')?.textContent.trim(),
    );
    expect(notes).toEqual([undefined, 'Added by a user', 'Added by you']);
  });

  it('should show a name as text, never as HTML', async () => {
    const name = '<img src="x" data-testid="injected">';
    (await search('img')).flush({ foods: [createFood(name, { addedBy: 'other' })] });

    await vi.waitFor(() => expect(names()).toEqual([name]));
    expect(find('injected')).toBeNull();
  });

  it('should still offer more foods when only other users have added matches', async () => {
    (await search('guava')).flush({ foods: [createFood('Guava', { addedBy: 'other' })] });

    await vi.waitFor(() => expect(names()).toEqual(['Guava']));
    expect(find('search-more')).not.toBeNull();
    expect(find('add-missing-food')).not.toBeNull();
    expect(find('no-foods')).toBeNull();

    (await search('ban')).flush({
      foods: [createFood('Banana'), createFood('Ban', { addedBy: 'other' })],
    });
    await vi.waitFor(() => expect(names()).toEqual(['Banana', 'Ban']));
    expect(find('search-more')).toBeNull();
  });

  describe('Adding a missing food', () => {
    const inBody = (testId: string) =>
      document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    const fieldValue = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
    const expectSave = (path: string) =>
      vi.waitFor(() =>
        http.expectOne(({ method, url }) => method === 'PUT' && url.startsWith(`/api/${path}/`)),
      );
    const findNothing = async (url: string) => {
      vi.useRealTimers();
      await harness.navigateByUrl(url);
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      (await search('lyutenitsa')).flush({ foods: [] });
      vi.useRealTimers();
      await vi.waitFor(() => expect(find('add-missing-food')).not.toBeNull());
    };
    const openForm = async () => {
      find('add-missing-food')?.querySelector('button')?.click();
      await vi.waitFor(() => expect(find('food-form')).not.toBeNull());
    };

    it('should start with the typed name, and ask for the amount for the same meal and day', async () => {
      await findNothing('/log?meal=dinner&day=2026-12-20');
      await openForm();
      expect(fieldValue('food-name')).toBe('lyutenitsa');
      expect(text('food-search-title')).toBe('Add a food');
      expect(text('chosen-meal')).toBe('Adding to Dinner');
      expect(document.activeElement).toBe(find('food-search-title'));
      for (const [name, value] of Object.entries({
        calories: '60',
        protein: '1',
        carbs: '9',
        fat: '2',
      })) {
        const input = document.getElementById(`food-${name}`) as HTMLInputElement;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
      await harness.fixture.whenStable();
      find('food-save')?.querySelector('button')?.click();
      const save = await expectSave('my-foods');
      const added = createFood('lyutenitsa', { id: 'new-id' });
      expect(save.request.body).toMatchObject({ shared: false, copyOf: null });
      save.flush({ ...added, revision: 'first' });
      (await expectSearch('lyutenitsa')).flush({ foods: [added] });

      await vi.waitFor(() => expect(inBody('entry-dialog')).not.toBeNull());
      await vi.waitFor(() => expect(names()).toEqual(['lyutenitsa']));
      expect(find('food-form')).toBeNull();
      expect(fieldValue('food-query')).toBe('lyutenitsa');
      inBody('entry-submit')?.querySelector('button')?.click();
      expect((await expectSave('entries')).request.body).toMatchObject({
        foodId: 'new-id',
        meal: 'dinner',
        day: '2026-12-20',
      });
    });

    it('should return to the search when cancelled', async () => {
      await findNothing('/log?meal=dinner');
      await openForm();

      find('food-cancel')?.querySelector('button')?.click();

      await vi.waitFor(() => expect(find('add-missing-food')).not.toBeNull());
      expect(fieldValue('food-query')).toBe('lyutenitsa');
      expect(document.activeElement).toBe(find('food-query'));
      expect(text('chosen-meal')).toBe('Adding to Dinner');
    });

    const saveFood = async () => {
      await findNothing('/log');
      await openForm();
      for (const name of ['calories', 'protein', 'carbs', 'fat']) {
        const input = document.getElementById(`food-${name}`) as HTMLInputElement;
        input.value = '0';
        input.dispatchEvent(new Event('input'));
      }
      await harness.fixture.whenStable();
      find('food-save')?.querySelector('button')?.click();
      return expectSave('my-foods');
    };

    it('should open the added food when another device changed it', async () => {
      const save = await saveFood();
      save.flush(null, { status: 412, statusText: 'Refused' });
      await vi.waitFor(() => expect(find('load-changed-food')).not.toBeNull());

      find('load-changed-food')?.querySelector('button')?.click();

      const id = save.request.url.split('/').at(-1);
      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe(`/my-foods?food=${id}`));
    });

    it('should search again when the form is closed after a save without an answer', async () => {
      (await saveFood()).error(new ProgressEvent('error'));
      await vi.waitFor(() => expect(find('food-form-error')).not.toBeNull());

      find('food-cancel')?.querySelector('button')?.click();
      (await expectSearch('lyutenitsa')).flush({ foods: [createFood('lyutenitsa')] });

      await vi.waitFor(() => expect(names()).toEqual(['lyutenitsa']));
    });

    it('should not be offered when a food was found', async () => {
      (await search('ban')).flush({ foods: [createFood('Banana')] });

      await vi.waitFor(() => expect(names()).toEqual(['Banana']));
      expect(find('add-missing-food')).toBeNull();
    });
  });

  it('should credit USDA', () => {
    expect(text('food-source')).toContain(
      'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central, 2019.',
    );
    expect(find('food-source')?.querySelector('a')?.href).toBe('https://fdc.nal.usda.gov/');
  });
});
