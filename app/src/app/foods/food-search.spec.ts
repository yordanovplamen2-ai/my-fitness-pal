import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Food } from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';

const URL = '/api/foods/search';
const SESSION = { userId: 'ana-id', email: 'ana@example.com', consented: true };

function createFood(name: string, changes: Partial<Food> = {}): Food {
  return {
    id: name,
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
        provideHttpClient(),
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
    const left = harness.navigateByUrl('/progress');
    await left;

    finishTyping();
    await harness.fixture.whenStable();

    http.expectNone(URL);
  });

  it('should credit USDA', () => {
    expect(text('food-source')).toContain(
      'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central, 2019.',
    );
    expect(find('food-source')?.querySelector('a')?.href).toBe('https://fdc.nal.usda.gov/');
  });
});
