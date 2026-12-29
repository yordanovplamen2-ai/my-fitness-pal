import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';

const GOALS = { calories: 2000, protein: 150, carbs: 200, fat: 66.7 };
const NO_GOALS_THEN = 'You had no goals yet on this day.';
const NOT_LOGGABLE = 'Food can only be logged up to a year before or after today.';

describe('Other days', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const find = (testId: string) => page().querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const text = (testId: string) => find(testId)?.textContent.replace(/\s+/g, ' ').trim();
  /** Reads a date without the comma, which some versions of Node put after the weekday. */
  const date = (testId: string) => text(testId)?.replace(/(day),/, '$1');
  const name = (day: HTMLElement) => day.getAttribute('aria-label')?.replace(/(day),(?= \d)/, '$1');
  const href = (testId: string) => find(testId)?.getAttribute('href');
  const days = () => [...page().querySelectorAll<HTMLElement>('[data-testid="day"]')];
  const numbers = () => days().map((day) => day.querySelector('.number')?.textContent);
  /** Reads the names of the days that have a class. */
  const marked = (mark: string) =>
    days()
      .filter((day) => day.classList.contains(mark))
      .map(name);
  const current = () =>
    days()
      .filter((day) => day.getAttribute('aria-current') === 'page')
      .map(name);
  const url = () => TestBed.inject(Router).url;
  const expectRequest = (path: string) =>
    vi.waitFor(() => http.expectOne({ method: 'GET', url: path }));
  const answer = async (day: string, goals: object | null = GOALS) => {
    (await expectRequest(`/api/goals?day=${day}`)).flush(goals);
    (await expectRequest(`/api/entries?day=${day}`)).flush({ entries: [] });
    await vi.waitFor(() => expect(text('calories')).toContain('kcal'));
  };

  async function open(path: string, now = '2026-12-28T21:59:55Z'): Promise<void> {
    vi.setSystemTime(new Date(now));
    harness = await RouterTestingHarness.create();
    const opened = harness.navigateByUrl(path);
    (await expectRequest('/api/site')).flush({ open: true });
    (await expectRequest('/api/session')).flush({
      userId: 'ana-id',
      email: 'ana@example.com',
      consented: true,
    });
    await opened;
    await vi.waitFor(() => expect(days()).not.toHaveLength(0));
  }

  beforeEach(() => {
    vi.stubEnv('TZ', 'Europe/Sofia');
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        provideRouter(routes, withComponentInputBinding()),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('should show the week with today selected', async () => {
    await open('/');
    await answer('2026-12-28');

    expect(days().map((day) => day.textContent.trim())).toEqual([
      'Mon28',
      'Tue29',
      'Wed30',
      'Thu31',
      'Fri1',
      'Sat2',
      'Sun3',
    ]);
    expect(name(days()[4])).toBe('Friday 1 January 2027');
    expect(current()).toEqual(['Today, Monday 28 December']);
    expect(marked('selected')).toEqual(['Today, Monday 28 December']);
    expect(marked('today')).toEqual(['Today, Monday 28 December']);
    expect(text('today-title')).toBe('Today');
    expect(find('back-to-today')).toBeNull();
  });

  it('should show another day, and keep it in the links', async () => {
    await open('/');
    await answer('2026-12-28');

    days()[2].focus();
    days()[2].click();
    await answer('2026-12-30', { ...GOALS, calories: 1800 });

    expect(url()).toBe('/?day=2026-12-30');
    expect(date('today-title')).toBe('Wednesday 30 December');
    expect(text('calories')).toContain('1,800 kcal left');
    expect(current()).toEqual(['Wednesday 30 December']);
    expect(marked('today')).toEqual(['Today, Monday 28 December']);
    expect(document.activeElement).toBe(days()[2]);
    expect(href('open-meal')).toBe('/meals/breakfast?day=2026-12-30');
    expect(href('log-meal')).toBe('/log?meal=breakfast&day=2026-12-30');
  });

  it('should go to other weeks and back to today', async () => {
    await open('/');
    await answer('2026-12-28');

    find('week-before')?.click();
    await answer('2026-12-21');
    expect(numbers()).toEqual(['21', '22', '23', '24', '25', '26', '27']);
    expect(marked('today')).toEqual([]);

    find('week-before')?.click();
    await answer('2026-12-14');
    find('week-after')?.click();
    await answer('2026-12-21');
    find('back-to-today')?.click();
    await answer('2026-12-28');

    expect(url()).toBe('/');
    expect(find('back-to-today')).toBeNull();
    expect(document.activeElement).toBe(find('today-title'));
  });

  it.each([
    // Summer time starts on Sunday the 29th, and ends on Sunday the 25th.
    ['2026-03-29', '2026-03-28T22:30:00Z', ['23', '24', '25', '26', '27', '28', '29']],
    ['2026-03-30', '2026-03-29T21:00:00Z', ['30', '31', '1', '2', '3', '4', '5']],
    ['2026-10-25', '2026-10-25T21:59:59Z', ['19', '20', '21', '22', '23', '24', '25']],
    ['2026-10-26', '2026-10-25T22:00:00Z', ['26', '27', '28', '29', '30', '31', '1']],
  ])('should show the right week on %s, at %s', async (day, now, week) => {
    await open('/', now);
    await answer(day);

    expect(numbers()).toEqual(week);
    expect(marked('today')).toHaveLength(1);
  });

  it('should stay on another day when midnight passes', async () => {
    await open('/?day=2026-12-30');
    await answer('2026-12-30');
    expect(marked('today')).toEqual(['Today, Monday 28 December']);

    vi.advanceTimersByTime(10_000);

    await vi.waitFor(() => expect(marked('today')).toEqual(['Today, Tuesday 29 December']));
    expect(current()).toEqual(['Wednesday 30 December']);
    http.verify();
  });

  it('should move today to the next week when midnight passes on Sunday', async () => {
    await open('/', '2026-12-27T21:59:55Z');
    await answer('2026-12-27');

    vi.advanceTimersByTime(10_000);
    await answer('2026-12-28');

    expect(numbers()[0]).toBe('28');
    expect(current()).toEqual(['Today, Monday 28 December']);
  });

  it.each(['', 'tomorrow', '2026-02-30', '2026-12-28T00:00'])(
    'should show today for the date "%s" in the address',
    async (day) => {
      await open(`/?day=${day}`);
      await answer('2026-12-28');

      expect(text('today-title')).toBe('Today');
      expect(href('log-meal')).toBe('/log?meal=breakfast');
    },
  );

  it.each([
    ['2025-12-28', true],
    ['2025-12-27', false],
    ['2027-12-28', true],
    ['2027-12-29', false],
  ])('should say on %s whether food can be logged: %s', async (day, loggable) => {
    await open(`/?day=${day}`);
    await answer(day);

    expect(text('not-loggable')).toBe(loggable ? undefined : NOT_LOGGABLE);
    expect(find('log-meal') !== null).toBe(loggable);
    expect(find('open-meal')).not.toBeNull();
  });

  it('should say in the row which days food cannot be logged to', async () => {
    await open('/?day=2025-12-28');
    await answer('2025-12-28');

    expect(
      days().map((day) => day.getAttribute('aria-label')?.includes("can't be logged")),
    ).toEqual([true, true, true, true, true, true, false]);
  });

  it('should become today when its midnight comes', async () => {
    await open('/?day=2026-12-29');
    await answer('2026-12-29');
    expect(text('today-title')).toContain('Tuesday');

    vi.advanceTimersByTime(10_000);

    await vi.waitFor(() => expect(text('today-title')).toBe('Today'));
    expect(current()).toEqual(['Today, Tuesday 29 December']);
    expect(find('back-to-today')).toBeNull();
    http.verify();
  });

  it('should not offer to set goals for a past day', async () => {
    await open('/?day=2026-12-27');
    await answer('2026-12-27', null);

    expect(text('no-goals')).toBe(NO_GOALS_THEN);
    expect(find('set-goals')).toBeNull();
  });

  it('should offer to set goals on a future day', async () => {
    await open('/?day=2026-12-29');
    await answer('2026-12-29', null);

    expect(href('set-goals')).toBe('/goals');
  });

  it('should keep the days when a day could not be loaded', async () => {
    await open('/?day=2026-12-29');
    (await expectRequest('/api/entries?day=2026-12-29')).flush({ entries: [] });
    (await expectRequest('/api/goals?day=2026-12-29')).flush(null, {
      status: 500,
      statusText: 'Refused',
    });
    await vi.waitFor(() => expect(find('today-error')).not.toBeNull());

    days()[0].click();
    await answer('2026-12-28');

    expect(find('today-error')).toBeNull();
  });

  it('should tell on the pages of a meal and the search which day it is', async () => {
    await open('/?day=2026-12-30');
    await answer('2026-12-30');

    find('open-meal')?.click();
    (await expectRequest('/api/entries?day=2026-12-30')).flush({ entries: [] });
    await vi.waitFor(() => expect(date('day-link')).toBe('Wednesday 30 December'));
    await vi.waitFor(() => expect(find('log-meal')).not.toBeNull());

    find('log-meal')?.click();
    await vi.waitFor(() => expect(find('food-query')).not.toBeNull());
    (await expectRequest('/api/entries?day=2026-12-30')).flush({ entries: [] });
    expect(url()).toBe('/log?meal=breakfast&day=2026-12-30');
    expect(date('day-link')).toBe('Wednesday 30 December');

    find('day-link')?.click();
    await answer('2026-12-30');
    expect(url()).toBe('/?day=2026-12-30');
  });

  it('should offer no search for a day that food cannot be logged to', async () => {
    await open('/?day=2020-01-01');
    await answer('2020-01-01');
    await harness.navigateByUrl('/log?day=2020-01-01&meal=lunch');

    await vi.waitFor(() => expect(text('not-loggable')).toBe(NOT_LOGGABLE));
    expect(date('day-link')).toBe('Wednesday 1 January 2020');
    expect(find('food-query')).toBeNull();
    expect(find('chosen-meal')).toBeNull();
  });
});
