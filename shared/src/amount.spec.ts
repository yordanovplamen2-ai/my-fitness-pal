import { describe, expect, it } from 'vitest';
import {
  amountFromGrams,
  gramsInAmount,
  maxAmount,
  parseDecimal,
  sameAmountAgain,
  servingsOfAmount,
} from './index';

const SERVINGS = [
  { name: 'medium', grams: 118 },
  { name: 'pizza', grams: 853.5 },
  { name: 'leaf', grams: 0.4 },
];

describe('gramsInAmount', () => {
  it.each([
    [200, null, 200],
    [0.1, null, 0.1],
    [33.3, null, 33.3],
    [5000, null, 5000],
    [1, 'medium', 118],
    [0.33, 'medium', 38.9],
    [0.25, 'pizza', 213.4],
    [100, 'leaf', 40],
  ])('should be for %s of serving %s %s g', (amount, serving, grams) => {
    expect(gramsInAmount(amount, serving, SERVINGS)).toBe(grams);
  });

  it.each([
    [0, null],
    [-1, null],
    [0.05, null],
    [100.25, null],
    [5000.1, null],
    [NaN, null],
    [Infinity, null],
    ['100', null],
    [null, null],
    [undefined, null],
    [100, undefined],
    [100, 5],
    [0, 'medium'],
    [1.125, 'medium'],
    [6, 'pizza'],
    [0.01, 'leaf'],
    [100.01, 'leaf'],
    [1, 'large'],
    [1, ''],
  ])('should refuse %j of serving %j', (amount, serving) => {
    expect(gramsInAmount(amount, serving, SERVINGS)).toBeNull();
  });
});

describe('servingsOfAmount', () => {
  it.each([
    [{ amount: 0.33, serving: 'medium', grams: 38.9 }, SERVINGS],
    [{ amount: 50, serving: null, grams: 50 }, SERVINGS],
    [{ amount: 50, serving: null, grams: 50 }, []],
  ])('should be all servings for %j', (logged, servings) => {
    expect(servingsOfAmount(logged, servings)).toBe(servings);
  });

  it.each([
    ['unknown servings', null],
    ['no such serving', []],
    ['a serving with another weight', [{ name: 'medium', grams: 150 }]],
  ])('should be one that leads to the same grams for %s', (_, servings) => {
    const logged = { amount: 0.33, serving: 'medium', grams: 38.9 };

    const own = servingsOfAmount(logged, servings);

    expect(own).toEqual([{ name: 'medium', grams: 117.8788 }]);
    expect(gramsInAmount(0.33, 'medium', own)).toBe(38.9);
  });

  it('should be none for grams when they are unknown', () => {
    expect(servingsOfAmount({ amount: 50, serving: null, grams: 50 }, null)).toEqual([]);
  });
});

describe('sameAmountAgain', () => {
  const twoSlices = { amount: 2, serving: 'slice', grams: 60 };

  it.each([
    ['the same servings', [{ name: 'slice', grams: 30 }], twoSlices],
    ['a heavier serving', [{ name: 'slice', grams: 35 }], { ...twoSlices, grams: 70 }],
    ['no such serving', [{ name: 'loaf', grams: 500 }], { amount: 60, serving: null, grams: 60 }],
    [
      'a serving that is too heavy',
      [{ name: 'slice', grams: 3000 }],
      { amount: 60, serving: null, grams: 60 },
    ],
  ])('should be right for a food that now has %s', (_, servings, again) => {
    expect(sameAmountAgain(twoSlices, servings)).toEqual(again);
  });

  it('should keep grams', () => {
    const logged = { amount: 150.5, serving: null, grams: 150.5 };

    expect(sameAmountAgain(logged, [{ name: 'slice', grams: 30 }])).toEqual(logged);
  });
});

describe('amountFromGrams', () => {
  it.each([
    [177, null, 177],
    [177, 'medium', 1.5],
    [200.5, 'medium', 1.7],
    [1, 'pizza', 0],
  ])('should convert %s g to serving %s as %s', (grams, serving, amount) => {
    expect(amountFromGrams(grams, serving, SERVINGS)).toBe(amount);
  });
});

describe('maxAmount', () => {
  it.each([
    [null, 5000],
    ['medium', 42.37],
    ['pizza', 5.85],
    ['leaf', 100],
  ])('should be for serving %s %s, which can be logged', (serving, max) => {
    expect(maxAmount(serving, SERVINGS)).toBe(max);
    expect(gramsInAmount(max, serving, SERVINGS)).not.toBeNull();
  });
});

describe('parseDecimal', () => {
  it.each([
    ['100', 100],
    ['1.5', 1.5],
    ['1,5', 1.5],
    [' 0,25 ', 0.25],
    ['.5', 0.5],
    ['2,', 2],
    ['007', 7],
  ])('should read "%s"', (text, value) => {
    expect(parseDecimal(text, 2)).toBe(value);
  });

  it.each(['', ' ', ',', 'abc', '1e3', '-1', '1 000', '1.5.2', '1,500', '1.500', '1,000.5', '½'])(
    'should refuse "%s"',
    (text) => {
      expect(parseDecimal(text, 2)).toBeNull();
    },
  );
});
