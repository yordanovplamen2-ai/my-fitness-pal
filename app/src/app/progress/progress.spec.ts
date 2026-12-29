import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { addDays, type DayTotals, type Weight } from '@calorie-tracker/shared';
import { routes } from '../app.routes';
import { provideI18n } from '../core/i18n';

const LOAD = '/api/weights?from=2026-07-01';
const LOAD_DAYS = '/api/day-totals?from=2026-09-29&to=2026-12-28';
/** After midnight. */
const LOAD_NEXT_DAYS = '/api/day-totals?from=2026-09-30&to=2026-12-29';
const TODAY = '/api/weights/2026-12-28';
const WEIGHTS: Weight[] = [
  { day: '2026-12-10', kilograms: 84 },
  { day: '2026-12-17', kilograms: 82 },
  { day: '2026-12-24', kilograms: 82.2 },
];
const GOALS = { calories: 2000, protein: 120, carbs: 200.5, fat: 70 };
const FAILED = { status: 500, statusText: 'Failed' };

/** The days up to today, with some that have entries. */
function createDays(
  calories: Readonly<Record<string, number>> = {},
  goalsOn: (day: string) => DayTotals['goals'] = () => null,
  today = '2026-12-28',
): DayTotals[] {
  return Array.from({ length: 91 }, (_, index) => {
    const day = addDays(today, index - 90);
    const eaten =
      day in calories ? { calories: calories[day], protein: 80, carbs: 9, fat: 5 } : null;
    return { day, eaten, goals: goalsOn(day) };
  });
}

describe('Progress', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const root = () => harness.fixture.nativeElement as HTMLElement;
  const find = (testId: string) => root().querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const count = (testId: string) => root().querySelectorAll(`[data-testid="${testId}"]`).length;
  const text = (testId: string) => find(testId)?.textContent.replace(/\s+/g, ' ').trim();
  const field = (testId: string) => find(testId) as HTMLInputElement;
  const button = (testId: string) => find(testId)?.querySelector('button');
  const expectRequest = (method: string, url: string) =>
    vi.waitFor(() => http.expectOne({ method, url }));
  const settle = () => harness.fixture.whenStable();

  async function enter(testId: string, value: string): Promise<void> {
    field(testId).value = value;
    field(testId).dispatchEvent(new Event('input'));
    await settle();
  }

  async function click(testId: string): Promise<void> {
    await vi.waitFor(() => expect(button(testId)?.disabled).toBe(false));
    button(testId)?.click();
  }

  async function choosePeriod(name: string): Promise<void> {
    find(`period-${name}`)?.querySelector('input')?.click();
    await settle();
  }

  async function openWith(weights: Weight[], targetWeight: number | null = null): Promise<void> {
    (await expectRequest('GET', LOAD)).flush({ userId: 'ana-id', weights, targetWeight });
    await vi.waitFor(() => expect(find('weight')).not.toBeNull());
    (await expectRequest('GET', LOAD_DAYS)).flush({ days: createDays() });
    await settle();
  }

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
    const page = harness.navigateByUrl('/progress');
    (await expectRequest('GET', '/api/site')).flush({ open: true });
    (await expectRequest('GET', '/api/session')).flush({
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

  describe('the trend', () => {
    it('should show a line, dots and the neutral change over a month', async () => {
      await openWith(WEIGHTS);

      expect(text('trend-summary')).toBe(
        '82.6 kg on Thursday 24 December1.4 kg less than the 84 kg on Thursday 10 December',
      );
      expect([count('weight-dot'), count('trend-line')]).toEqual([3, 2]);
      expect(find('weight-chart')?.getAttribute('aria-label')).toContain(
        'from Sunday 29 November to Monday 28 December',
      );
    });

    it('should have the same values in a table, the newest first', async () => {
      await openWith(WEIGHTS);

      const rows = [...(find('weight-table')?.querySelectorAll('tbody tr') ?? [])].map((row) =>
        [...row.children].map((cell) => cell.textContent),
      );
      expect(rows).toEqual([
        ['Thursday 24 December', '82.2', '82.6'],
        ['Thursday 17 December', '82', '83'],
        ['Thursday 10 December', '84', '84'],
      ]);
    });

    it('should show another period without loading again', async () => {
      await openWith(WEIGHTS);
      await choosePeriod('week');

      // The line starts with the week, between the last two weights.
      expect([count('weight-dot'), count('trend-line')]).toEqual([1, 1]);
      expect(text('trend-summary')).toContain('less than the 82.7 kg on Tuesday 22 December');

      await choosePeriod('threeMonths');
      expect(count('weight-dot')).toBe(3);
    });

    it.each([
      [81, '80 kg on Thursday 24 December1 kg more than the 79 kg on Thursday 17 December'],
      [79, '79 kg on Thursday 24 DecemberThe same as on Thursday 17 December'],
    ])('should be as neutral with %s kg after 79', async (kilograms, expected) => {
      await openWith([
        { day: '2026-12-17', kilograms: 79 },
        { day: '2026-12-24', kilograms },
      ]);

      expect(text('trend-summary')).toBe(expected);
    });

    it('should show one weight as a point, without a change', async () => {
      await openWith([WEIGHTS[0]]);

      expect([count('weight-dot'), count('trend-line'), count('trend-end')]).toEqual([1, 0, 1]);
      expect(text('trend-summary')).toContain('no change to show');
    });

    it('should say that there are no weights, without a chart or a reminder', async () => {
      await openWith([]);

      expect(text('trend-summary')).toBe('There are no weights in this period.');
      expect(find('weight-chart')).toBeNull();
    });

    it.each([
      [80, 1, undefined],
      [60, 0, 'The target weight of 60 kg is outside this chart.'],
    ])('should show a target of %s kg', async (target, lines, outside) => {
      await openWith(WEIGHTS, target);

      expect(count('target-line')).toBe(lines);
      expect(text('target-outside')).toBe(outside);
    });

    it('should say so when it cannot be loaded, and try again', async () => {
      (await expectRequest('GET', LOAD)).flush(null, FAILED);
      await vi.waitFor(() => expect(find('progress-error')).not.toBeNull());
      await click('try-again');

      await openWith(WEIGHTS);
      expect(count('weight-dot')).toBe(3);
    });
  });

  describe('logging', () => {
    it('should save the weight of today and show it', async () => {
      await openWith(WEIGHTS);
      expect(button('weight-save')?.disabled).toBe(true);
      await enter('weight', '81,9');
      await click('weight-save');
      const request = await expectRequest('PUT', TODAY);
      expect(request.request.body).toEqual({ userId: 'ana-id', kilograms: 81.9 });
      request.flush(null);

      await vi.waitFor(() => expect(find('weight-saved')).not.toBeNull());
      expect(count('weight-dot')).toBe(4);
      expect(field('weight').value).toBe('81.9');
      expect(text('weight-replaces')).toBe('You logged 81.9 kg. Saving replaces it.');
      expect(document.activeElement).not.toBe(document.body);
    });

    it('should send a double tap once', async () => {
      await openWith([]);
      await enter('weight', '82');
      await click('weight-save');
      button('weight-save')?.click();

      (await expectRequest('PUT', TODAY)).flush(null);
      await settle();
      http.expectNone(TODAY);
    });

    it('should save to the new day after midnight, and keep what was typed', async () => {
      await openWith([]);
      await enter('weight', '82');
      // Midnight in Sofia has passed, and in UTC it has not.
      vi.setSystemTime(new Date('2026-12-28T22:00:00Z'));
      await click('weight-save');

      const request = await expectRequest('PUT', '/api/weights/2026-12-29');
      expect(request.request.body).toMatchObject({ kilograms: 82 });
    });

    it('should not log the weight of yesterday again just after midnight', async () => {
      await openWith([{ day: '2026-12-28', kilograms: 82 }]);
      vi.setSystemTime(new Date('2026-12-28T22:00:00Z'));
      await click('weight-save');
      const days = createDays({}, undefined, '2026-12-29');
      (await expectRequest('GET', LOAD_NEXT_DAYS)).flush({ days });
      await settle();

      http.expectNone('/api/weights/2026-12-29');
      expect(field('weight').value).toBe('');
    });

    it('should keep a typed weight when the date is chosen after it', async () => {
      await openWith(WEIGHTS);
      await enter('weight', '90');
      await enter('weight-day', '2026-12-17');

      expect(field('weight').value).toBe('90');
      expect(text('weight-replaces')).toContain('82 kg');
      await click('weight-save');
      const request = await expectRequest('PUT', '/api/weights/2026-12-17');
      expect(request.request.body).toMatchObject({ kilograms: 90 });
      await settle();
      expect(field('weight-day').disabled).toBe(true);
    });

    it('should show and replace the weight of an earlier day', async () => {
      await openWith(WEIGHTS);
      await enter('weight-day', '2026-12-17');

      expect(field('weight').value).toBe('82');
      expect(text('weight-day-name')).toBe('Thursday 17 December');
      await enter('weight', '83');
      await click('weight-save');
      (await expectRequest('PUT', '/api/weights/2026-12-17')).flush(null);

      await vi.waitFor(() => expect(find('weight-saved')).not.toBeNull());
      expect(count('weight-dot')).toBe(3);
    });

    it.each(['2026-12-29', '2026-09-28', ''])('should refuse the day "%s"', async (day) => {
      await openWith(WEIGHTS);
      await enter('weight', '82');
      await enter('weight-day', day);
      await enter('weight', '82');

      expect(text('weight-day-name')).toBe('Choose today or a day in the last 3 months.');
      expect(button('weight-save')?.disabled).toBe(true);
    });

    it.each(['0', '-82', '9999', '82.45', 'heavy'])('should refuse "%s"', async (wrong) => {
      await openWith([]);
      await enter('weight', wrong);

      expect(text('weight-problem')).toContain('from 20 to 500');
      expect(field('weight').getAttribute('aria-invalid')).toBe('true');
      expect(button('weight-save')?.disabled).toBe(true);
    });

    it('should say that it failed, keep the text and save again', async () => {
      await openWith([]);
      await enter('weight', '82');
      await click('weight-save');
      (await expectRequest('PUT', TODAY)).error(new ProgressEvent('error'));
      (await expectRequest('GET', LOAD)).flush(null, FAILED);

      await vi.waitFor(() => expect(text('weight-error')).toBe('Could not save. Try again.'));
      expect(field('weight').value).toBe('82');
      expect(count('weight-dot')).toBe(0);
      await click('weight-save');
      (await expectRequest('PUT', TODAY)).flush(null);
      await vi.waitFor(() => expect(find('weight-saved')).not.toBeNull());
      expect(find('weight-error')).toBeNull();
    });

    it('should show what is stored after a lost answer, also when more is saved then', async () => {
      const stored = (kilograms: number, targetWeight: number | null) => ({
        userId: 'ana-id',
        weights: [{ day: '2026-12-28', kilograms }],
        targetWeight,
      });
      await openWith([]);
      await enter('weight', '82');
      await click('weight-save');
      (await expectRequest('PUT', TODAY)).error(new ProgressEvent('error'));
      const first = await expectRequest('GET', LOAD);
      await enter('target-weight', '80');
      await click('target-save');
      (await expectRequest('PUT', '/api/target-weight')).flush(null);
      await settle();
      first.flush(stored(82, null));
      (await expectRequest('GET', LOAD)).flush(stored(82, 80));

      await vi.waitFor(() => expect(text('weight-replaces')).toContain('82 kg'));
      expect(count('target-line')).toBe(1);
      expect(find('weight-remove')).not.toBeNull();
      expect(find('weight-saved')).not.toBeNull();
      expect(find('weight-error')).toBeNull();
    });

    it('should never show the weights of a user who signed in in another tab', async () => {
      await openWith(WEIGHTS);
      await enter('weight', '82');
      await click('weight-save');
      (await expectRequest('PUT', TODAY)).flush(null, FAILED);
      (await expectRequest('GET', LOAD)).flush({
        userId: 'boris-id',
        weights: [{ day: '2026-12-28', kilograms: 82 }],
        targetWeight: 81,
      });

      await vi.waitFor(() => expect(find('weight-error')).not.toBeNull());
      expect([count('weight-dot'), count('target-line')]).toEqual([3, 0]);
    });

    it('should not say that a change made while saving was saved', async () => {
      await openWith([]);
      await enter('weight', '82');
      await click('weight-save');
      const request = await expectRequest('PUT', TODAY);
      await enter('weight', '83');
      request.flush(null);
      await vi.waitFor(() => expect(count('weight-dot')).toBe(1));

      expect(find('weight-saved')).toBeNull();
      expect(field('weight').value).toBe('83');
    });

    it('should lead to the sign-in when the session has ended', async () => {
      await openWith([]);
      await enter('weight', '82');
      await click('weight-save');
      const refused = { status: 401, statusText: 'Refused' };
      (await expectRequest('PUT', TODAY)).flush(null, refused);
      (await expectRequest('GET', LOAD)).flush(null, refused);
      (await expectRequest('GET', '/api/session')).flush(null, refused);

      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
    });
  });

  describe('removing', () => {
    const LAST = '/api/weights/2026-12-24';

    beforeEach(async () => {
      await openWith(WEIGHTS);
      await enter('weight-day', '2026-12-24');
      await click('weight-remove');
    });

    it('should remove the weight that is shown, and bring it back', async () => {
      const removal = await expectRequest('PUT', LAST);
      expect(removal.request.body).toEqual({ userId: 'ana-id', kilograms: null, shown: 82.2 });
      removal.flush(null);
      await vi.waitFor(() =>
        expect(text('notice')).toContain('Removed 82.2 kg on Thursday 24 December'),
      );
      expect(count('weight-dot')).toBe(2);
      expect(field('weight').value).toBe('');

      await click('undo');
      const undo = await expectRequest('PUT', LAST);
      expect(undo.request.body).toEqual({
        userId: 'ana-id',
        kilograms: 82.2,
        onlyIfMissing: true,
      });
      undo.flush(null);
      await vi.waitFor(() => expect(count('weight-dot')).toBe(3));
      expect(find('undo')).toBeNull();
    });

    it('should not bring it back over a weight from another device', async () => {
      (await expectRequest('PUT', LAST)).flush(null);
      await click('undo');
      (await expectRequest('PUT', LAST)).flush(null, { status: 412, statusText: 'Changed' });
      (await expectRequest('GET', LOAD)).flush({
        userId: 'ana-id',
        weights: [{ day: '2026-12-24', kilograms: 79 }],
        targetWeight: null,
      });

      await vi.waitFor(() => expect(field('weight').value).toBe('79'));
      expect(text('notice')).toBe(
        'Thursday 24 December has another weight now, so 82.2 kg was not brought back',
      );
    });

    it('should show the weight from another device instead of removing it', async () => {
      (await expectRequest('PUT', LAST)).flush(null, { status: 412, statusText: 'Changed' });
      (await expectRequest('GET', LOAD)).flush({
        userId: 'ana-id',
        weights: [{ day: '2026-12-24', kilograms: 79 }],
        targetWeight: null,
      });

      await vi.waitFor(() => expect(field('weight').value).toBe('79'));
      expect(text('weight-error')).toContain('changed on another device');
    });

    it('should offer Undo when only the answer was lost', async () => {
      (await expectRequest('PUT', LAST)).error(new ProgressEvent('error'));
      (await expectRequest('GET', LOAD)).flush({
        userId: 'ana-id',
        weights: WEIGHTS.slice(0, 2),
        targetWeight: null,
      });

      await vi.waitFor(() => expect(find('undo')).not.toBeNull());
      expect(find('weight-error')).toBeNull();
      expect(count('weight-dot')).toBe(2);
    });

    it('should say that it failed, and keep the weight', async () => {
      (await expectRequest('PUT', LAST)).flush(null, FAILED);
      (await expectRequest('GET', LOAD)).flush({
        userId: 'ana-id',
        weights: WEIGHTS,
        targetWeight: null,
      });

      await vi.waitFor(() => expect(text('weight-error')).toContain('Could not remove'));
      expect(count('weight-dot')).toBe(3);
    });
  });

  describe('the target weight', () => {
    it('should be set and removed', async () => {
      await openWith(WEIGHTS);
      expect(find('target-remove')).toBeNull();
      await enter('target-weight', '80');
      await click('target-save');
      const saving = await expectRequest('PUT', '/api/target-weight');
      expect(saving.request.body).toEqual({ userId: 'ana-id', kilograms: 80 });
      saving.flush(null);
      await vi.waitFor(() => expect(count('target-line')).toBe(1));

      await click('target-remove');
      const removing = await expectRequest('PUT', '/api/target-weight');
      expect(removing.request.body).toEqual({ userId: 'ana-id', kilograms: null });
      removing.flush(null);
      await vi.waitFor(() => expect(count('target-line')).toBe(0));
      expect(text('target-saved')).toBe('Target weight removed.');
      expect(field('target-weight').value).toBe('');
    });

    it('should say that it failed, and keep what was typed', async () => {
      await openWith(WEIGHTS);
      await enter('target-weight', '80');
      await click('target-save');
      (await expectRequest('PUT', '/api/target-weight')).flush(null, FAILED);
      (await expectRequest('GET', LOAD)).flush(null, FAILED);

      await vi.waitFor(() => expect(find('target-error')).not.toBeNull());
      expect(field('target-weight').value).toBe('80');
      expect(count('target-line')).toBe(0);
    });
  });

  describe('the averages', () => {
    const rowsOf = (testId: string) =>
      [...(find(testId)?.querySelectorAll('tbody tr') ?? [])].map((row) =>
        [...row.children].map((cell) => cell.textContent),
      );

    async function openWithDays(days: DayTotals[]): Promise<void> {
      const page = { userId: 'ana-id', weights: [], targetWeight: null };
      (await expectRequest('GET', LOAD)).flush(page);
      (await expectRequest('GET', LOAD_DAYS)).flush({ days });
      await settle();
    }

    it('should be next to the goals, and say how many days they are based on', async () => {
      await openWithDays(
        createDays({ '2026-12-20': 1500, '2026-12-27': 2501, '2026-12-28': 9000 }, () => GOALS),
      );

      expect(text('averages-basis')).toBe('Based on 2 days with entries. Today isn’t counted.');
      expect(rowsOf('averages-table')).toEqual([
        ['Calories', '2,001 kcal', '2,000 kcal'],
        ['Protein', '80 g', '120 g'],
        ['Carbs', '9 g', '200.5 g'],
        ['Fat', '5 g', '70 g'],
      ]);
      expect(find('averages-goals-note')).toBeNull();
      expect(find('averages-goals-missing')).toBeNull();
    });

    it('should follow the period without loading again', async () => {
      await openWithDays(createDays({ '2026-12-20': 1500, '2026-12-27': 2500 }));
      await choosePeriod('week');

      expect(text('averages-basis')).toBe('Based on 1 day with entries. Today isn’t counted.');
      expect(rowsOf('averages-table')[0]).toEqual(['Calories', '2,500 kcal']);
    });

    it('should show a bar for each day with entries, and today apart', async () => {
      await openWithDays(
        createDays({ '2026-12-25': 0, '2026-12-27': 1000, '2026-12-28': 500 }, () => GOALS),
      );
      await choosePeriod('week');

      expect([count('calorie-bar'), count('low-bar'), count('today-bar')]).toEqual([2, 1, 1]);
      expect([count('goal-line'), count('today-key')]).toEqual([1, 1]);
      expect([...root().querySelectorAll('[data-testid="calorie-tick"]')].at(0)?.textContent).toBe(
        '0',
      );
      expect(find('calorie-chart')?.getAttribute('aria-label')).toContain(
        'from Tuesday 22 December to Monday 28 December',
      );
      expect(rowsOf('calorie-table')).toEqual([
        ['Today, not counted', '500', '2,000'],
        ['Sunday 27 December', '1,000', '2,000'],
        ['Saturday 26 December', 'No entries', '2,000'],
        ['Friday 25 December', '0', '2,000'],
        ['Thursday 24 December', 'No entries', '2,000'],
        ['Wednesday 23 December', 'No entries', '2,000'],
        ['Tuesday 22 December', 'No entries', '2,000'],
      ]);
    });

    it('should show weekly averages for 3 months', async () => {
      await openWithDays(
        createDays({ '2026-12-14': 1000, '2026-12-20': 2000, '2026-12-22': 1800, '2026-12-28': 9 }),
      );
      await choosePeriod('threeMonths');

      expect([count('calorie-bar'), count('today-bar'), count('goal-line')]).toEqual([2, 0, 0]);
      expect(rowsOf('calorie-table').slice(0, 3)).toEqual([
        ['21 Dec – 27 Dec', '1,800'],
        ['14 Dec – 20 Dec', '1,500'],
        ['7 Dec – 13 Dec', 'No entries'],
      ]);
      expect(rowsOf('averages-table')[0]).toEqual(['Calories', '1,600 kcal']);
    });

    it('should say that the goals changed, and show the step in the line', async () => {
      await openWithDays(
        createDays({ '2026-12-20': 1500, '2026-12-27': 2500 }, (day) =>
          day < '2026-12-25' ? GOALS : { ...GOALS, calories: 2400 },
        ),
      );

      expect(rowsOf('averages-table')[0].at(-1)).toBe('2,200 kcal');
      expect(text('averages-goals-note')).toContain('Your goals changed in this period');
      // Two levels and the step between them.
      expect(count('goal-line')).toBe(3);
    });

    it('should say when some or all days were before the first goals', async () => {
      await openWithDays(
        createDays({ '2026-12-20': 1500, '2026-12-27': 2500 }, (day) =>
          day < '2026-12-25' ? null : GOALS,
        ),
      );
      expect(text('averages-goals-missing')).toContain('On 1 of these days you had no goals yet');
      expect(rowsOf('averages-table')[0].at(-1)).toBe('2,000 kcal');
    });

    it('should not show goals that were set only today as if they had applied earlier', async () => {
      await openWithDays(
        createDays({ '2026-12-27': 2500 }, (day) => (day === '2026-12-28' ? GOALS : null)),
      );

      expect(rowsOf('averages-table')[0]).toEqual(['Calories', '2,500 kcal']);
      expect(text('averages-goals-note')).toBe('You had no goals yet on these days.');
    });

    it('should say that there are no entries, without a chart', async () => {
      await openWithDays(createDays({}, () => GOALS));

      expect(text('averages-basis')).toContain('no entries before today');
      expect(find('averages-table')).toBeNull();
      expect(find('calorie-chart')).toBeNull();
    });

    it('should fail alone, and try again', async () => {
      (await expectRequest('GET', LOAD)).flush({
        userId: 'ana-id',
        weights: [],
        targetWeight: null,
      });
      (await expectRequest('GET', LOAD_DAYS)).flush(null, FAILED);
      await vi.waitFor(() => expect(find('averages-error')).not.toBeNull());
      expect(find('weight')).not.toBeNull();
      await click('try-again');
      (await expectRequest('GET', LOAD_DAYS)).flush({ days: createDays({ '2026-12-27': 2500 }) });

      await vi.waitFor(() => expect(find('averages-table')).not.toBeNull());
      expect(document.activeElement?.textContent).toBe('Averages');
    });

    it('should be there when the weights cannot be loaded', async () => {
      (await expectRequest('GET', LOAD)).flush(null, FAILED);
      (await expectRequest('GET', LOAD_DAYS)).flush({ days: createDays({ '2026-12-27': 2500 }) });

      await vi.waitFor(() => expect(find('averages-table')).not.toBeNull());
      expect(find('progress-error')).not.toBeNull();
      await choosePeriod('week');
      expect(count('calorie-bar')).toBe(1);
    });

    it('should mark very few calories, which would look like a gap', async () => {
      await openWithDays(createDays({ '2026-12-26': 5, '2026-12-27': 2500, '2026-12-28': 0 }));

      expect([count('calorie-bar'), count('low-bar'), count('today-key')]).toEqual([2, 2, 1]);
    });

    it('should show the chosen period when it was changed while loading', async () => {
      (await expectRequest('GET', LOAD)).flush({
        userId: 'ana-id',
        weights: [],
        targetWeight: null,
      });
      const request = await expectRequest('GET', LOAD_DAYS);
      find('period-week')?.querySelector('input')?.click();
      request.flush({ days: createDays({ '2026-12-10': 1000, '2026-12-27': 2500 }) });

      await vi.waitFor(() => expect(text('averages-basis')).toContain('Based on 1 day'));
    });

    it('should count yesterday after midnight', async () => {
      await openWithDays(createDays({ '2026-12-28': 700 }));
      expect(find('averages-table')).toBeNull();
      // Midnight in Sofia has passed, and in UTC it has not.
      vi.setSystemTime(new Date('2026-12-28T22:00:00Z'));
      document.dispatchEvent(new Event('visibilitychange'));

      const days = createDays({ '2026-12-28': 700 }, undefined, '2026-12-29');
      (await expectRequest('GET', LOAD_NEXT_DAYS)).flush({ days });
      await vi.waitFor(() => expect(rowsOf('averages-table')[0]).toContain('700 kcal'));
    });
  });
});
