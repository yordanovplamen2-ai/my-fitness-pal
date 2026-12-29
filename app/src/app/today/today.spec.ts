import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Entry, Meal } from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';

const GOALS = { calories: 2000, protein: 150, carbs: 200, fat: 66.7 };

function createEntry(
  meal: Meal,
  calories: number,
  protein = 0,
  optional: Partial<Entry['nutrients']> = {},
): Entry {
  const nutrients = {
    calories,
    protein,
    carbs: 0,
    fat: 0,
    fibre: null,
    sugar: null,
    saturatedFat: null,
    salt: null,
    ...optional,
  };
  return {
    id: `${meal}-${calories}`,
    meal,
    foodId: 'egg-id',
    savedMealId: null,
    isSavedMeal: false,
    whole: null,
    name: 'Egg',
    amount: 50,
    serving: null,
    grams: 50,
    servings: [],
    nutrients,
  };
}

describe('Today', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const find = (testId: string): HTMLElement | null =>
    (harness.fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);
  const text = (testId: string) => find(testId)?.textContent.replace(/\s+/g, ' ').trim();
  const expectRequest = (url: string) => vi.waitFor(() => http.expectOne({ method: 'GET', url }));
  const answerGoals = async (day: string, goals: object | null, entries: readonly Entry[] = []) => {
    (await expectRequest(`/api/goals?day=${day}`)).flush(goals);
    (await expectRequest(`/api/entries?day=${day}`)).flush({ entries });
  };
  const refuseGoals = async (status: number) => {
    (await expectRequest('/api/entries?day=2026-12-28')).flush({ entries: [] });
    (await expectRequest('/api/goals?day=2026-12-28')).flush(null, {
      status,
      statusText: 'Refused',
    });
  };
  const tryAgain = async () => {
    await vi.waitFor(() => expect(find('try-again')).not.toBeNull());
    find('try-again')?.querySelector('button')?.click();
  };

  beforeEach(async () => {
    vi.stubEnv('TZ', 'Europe/Sofia');
    vi.useFakeTimers({
      toFake: ['Date', 'setInterval', 'clearInterval'],
      now: new Date('2026-12-28T21:59:55Z'),
    });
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
    const page = harness.navigateByUrl('/');
    (await expectRequest('/api/site')).flush({ open: true });
    (await expectRequest('/api/session')).flush({
      userId: 'ana-id',
      email: 'ana@example.com',
      consented: true,
    });
    await page;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('should show the goals and what is left', async () => {
    await answerGoals('2026-12-28', GOALS);

    await vi.waitFor(() =>
      expect(text('calories')).toBe('Calories 0 of 2,000 kcal eaten 2,000 kcal left'),
    );
    expect(['protein', 'carbs', 'fat'].map(text)).toEqual([
      'Protein 0 of 150 g',
      'Carbs 0 of 200 g',
      'Fat 0 of 66.7 g',
    ]);
    expect(find('no-goals')).toBeNull();
  });

  it('should show the four meals, each with a way to log', async () => {
    await answerGoals('2026-12-28', GOALS);
    await vi.waitFor(() => expect(find('snacks')).not.toBeNull());

    await vi.waitFor(() => expect(text('snacks')).toContain('0 kcal'));
    const meals = ['breakfast', 'lunch', 'dinner', 'snacks'].map((meal) => {
      const link = find(meal)?.querySelector('[data-testid="log-meal"]');
      return [text(meal), link?.getAttribute('aria-label'), link?.getAttribute('href')];
    });
    expect(meals).toEqual([
      ['Breakfast 0 kcal Log', 'Log Breakfast', '/log?meal=breakfast'],
      ['Lunch 0 kcal Log', 'Log Lunch', '/log?meal=lunch'],
      ['Dinner 0 kcal Log', 'Log Dinner', '/log?meal=dinner'],
      ['Snacks 0 kcal Log', 'Log Snacks', '/log?meal=snacks'],
    ]);
  });

  it('should show totals that agree with what each meal shows', async () => {
    await answerGoals('2026-12-28', GOALS, [
      createEntry('breakfast', 105.4, 1.14),
      createEntry('breakfast', 105.4, 1.14),
      createEntry('dinner', 200.4, 30.04),
    ]);

    await vi.waitFor(() => expect(text('breakfast')).toBe('Breakfast 210 kcal Log'));
    expect(text('lunch')).toBe('Lunch 0 kcal Log');
    expect(text('dinner')).toBe('Dinner 200 kcal Log');
    expect(text('calories')).toBe('Calories 410 of 2,000 kcal eaten 1,590 kcal left');
    expect(text('protein')).toBe('Protein 32.2 of 150 g');
  });

  it('should open a meal from its card', async () => {
    await answerGoals('2026-12-28', GOALS);
    await vi.waitFor(() => expect(find('lunch')).not.toBeNull());

    const link = find('lunch')?.querySelector('[data-testid="open-meal"]');

    expect(link?.textContent).toBe('Lunch');
    expect(link?.getAttribute('href')).toBe('/meals/lunch');
  });

  it('should show the other nutrients, and say in words which are not known', async () => {
    await answerGoals('2026-12-28', GOALS, [
      createEntry('breakfast', 100, 0, { fibre: 2.55, sugar: 5, salt: 0.125 }),
      createEntry('dinner', 200, 0, { fibre: 1, salt: 0.2 }),
    ]);

    await vi.waitFor(() => expect(text('fibre')).toBe('Fibre 3.6 g'));
    expect(['sugar', 'saturatedFat', 'salt'].map(text)).toEqual([
      'Sugar At least 5 g',
      'Saturated fat Unknown',
      'Salt 0.33 g',
    ]);
    expect(text('incomplete')).toBe(
      '“At least” and “Unknown” mean that a food you logged has no value for it.',
    );
  });

  it('should show 0 g of the other nutrients before anything was logged', async () => {
    await answerGoals('2026-12-28', GOALS);

    await vi.waitFor(() => expect(text('sugar')).toBe('Sugar 0 g'));
    expect(find('incomplete')).toBeNull();
  });

  it('should say neutrally how much is over the goal', async () => {
    await answerGoals('2026-12-28', GOALS, [createEntry('dinner', 2150)]);

    await vi.waitFor(() =>
      expect(text('calories')).toBe('Calories 2,150 of 2,000 kcal eaten 150 kcal over'),
    );
    expect(find('calories')?.querySelector('p-message')).toBeNull();
  });

  it('should not load without the entries', async () => {
    (await expectRequest('/api/goals?day=2026-12-28')).flush(GOALS);
    (await expectRequest('/api/entries?day=2026-12-28')).flush(null, {
      status: 500,
      statusText: 'Refused',
    });

    await vi.waitFor(() => expect(text('today-error')).toContain('Could not load this page.'));
  });

  it('should ask a user without goals to set them', async () => {
    await answerGoals('2026-12-28', null);

    await vi.waitFor(() => expect(find('set-goals')?.getAttribute('href')).toBe('/goals'));
    expect(find('calculate-goals')?.getAttribute('href')).toBe('/goal-wizard');
    expect(text('calories')).toBe('Calories 0 kcal eaten');
    expect(['protein', 'carbs', 'fat'].map(text)).toEqual(['Protein 0 g', 'Carbs 0 g', 'Fat 0 g']);
    expect(find('breakfast')).not.toBeNull();
  });

  it('should show the next day when midnight passes while it stays open', async () => {
    await answerGoals('2026-12-28', GOALS);

    vi.advanceTimersByTime(10_000);
    await answerGoals('2026-12-29', { ...GOALS, calories: 1800 });

    await vi.waitFor(() => expect(text('calories')).toContain('1,800 kcal left'));
  });

  it('should show the next day when it is opened again from the background', async () => {
    await answerGoals('2026-12-28', GOALS);

    // The timers were paused meanwhile.
    vi.setSystemTime(new Date('2026-12-29T06:00:00Z'));
    document.dispatchEvent(new Event('visibilitychange'));
    await answerGoals('2026-12-29', { ...GOALS, calories: 1800 });

    await vi.waitFor(() => expect(text('calories')).toContain('1,800 kcal left'));
  });

  it('should not load again while the day stays the same', async () => {
    await answerGoals('2026-12-28', GOALS);

    document.dispatchEvent(new Event('visibilitychange'));
    await harness.fixture.whenStable();

    http.verify();
  });

  it('should try again when it could not be loaded', async () => {
    await refuseGoals(500);
    await vi.waitFor(() => expect(text('today-error')).toContain('Could not load this page.'));
    expect(find('breakfast')).toBeNull();

    await tryAgain();
    await vi.waitFor(() => expect(text('today-error')).toContain('Loading'));
    await refuseGoals(500);
    await vi.waitFor(() => expect(text('today-error')).toContain('Could not load this page.'));

    await tryAgain();
    await answerGoals('2026-12-28', GOALS);
    await vi.waitFor(() => expect(text('calories')).toContain('2,000 kcal left'));
    expect(find('today-error')).toBeNull();
    expect(document.activeElement).toBe(find('today-title'));
  });

  it('should not take the focus at midnight after trying again failed', async () => {
    await refuseGoals(500);
    await tryAgain();
    await refuseGoals(500);
    await vi.waitFor(() => expect(text('today-error')).toContain('Could not load this page.'));

    vi.advanceTimersByTime(10_000);
    await answerGoals('2026-12-29', GOALS);

    await vi.waitFor(() => expect(text('calories')).toContain('2,000 kcal left'));
    expect(document.activeElement).not.toBe(find('today-title'));
  });

  it('should load again when the user has signed in again in another tab', async () => {
    await refuseGoals(401);
    await tryAgain();
    await vi.waitFor(() => expect(text('today-error')).toContain('Loading'));
    await tryAgain();
    (await expectRequest('/api/session')).flush({
      userId: 'ana-id',
      email: 'ana@example.com',
      consented: true,
    });
    await answerGoals('2026-12-28', GOALS);

    await vi.waitFor(() => expect(text('calories')).toContain('2,000 kcal left'));
  });

  it('should keep the error when it cannot be checked who is signed in', async () => {
    await refuseGoals(401);
    await tryAgain();
    (await expectRequest('/api/session')).flush(null, { status: 500, statusText: 'Refused' });

    await vi.waitFor(() => expect(text('today-error')).toContain('Could not load this page.'));
  });

  it('should lead to the sign-in when the session has ended', async () => {
    await refuseGoals(401);
    await tryAgain();
    (await expectRequest('/api/session')).flush(null, { status: 401, statusText: 'Refused' });

    await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
    http.expectNone('/api/goals?day=2026-12-28');
  });
});
