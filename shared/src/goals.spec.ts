import { describe, expect, it } from 'vitest';
import {
  caloriesInMacros,
  gramsToPercentages,
  isCalorieGoal,
  isMacroGoal,
  percentagesToGrams,
  totalPercentage,
} from './index';

const macros = <T>(protein: T, carbs: T, fat: T) => ({ protein, carbs, fat });

describe('percentagesToGrams', () => {
  it.each([
    [2000, macros(30, 40, 30), macros(150, 200, 66.7)],
    [1800, macros(25, 50, 25), macros(112.5, 225, 50)],
    [2000, macros(0, 0, 100), macros(0, 0, 222.2)],
  ])('should convert at %s kcal', (calories, percentages, grams) => {
    expect(percentagesToGrams(percentages, calories)).toEqual(grams);
  });

  it('should keep an empty field empty', () => {
    expect(percentagesToGrams(macros(30, null, 0), 2000)).toEqual(macros(150, null, 0));
  });
});

describe('gramsToPercentages', () => {
  it.each([
    [2000, macros(150, 200, 66.7), macros(30, 40, 30)],
    [2000, macros(100, 100, 50), macros(20, 20, 23)],
    [1200, macros(100, 100, 44.4), macros(34, 33, 33)],
  ])('should convert at %s kcal', (calories, grams, percentages) => {
    expect(gramsToPercentages(grams, calories)).toEqual(percentages);
  });

  it('should keep an empty field empty', () => {
    expect(gramsToPercentages(macros(150, null, 0), 2000)).toEqual(macros(30, null, 0));
  });

  it('should give back all whole percentages that were converted to grams', () => {
    const changed: unknown[] = [];
    for (const calories of [500, 501, 777, 1200, 1999, 2000, 3333, 10_000]) {
      for (let protein = 0; protein <= 100; protein++) {
        for (let carbs = 0; carbs <= 100 - protein; carbs++) {
          const before = macros(protein, carbs, 100 - protein - carbs);
          const after = gramsToPercentages(percentagesToGrams(before, calories), calories);
          if (JSON.stringify(after) !== JSON.stringify(before)) {
            changed.push({ calories, before, after });
          }
        }
      }
    }

    expect(changed).toEqual([]);
  });
});

describe('totals', () => {
  it('should add up percentages, with empty fields as 0', () => {
    expect(totalPercentage(macros(30, 40, 30))).toBe(100);
    expect(totalPercentage(macros(30, null, 30))).toBe(60);
  });

  it('should add up the calories in macros, with empty fields as 0', () => {
    expect(caloriesInMacros(macros(150, 200, 66.7))).toBe(2000);
    expect(caloriesInMacros(macros(null, null, 10))).toBe(90);
  });
});

describe('limits', () => {
  it.each([
    [500, true],
    [10_000, true],
    [499, false],
    [10_001, false],
    [2000.5, false],
    ['2000', false],
    [null, false],
    [NaN, false],
  ])('should check %j calories', (value, valid) => {
    expect(isCalorieGoal(value)).toBe(valid);
  });

  it.each([
    [0, true],
    [66.7, true],
    [2500, true],
    [-0.1, false],
    [2500.1, false],
    [66.67, false],
    ['100', false],
    [null, false],
    [NaN, false],
  ])('should check %j grams', (value, valid) => {
    expect(isMacroGoal(value)).toBe(valid);
  });

  it('should allow every tenth of a gram', () => {
    const tenths = Array.from({ length: 25_001 }, (_, index) => Number((index / 10).toFixed(1)));

    expect(tenths.filter((grams) => !isMacroGoal(grams))).toEqual([]);
  });
});
