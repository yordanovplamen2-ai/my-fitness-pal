import { describe, expect, it } from 'vitest';
import {
  isTooHeavy,
  multiplyFoods,
  nutrientsInSavedMeal,
  type SavedMealFood,
  servingsOfSavedMeal,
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

describe('servingsOfSavedMeal', () => {
  it('should be one portion with the weight of all foods', () => {
    expect(servingsOfSavedMeal([BREAD, JAM])).toEqual([{ name: 'portion', grams: 85.5 }]);
  });
});

describe('nutrientsInSavedMeal', () => {
  it('should add up the foods as they are shown, and name what some of them do not know', () => {
    expect(nutrientsInSavedMeal([BREAD, JAM])).toEqual({
      calories: 176 + 39,
      protein: 8.6,
      carbs: 29.9 + 9.3,
      fat: 2.5,
      fibre: 4.2,
      sugar: null,
      saturatedFat: 0.6,
      salt: 0.77,
      incomplete: ['fibre', 'sugar'],
    });
  });

  it('should multiply the total by the portions', () => {
    expect(nutrientsInSavedMeal([BREAD, JAM], 1.5)).toMatchObject({ calories: 322.5, sugar: null });
  });
});

describe('isTooHeavy', () => {
  it.each([
    [[], false],
    [[5000], false],
    [[2500, 2500], false],
    [[5000, 0.1], true],
  ])('should tell for foods of %j g: %s', (weights, expected) => {
    expect(isTooHeavy(weights.map((grams) => ({ ...JAM, grams })))).toBe(expected);
  });
});

describe('multiplyFoods', () => {
  it.each([
    [1, { amount: 2, serving: 'slice', grams: 70 }],
    [0.5, { amount: 1, serving: 'slice', grams: 35 }],
    [0.33, { amount: 0.66, serving: 'slice', grams: 23.1 }],
    [0.001, { amount: 0.1, serving: null, grams: 0.1 }],
  ])('should keep servings in %s portions where they are exact', (portions, expected) => {
    expect(multiplyFoods([BREAD], portions)).toEqual([{ ...BREAD, ...expected }]);
  });

  it('should multiply grams', () => {
    expect(multiplyFoods([JAM], 2)).toEqual([{ ...JAM, amount: 31, grams: 31 }]);
  });
});
