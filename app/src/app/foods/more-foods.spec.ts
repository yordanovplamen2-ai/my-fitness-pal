import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { UsdaFood } from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';
import { answerEmptyDiary } from './answer-empty-diary';

const SEARCH = '/api/foods/search';
const SEARCH_MORE = '/api/foods/search-more';
const GUAVA: UsdaFood = {
  usdaId: 2709216,
  name: 'Guava, raw',
  calories: 68,
  protein: 2.55,
  carbs: 14.32,
  fat: 0.95,
  fibre: null,
  sugar: null,
  saturatedFat: null,
  salt: null,
  servings: [{ name: 'fruit', grams: 55 }],
};

describe('MoreFoods', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  // The dialog is a child of the body.
  const find = (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const text = (testId: string) => find(testId)?.textContent.replace(/\s+/g, ' ').trim();
  const button = (testId: string) => find(testId)?.querySelector('button') as HTMLButtonElement;
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));
  const refuse = (status: number) => [null, { status, statusText: 'Refused' }] as const;
  const press = (testId: string) => {
    button(testId).focus();
    button(testId).click();
  };

  async function findNothing(query: string): Promise<void> {
    const field = find('food-query') as HTMLInputElement;
    field.value = query;
    field.dispatchEvent(new Event('input'));
    (await expectRequest('POST', SEARCH)).flush({ foods: [] });
    await vi.waitFor(() => expect(find('search-more')).not.toBeNull());
  }

  async function searchMore() {
    press('search-more');
    return expectRequest('POST', SEARCH_MORE);
  }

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
    const opened = harness.navigateByUrl('/log?meal=lunch');
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({
      userId: 'ana-id',
      email: 'ana@example.com',
      consented: true,
    });
    await opened;
    await vi.waitFor(() => expect(find('food-query')).not.toBeNull());
    await findNothing('guava');
  });

  afterEach(() => http.expectNone(SEARCH_MORE));

  it('should say that it has only English names instead of searching for Bulgarian ones', async () => {
    const field = find('food-query') as HTMLInputElement;
    field.value = 'гуава';
    field.dispatchEvent(new Event('input'));
    (await expectRequest('POST', SEARCH)).flush({ foods: [] });

    await vi.waitFor(() =>
      expect(text('more-foods-english')).toContain('foods have only English names'),
    );
    expect(find('search-more')).toBeNull();
  });

  it('should search only when asked, and once for a double tap', async () => {
    http.expectNone(SEARCH_MORE);

    button('search-more').click();
    const request = await searchMore();

    expect(request.request.body).toEqual({ query: 'guava' });
    expect(document.querySelector('[aria-label="Loading"]')).not.toBeNull();
    expect(document.activeElement).toBe(button('search-more'));
    request.flush({ foods: [] });
  });

  it('should list the foods, announce them and move the focus to them', async () => {
    (await searchMore()).flush({ foods: [GUAVA] });

    await vi.waitFor(() => expect(text('food')).toBe('Guava, rawfruit (55 g)37 kcal'));
    expect(text('more-foods-status')).toBe('Foods found: 1');
    expect(find('more-foods-status')?.closest('[role="status"]')).not.toBeNull();
    expect(find('search-more')).toBeNull();
    await vi.waitFor(() => expect(document.activeElement).toBe(find('more-foods-title')));
  });

  it('should leave the focus where the user went meanwhile', async () => {
    const request = await searchMore();
    find('food-query')?.focus();
    request.flush({ foods: [GUAVA] });

    await vi.waitFor(() => expect(find('food')).not.toBeNull());
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(find('food-query'));
  });

  it('should say when that database has nothing either', async () => {
    (await searchMore()).flush({ foods: [] });

    await vi.waitFor(() =>
      expect(text('more-foods-status')).toBe(
        'The larger database has no match for "guava" either. Try another word, or log a similar food.',
      ),
    );
  });

  it('should ask again for another search', async () => {
    (await searchMore()).flush({ foods: [GUAVA] });
    await vi.waitFor(() => expect(find('food')).not.toBeNull());

    await findNothing('pitaya');

    expect(find('food')).toBeNull();
    (await searchMore()).flush({ foods: [] });
  });

  it.each([
    [429, 'The larger database was searched too often. Try again in an hour'],
    [503, 'The larger database is not available right now.'],
    [502, 'Could not search the larger database. Try again'],
    [0, 'Could not search the larger database. Try again'],
  ])('should say what is wrong after the answer %s, and try again', async (status, message) => {
    const request = await searchMore();
    if (status) {
      request.flush(...refuse(status));
    } else {
      request.error(new ProgressEvent('error'));
    }
    await vi.waitFor(() => expect(text('more-foods-error')).toContain(message));
    await vi.waitFor(() => expect(document.activeElement).toBe(find('more-foods-title')));

    press('try-again');
    const retried = await expectRequest('POST', SEARCH_MORE);
    await vi.waitFor(() => expect(text('more-foods-error')).toContain('Loading'));
    expect(document.activeElement).toBe(button('try-again'));
    retried.flush({ foods: [GUAVA] });

    await vi.waitFor(() => expect(find('food')).not.toBeNull());
    expect(find('more-foods-error')).toBeNull();
  });

  it('should lead to the sign-in when the session has ended', async () => {
    (await searchMore()).flush(...refuse(401));
    await vi.waitFor(() => expect(find('try-again')).not.toBeNull());
    press('try-again');
    (await expectRequest('GET', '/api/session')).flush(...refuse(401));

    await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
  });

  describe('Logging', () => {
    const expectSave = () =>
      vi.waitFor(() =>
        http.expectOne(({ method, url }) => method === 'PUT' && /entries/.test(url)),
      );

    beforeEach(async () => {
      (await searchMore()).flush({ foods: [GUAVA] });
      await vi.waitFor(() => expect(find('food')).not.toBeNull());
      find('food')?.click();
      await vi.waitFor(() => expect(find('entry-dialog')).not.toBeNull());
      await harness.fixture.whenStable();
      button('entry-submit').click();
    });

    it("should send USDA's ID and no nutrients", async () => {
      const request = await expectSave();

      expect(request.request.body).toEqual({
        userId: 'ana-id',
        day: expect.any(String) as string,
        meal: 'lunch',
        usdaId: 2709216,
        amount: 1,
        serving: 'fruit',
      });
    });

    it.each([
      [404, 'This food is no longer available.'],
      [429, 'Too many foods were looked up in the larger database.'],
      [502, 'The larger database does not answer'],
      [503, 'The larger database does not answer'],
      [500, 'Could not add this food. Try again.'],
    ])(
      'should say why it failed with %s, and send the same entry again',
      async (status, message) => {
        const failed = await expectSave();
        failed.flush(...refuse(status));
        await vi.waitFor(() => expect(text('entry-error')).toContain(message));

        button('entry-submit').click();

        expect((await expectSave()).request.url).toBe(failed.request.url);
      },
    );
  });
});
