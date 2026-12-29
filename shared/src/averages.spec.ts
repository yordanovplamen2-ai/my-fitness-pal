import { describe, expect, it } from 'vitest';
import { averagesInPeriod, type DayTotals, type EatenAmounts } from './averages';
import { addDays } from './day';
import type { Goals } from './goals';

/** A Tuesday. */
const TODAY = '2026-12-29';
const GOALS: Goals = { calories: 2000, protein: 120, carbs: 200, fat: 70 };

const eat = (calories: number, macros: Partial<EatenAmounts> = {}): EatenAmounts => ({
  calories,
  protein: 0,
  carbs: 0,
  fat: 0,
  ...macros,
});

/** The 91 days up to today, as the API sends them. */
function createDays(
  eaten: Readonly<Record<string, EatenAmounts>>,
  goalsOn: (day: string) => Goals | null = () => GOALS,
): DayTotals[] {
  return Array.from({ length: 91 }, (_, index) => {
    const day = addDays(TODAY, index - 90);
    return { day, eaten: eaten[day] ?? null, goals: goalsOn(day) };
  });
}

describe('averagesInPeriod', () => {
  it('should divide by the days with entries, without today', () => {
    const days = createDays({
      '2026-12-23': eat(1000, { protein: 50.1, carbs: 10, fat: 1 }),
      '2026-12-25': eat(2001, { protein: 60.2, carbs: 20, fat: 2 }),
      [TODAY]: eat(9000, { protein: 900 }),
    });

    const { loggedDays, eaten } = averagesInPeriod(days, 'week');

    expect(loggedDays).toBe(2);
    expect(eaten).toEqual({ calories: 1501, protein: 55.2, carbs: 15, fat: 1.5 });
  });

  it.each([
    ['week', '2026-12-23', '2026-12-22'],
    ['month', '2026-11-30', '2026-11-29'],
    ['threeMonths', '2026-09-30', '2026-09-29'],
  ] as const)('should start a %s on %s', (period, first, before) => {
    const days = createDays({ [first]: eat(1000), [before]: eat(3000) });

    expect(averagesInPeriod(days, period).eaten?.calories).toBe(1000);
  });

  it('should count a day with 0 kcal, which is not a gap', () => {
    const days = createDays({ '2026-12-27': eat(0), '2026-12-28': eat(1000) });

    const { loggedDays, eaten, bars } = averagesInPeriod(days, 'week');

    expect([loggedDays, eaten?.calories]).toEqual([2, 500]);
    expect(bars.map(({ calories }) => calories)).toEqual([null, null, null, null, 0, 1000, null]);
  });

  it('should have no averages without entries before today', () => {
    const { loggedDays, eaten, goals } = averagesInPeriod(
      createDays({ [TODAY]: eat(500) }),
      'month',
    );

    expect([loggedDays, eaten, goals]).toEqual([0, null, null]);
  });

  it('should have a bar for each day of a week, and mark today', () => {
    const { bars } = averagesInPeriod(createDays({ [TODAY]: eat(500) }), 'week');

    expect(bars).toHaveLength(7);
    expect(bars[0]).toEqual({
      firstDay: '2026-12-23',
      lastDay: '2026-12-23',
      calories: null,
      goal: 2000,
      isToday: false,
    });
    expect(bars[6]).toMatchObject({ firstDay: TODAY, calories: 500, isToday: true });
  });

  it('should have a bar for each calendar week of 3 months, up to yesterday', () => {
    const days = createDays({
      '2026-09-30': eat(1000),
      '2026-10-04': eat(2000),
      '2026-10-05': eat(3000),
      '2026-12-28': eat(1500),
      [TODAY]: eat(9000),
    });

    const { bars, eaten } = averagesInPeriod(days, 'threeMonths');

    expect(bars).toHaveLength(14);
    // The first and the last week are only partly in the period.
    expect(bars[0]).toMatchObject({
      firstDay: '2026-09-30',
      lastDay: '2026-10-04',
      calories: 1500,
    });
    expect(bars[1]).toMatchObject({
      firstDay: '2026-10-05',
      lastDay: '2026-10-11',
      calories: 3000,
    });
    expect(bars[2].calories).toBeNull();
    expect(bars[13]).toEqual({
      firstDay: '2026-12-28',
      lastDay: '2026-12-28',
      calories: 1500,
      goal: 2000,
      isToday: false,
    });
    // Over the 4 days, and not over the 3 weeks, whose average is 2000.
    expect(eaten?.calories).toBe(1875);
  });

  it('should leave out the current week when today is Monday', () => {
    const days = createDays({}).filter(({ day }) => day <= '2026-12-28');

    expect(averagesInPeriod(days, 'threeMonths').bars.at(-1)).toMatchObject({
      firstDay: '2026-12-21',
      lastDay: '2026-12-27',
    });
  });

  describe('the goals', () => {
    const entries = { '2026-12-24': eat(1000), '2026-12-26': eat(1000), '2026-12-28': eat(1000) };
    const changed: Goals = { calories: 2301, protein: 130.5, carbs: 230, fat: 80 };

    it('should be the ones of the days when they stayed the same', () => {
      const days = createDays(entries, (day) => (day === TODAY ? changed : GOALS));

      expect(averagesInPeriod(days, 'week')).toMatchObject({
        goals: GOALS,
        goalsChanged: false,
        daysWithoutGoals: 0,
      });
    });

    it('should be averaged over the days with entries when they changed', () => {
      const days = createDays(entries, (day) => (day >= '2026-12-27' ? changed : GOALS));

      expect(averagesInPeriod(days, 'week')).toMatchObject({
        goals: { calories: 2100, protein: 123.5, carbs: 210, fat: 73.3 },
        goalsChanged: true,
      });
    });

    it('should leave out the days before the first goals, and count them', () => {
      const days = createDays(entries, (day) => (day >= '2026-12-27' ? changed : null));

      expect(averagesInPeriod(days, 'week')).toMatchObject({
        goals: changed,
        goalsChanged: false,
        daysWithoutGoals: 2,
      });
    });

    it('should be missing when no day with entries had them', () => {
      const days = createDays(entries, (day) => (day === TODAY ? changed : null));

      expect(averagesInPeriod(days, 'week')).toMatchObject({ goals: null, daysWithoutGoals: 3 });
    });

    it('should be averaged for a week like its calories', () => {
      const days = createDays({ '2026-12-14': eat(1000), '2026-12-20': eat(1000) }, (day) =>
        day >= '2026-12-19' ? { ...GOALS, calories: 3000 } : GOALS,
      );

      const { bars } = averagesInPeriod(days, 'threeMonths');

      expect(bars.at(-3)).toMatchObject({ firstDay: '2026-12-14', goal: 2500 });
      expect(bars.at(-2)).toMatchObject({ calories: null, goal: 3000 });
    });
  });
});
