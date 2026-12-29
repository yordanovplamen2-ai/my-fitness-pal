import { describe, expect, it } from 'vitest';
import { type DescribedAmount, fitAmount, type Serving } from './index';

const EGG: Serving[] = [
  { name: 'large', grams: 50 },
  { name: 'cup, chopped', grams: 136 },
];
const MILK: Serving[] = [
  { name: 'cup', grams: 244 },
  { name: 'tbsp', grams: 15 },
];
const BREAD: Serving[] = [
  { name: 'thin slice', grams: 20 },
  { name: 'large slice', grams: 41 },
];

const serving = (name: string, grams: number): Serving => ({ name, grams });
const of = (amount: number | null, unit: string | null): DescribedAmount => ({ amount, unit });

describe('fitAmount', () => {
  it.each([
    ['grams', of(200, 'g'), EGG, 200, null, null],
    ['rounded grams', of(33.333, 'g'), EGG, 33.3, null, null],
    ['servings', of(2, null), EGG, 2, 'large', null],
    ['servings of a food without any', of(2, null), [], 200, null, 'noServings'],
    ['a unit that is a serving', of(1 / 3, 'cup'), MILK, 0.33, 'cup', null],
    ['a unit with more words', of(1, 'cup'), EGG, 1, 'cup, chopped', null],
    ['a unit after other words', of(2, 'slice'), BREAD, 2, 'thin slice', null],
    ['a size and a unit', of(2, 'large slice'), BREAD, 2, 'large slice', null],
    ['a size that is missing', of(2, 'small slice'), BREAD, 2, 'thin slice', 'otherServing'],
    [
      "a user's own word for it",
      of(2, 'tbsp'),
      [{ name: 'Tablespoon', grams: 9 }],
      2,
      'Tablespoon',
      null,
    ],
    [
      'one of a unit',
      of(2, 'slice'),
      [serving('pack', 500), serving('1 slice (30 g)', 30)],
      2,
      '1 slice (30 g)',
      null,
    ],
    ['half of a food', of(1, null), [serving('half medium', 128)], 1, 'half medium', 'partServing'],
    ['a unit that is missing', of(2, 'glass'), EGG, 2, 'large', 'otherServing'],
    ['a unit of a food without any', of(2, 'glass'), [], 200, null, 'noServings'],
    [
      'several slices as one serving',
      of(1, 'slice'),
      [{ name: '2 slices', grams: 42 }],
      1,
      '2 slices',
      'otherServing',
    ],
    ['a volume without a weight', of(2, 'cup'), [], 480, null, 'asWater'],
    [
      'a spoon without a weight',
      of(1, 'tbsp'),
      [{ name: 'large', grams: 50 }],
      15,
      null,
      'asWater',
    ],
    ['zero', of(0, null), EGG, 0, 'large', null],
    ['far too much', of(1_000_000, 'g'), EGG, 1_000_000, null, null],
    ['an unclear number', of(null, 'g'), EGG, null, null, 'unclear'],
    ['an unclear number of servings', of(null, null), EGG, null, 'large', 'unclear'],
    ['no amount', null, EGG, 100, null, 'noAmount'],
  ])('should fit %s', (_, described, servings, amount, serving, assumption) => {
    expect(fitAmount(described, servings)).toEqual({ amount, serving, assumption });
  });

  it.each([
    [of(200, 'ml'), MILK, 203.3, MILK[0]],
    [of(100, 'ml'), [{ name: 'half cup', grams: 66 }], 55, { name: 'half cup', grams: 66 }],
    [of(1, 'cup'), [{ name: '100 ml', grams: 92 }], 220.8, { name: '100 ml', grams: 92 }],
    [of(1, 'tsp'), MILK, 5.1, MILK[0]],
    [of(1, 'tbsp'), [serving('serving (2 tbsp)', 30)], 15, serving('serving (2 tbsp)', 30)],
    [of(50, 'ml'), [serving('shot (50 ml)', 48)], 48, serving('shot (50 ml)', 48)],
    [of(200, 'ml'), [serving('glass (250 ml)', 250)], 200, serving('glass (250 ml)', 250)],
    [of(1, 'cup'), [serving('1/2 cup', 60)], 120, serving('1/2 cup', 60)],
    [of(1, 'cup'), [serving('1 1/2 cups', 300)], 200, serving('1 1/2 cups', 300)],
    [of(1, 'cup'), [serving('1½ cups', 300)], 200, serving('1½ cups', 300)],
  ])('should take the weight of %j from another volume', (described, servings, amount, basis) => {
    expect(fitAmount(described, servings)).toEqual({
      ...{ amount, serving: null, assumption: 'fromVolume', basis },
    });
  });

  it('should take the last amount when there is none', () => {
    const last = { amount: 3, serving: 'large', grams: 150 };

    expect(fitAmount(null, EGG, last)).toEqual({
      ...{ amount: 3, serving: 'large', assumption: 'lastAmount' },
    });
    expect(fitAmount(of(1, null), EGG, last).amount).toBe(1);
  });
});
