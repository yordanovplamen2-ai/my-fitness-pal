import { describe, expect, it } from 'vitest';
import {
  addUpFoods,
  divideFoods,
  isPortions,
  isTooHeavy,
  maxSavedMealAmount,
  multiplyFoods,
  nutrientsInShare,
  type SavedMealFood,
  servingsOfSavedMeal,
  takeAmount,
} from './index';

const BREAD: SavedMealFood = {
  foodId: 'bread',
  name: 'Bread',
  servings: [{ name: 'slice', grams: 35 }],
  amount: 2,
  serving: 'slice',
  grams: 70,
  calories: 252,
  protein: 12.35,
  carbs: 42.7,
  fat: 3.5,
  fibre: 6,
  sugar: null,
  saturatedFat: 0.7,
  salt: 1.1,
};
const JAM: SavedMealFood = {
  ...BREAD,
  foodId: null,
  name: 'Jam',
  servings: [],
  amount: 15.5,
  serving: null,
  grams: 15.5,
  calories: 250,
  protein: 0,
  carbs: 60,
  fat: 0,
  fibre: null,
  salt: 0,
};

/** 1,000 g of bread, which weigh 1,250 g once they are cooked. */
const DISH = addUpFoods([{ ...BREAD, amount: 1000, serving: null, grams: 1000 }], {
  portions: 3,
  cookedGrams: 1250,
});

describe('addUpFoods', () => {
  it('should add up the foods as they are shown, and name what some of them do not know', () => {
    expect(addUpFoods([BREAD, JAM])).toEqual({
      ...{ portions: 1, cookedGrams: null, grams: 85.5 },
      nutrients: {
        calories: 176 + 39,
        protein: 8.6,
        carbs: 29.9 + 9.3,
        fat: 2.5,
        fibre: 4.2,
        sugar: null,
        saturatedFat: 0.6,
        salt: 0.77,
        incomplete: ['fibre', 'sugar'],
      },
    });
  });
});

describe('servingsOfSavedMeal', () => {
  it.each([
    [{ portions: 1, cookedGrams: null }, 85.5],
    [{ portions: 2, cookedGrams: null }, 42.75],
    [{ portions: 3, cookedGrams: 100 }, 33.3333],
    [{ portions: 100, cookedGrams: 1 }, 0.1],
  ])('should be one portion for %j, with %s g', (makes, grams) => {
    const whole = addUpFoods([BREAD, JAM], makes);
    expect(servingsOfSavedMeal(whole)).toEqual([{ name: 'portion', grams }]);
  });
});

describe('takeAmount', () => {
  it.each([
    [3, 'portion', { grams: 1250, share: 1 }],
    [1.5, 'portion', { grams: 625, share: 0.5 }],
    [1250, null, { grams: 1250, share: 1 }],
    [312.5, null, { grams: 312.5, share: 0.25 }],
  ])('should find the grams and the share of %s in "%s"', (amount, serving, expected) => {
    expect(takeAmount(DISH, { amount, serving })).toEqual({ amount, serving, ...expected });
  });

  it.each([
    [0, 'portion'],
    [-1, 'portion'],
    [1.125, 'portion'],
    [12.1, 'portion'],
    [1, 'slice'],
    ['1', 'portion'],
    [undefined, undefined],
    [0, null],
    [5000.1, null],
  ])('should refuse %j in "%s"', (amount, serving) => {
    expect(takeAmount(DISH, { amount, serving })).toBeNull();
  });

  it('should refuse grams without a cooked weight', () => {
    expect(takeAmount({ ...DISH, cookedGrams: null }, { amount: 100, serving: null })).toBeNull();
  });

  it('should refuse more than 5 kg of foods, also when they weigh little once cooked', () => {
    const reduced = { ...DISH, cookedGrams: 100 };
    expect(takeAmount(reduced, { amount: 500, serving: null })).toMatchObject({ share: 5 });
    expect(takeAmount(reduced, { amount: 500.1, serving: null })).toBeNull();
  });
});

describe('maxSavedMealAmount', () => {
  it.each([
    [1250, 'portion', 12],
    [1250, null, 5000],
    [100, 'portion', 15],
    [100, null, 500],
    [null, 'portion', 15],
  ])(
    'should be the last accepted amount, with a cooked weight of %s',
    (cookedGrams, serving, max) => {
      const whole = { ...DISH, cookedGrams };
      expect(maxSavedMealAmount(whole, serving)).toBe(max);
      expect(takeAmount(whole, { amount: max, serving })).not.toBeNull();
      const more = max + (serving ? 0.01 : 0.1);
      expect(takeAmount(whole, { amount: more, serving })).toBeNull();
    },
  );
});

describe('isPortions', () => {
  it.each([1, 100])('should accept %s', (value) => {
    expect(isPortions(value)).toBe(true);
  });

  it.each([0, -1, 1.5, 101, NaN, Infinity, '2', null, undefined])('should refuse %j', (value) => {
    expect(isPortions(value)).toBe(false);
  });
});

describe('nutrientsInShare', () => {
  it('should be one portion, or the share of the total', () => {
    const whole = addUpFoods([BREAD, JAM], { portions: 2, cookedGrams: null });
    expect(nutrientsInShare(whole)).toMatchObject({ calories: 107.5, sugar: null });
    expect(nutrientsInShare(whole, 1.5)).toMatchObject({
      ...{ calories: 322.5, sugar: null },
      incomplete: ['fibre', 'sugar'],
    });
  });
});

describe('isTooHeavy', () => {
  it.each([
    [[], 1, null, false],
    [[5000], 1, null, false],
    [[2500, 2500], 1, null, false],
    [[5000, 0.1], 1, null, true],
    [[5000, 5000], 2, null, false],
    [[5000, 5000], 1, 4000, true],
    [[100], 1, 5000.1, true],
    [[100], 2, 10_000, false],
  ])(
    'should tell for %j g in %s portions, cooked %s g: %s',
    (weights, portions, cooked, expected) => {
      const foods = weights.map((grams) => ({ ...JAM, grams }));
      expect(isTooHeavy(addUpFoods(foods, { portions, cookedGrams: cooked }))).toBe(expected);
    },
  );
});

describe('multiplyFoods', () => {
  it.each([
    [1, { amount: 2, serving: 'slice', grams: 70 }],
    [0.5, { amount: 1, serving: 'slice', grams: 35 }],
    [0.33, { amount: 0.66, serving: 'slice', grams: 23.1 }],
    [0.001, { amount: 0.1, serving: null, grams: 0.1 }],
  ])('should keep servings in %s portions where they are exact', (factor, expected) => {
    expect(multiplyFoods([BREAD], factor)).toEqual([{ ...BREAD, ...expected }]);
  });

  it('should multiply grams', () => {
    expect(multiplyFoods([JAM], 2)).toEqual([{ ...JAM, amount: 31, grams: 31 }]);
  });
});

describe('divideFoods', () => {
  it('should lead back to foods above the limits of one portion', () => {
    const foods = [{ ...BREAD, amount: 200, grams: 7000 }];
    expect(multiplyFoods(divideFoods(foods, 3), 3, 3)).toEqual(foods);
    expect(multiplyFoods(foods, 1)).toMatchObject([{ serving: null, grams: 7000 }]);
  });

  it.each([1, 3, 7, 1.05, 100])(
    'should lead back to the same foods for %s portions',
    (portions) => {
      const heavy = { ...JAM, amount: 4999.9, grams: 4999.9 };
      const foods = [BREAD, JAM, { ...BREAD, amount: 0.01, grams: 0.4 }, heavy];
      expect(multiplyFoods(divideFoods(foods, portions), portions)).toEqual(foods);
    },
  );
});
