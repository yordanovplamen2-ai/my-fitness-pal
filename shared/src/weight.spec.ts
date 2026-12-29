import { describe, expect, it } from 'vitest';
import {
  addDays,
  calculateTrend,
  canHaveWeight,
  firstTrendDay,
  firstWeightDay,
  isWeight,
  parseWeight,
  type Period,
  trendInPeriod,
  type Weight,
} from './index';

const TODAY = '2026-12-28';
/** Weights by how many days ago they were logged, oldest first. */
const log = (...weights: [daysAgo: number, kilograms: number][]): Weight[] =>
  weights.map(([daysAgo, kilograms]) => ({ day: addDays(TODAY, -daysAgo), kilograms }));
const round = (value: number) => Math.round(value * 100) / 100;

describe('isWeight', () => {
  it.each([
    [20, true],
    [500, true],
    [82.4, true],
    [19.9, false],
    [500.1, false],
    [0, false],
    [-82, false],
    [1e300, false],
    [Infinity, false],
    [NaN, false],
    [82.45, false],
    ['82', false],
    [null, false],
    [undefined, false],
  ])('should check %j', (value, valid) => {
    expect(isWeight(value)).toBe(valid);
  });

  it('should allow every tenth of a kilogram', () => {
    const tenths = Array.from({ length: 4801 }, (_, index) => Number((20 + index / 10).toFixed(1)));

    expect(tenths.filter((kilograms) => !isWeight(kilograms))).toEqual([]);
  });
});

describe('parseWeight', () => {
  it.each([
    ['82', 82],
    ['82.4', 82.4],
    [' 82,4 ', 82.4],
    ['82.45', null],
    ['82,4,1', null],
    ['1.082', null],
    ['0', null],
    ['-82', null],
    ['9999', null],
    ['8e1', null],
    ['82 kg', null],
    ['', null],
  ])('should read %j as %j', (text, kilograms) => {
    expect(parseWeight(text)).toBe(kilograms);
  });
});

describe('canHaveWeight', () => {
  it.each([
    // At 12:00 UTC it is still the 28th in the west, and already the 29th in the east.
    ['2026-12-28T12:00:00Z', '2026-12-30', false],
    ['2026-12-28T12:00:00Z', '2026-12-29', true],
    ['2026-12-28T12:00:00Z', '2026-09-29', true],
    ['2026-12-28T12:00:00Z', '2026-09-28', false],
    ['2026-12-28T11:59:59Z', '2026-09-28', true],
  ])('should at %s answer for %s with %s', (now, day, accepted) => {
    expect(canHaveWeight(day, new Date(now))).toBe(accepted);
  });

  it('should accept the first day that the app offers', () => {
    expect(firstWeightDay(TODAY)).toBe('2026-09-29');
    expect(firstTrendDay(TODAY)).toBe('2026-07-01');
  });
});

describe('calculateTrend', () => {
  it.each<[string, Weight[], number[]]>([
    ['no weights', [], []],
    ['one weight', log([0, 82.4]), [82.4]],
    ['the same weight again', log([9, 80], [4, 80], [0, 80]), [80, 80, 80]],
    ['a day between', log([1, 80], [0, 90]), [80, 80.94]],
    ['a week between', log([7, 80], [0, 90]), [80, 85]],
    ['two weeks between', log([14, 80], [0, 90]), [80, 87.5]],
    ['a long gap', log([90, 80], [0, 90]), [80, 90]],
    // Seven days of 90 weigh as much as one after a week.
    [
      'every day',
      log([7, 80], [6, 90], [5, 90], [4, 90], [3, 90], [2, 90], [1, 90], [0, 90]),
      [80, 80.94, 81.8, 82.57, 83.27, 83.9, 84.48, 85],
    ],
    ['a single high day', log([2, 80], [1, 83], [0, 80]), [80, 80.28, 80.26]],
  ])('should smooth %s', (_, weights, expected) => {
    expect(calculateTrend(weights).map(({ trend }) => round(trend))).toEqual(expected);
  });

  it('should not change earlier days with a later weight', () => {
    const weights = log([20, 80], [9, 82], [3, 79], [0, 90]);

    expect(calculateTrend(weights).slice(0, 3)).toEqual(calculateTrend(weights.slice(0, 3)));
  });
});

describe('trendInPeriod', () => {
  const show = (weights: Weight[], period: Period = 'week', today = TODAY) => {
    const { line, change, weights: logged } = trendInPeriod(weights, period, today);
    return {
      line: line.map(({ day, trend }) => [day, round(trend)]),
      change,
      logged: logged.map(({ day }) => day),
    };
  };

  it.each([
    ['week', '2026-12-22'],
    ['month', '2026-11-29'],
    ['threeMonths', '2026-09-29'],
  ] as const)('should show a %s from %s to today', (period, firstDay) => {
    expect(trendInPeriod([], period, TODAY)).toEqual({
      firstDay,
      lastDay: TODAY,
      weights: [],
      line: [],
      change: null,
    });
  });

  it('should have a point but no change with one weight', () => {
    expect(show(log([2, 82.4]))).toEqual({
      line: [['2026-12-26', 82.4]],
      change: null,
      logged: ['2026-12-26'],
    });
  });

  it('should have a line from the first to the last of two weights', () => {
    expect(show(log([5, 80], [1, 78]))).toEqual({
      line: [
        ['2026-12-23', 80],
        ['2026-12-27', 79.35],
      ],
      change: -0.7,
      logged: ['2026-12-23', '2026-12-27'],
    });
  });

  it('should count weights before the period, and start the line with it', () => {
    // The trend goes from 80 to 85 between 18 and 25 December, and 4 of these 7 days are before.
    expect(show(log([10, 80], [3, 90]))).toEqual({
      line: [
        ['2026-12-22', 82.86],
        ['2026-12-25', 85],
      ],
      change: 2.1,
      logged: ['2026-12-25'],
    });
  });

  it('should not draw a point twice when the period starts with a weight', () => {
    expect(show(log([10, 80], [6, 80], [0, 80])).line).toEqual([
      ['2026-12-22', 80],
      ['2026-12-28', 80],
    ]);
  });

  it.each([
    [90, 2],
    [91, 1],
  ])('should with a gap of %s days before the period have %s points', (gap, points) => {
    expect(show(log([6 + gap, 80], [1, 90])).line).toHaveLength(points);
  });

  it('should be empty when all weights are before the period', () => {
    expect(show(log([30, 80], [7, 81]))).toEqual({ line: [], change: null, logged: [] });
    expect(show(log([30, 80], [7, 81]), 'month').line).toHaveLength(2);
  });

  it('should also show the weight of a later day after flying west', () => {
    const { lastDay, firstDay, weights } = trendInPeriod(log([0, 80]), 'week', '2026-12-27');

    expect([firstDay, lastDay, weights.length]).toEqual(['2026-12-22', TODAY, 1]);
  });

  it('should be the same whether or not older weights are loaded', () => {
    const old = log([200, 120], [182, 120]);
    const loaded = log([100, 80], [60, 81], [2, 79]);

    const [all, some] = [[...old, ...loaded], loaded].map((weights) =>
      trendInPeriod(weights, 'threeMonths', TODAY),
    );
    expect(all.line.map(({ trend }) => round(trend))).toEqual(
      some.line.map(({ trend }) => round(trend)),
    );
  });
});
