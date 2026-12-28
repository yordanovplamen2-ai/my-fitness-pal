import { describe, expect, it } from 'vitest';
import {
  type Nutrients,
  nutrientsForAmount,
  nutrientsPer100g,
  roundNutrient,
  totalNutrients,
} from './index';

const BANANA: Nutrients = {
  calories: 89,
  protein: 1.09,
  carbs: 22.84,
  fat: 0.33,
  fibre: 2.6,
  sugar: null,
  saturatedFat: 0.112,
  salt: 0.003,
};

function createNutrients(changes: Partial<Nutrients>): Nutrients {
  return {
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fibre: 0,
    sugar: 0,
    saturatedFat: 0,
    salt: 0,
    ...changes,
  };
}

describe('nutrientsForAmount', () => {
  it('should scale every nutrient exactly, and keep an unknown one unknown', () => {
    expect(nutrientsForAmount(BANANA, 118)).toEqual({
      calories: 105.02,
      protein: 1.2862,
      carbs: 26.9512,
      fat: 0.3894,
      fibre: 3.068,
      sugar: null,
      saturatedFat: 0.13216,
      salt: 0.00354,
    });
  });

  it('should have no errors from floating point', () => {
    const { protein, fat } = nutrientsForAmount({ ...BANANA, protein: 2.3, fat: 1.001 }, 50.1);

    expect([protein, fat]).toEqual([1.1523, 0.501501]);
  });
});

describe('nutrientsPer100g', () => {
  it.each([0.1, 0.3, 33.3, 118, 853.5, 4999.9, 5000])(
    'should return exactly what was scaled to %s g',
    (grams) => {
      const food = { ...BANANA, calories: 899.999, protein: 0.001, fat: 99.999 };

      expect(nutrientsPer100g(nutrientsForAmount(food, grams), grams)).toEqual(food);
    },
  );
});

describe('roundNutrient', () => {
  it.each([
    ['calories', 105.5, 106],
    ['calories', 105.49, 105],
    ['protein', 33.35, 33.4],
    ['fat', 1.15, 1.2],
    ['fibre', 0.04, 0],
    ['salt', 0.125, 0.13],
    ['salt', 1.005, 1.01],
  ] as const)('should round %s of %s to %s', (nutrient, amount, rounded) => {
    expect(roundNutrient(nutrient, amount)).toBe(rounded);
  });
});

describe('totalNutrients', () => {
  it('should be 0 without entries', () => {
    expect(totalNutrients([])).toEqual({ ...createNutrients({}), incomplete: [] });
  });

  it('should add up what is shown for each entry', () => {
    const entry = createNutrients({ calories: 105.4, protein: 0.14, salt: 0.004 });

    // The exact sums would show 316 kcal and 0.4 g for entries that show 105 kcal and 0.1 g.
    expect(totalNutrients([entry, entry, entry])).toMatchObject({
      calories: 315,
      protein: 0.3,
      salt: 0,
    });
  });

  it("should be the same for a day as the total of its meals' totals", () => {
    const meals = [
      [0.5, 105.4, 88.88].map((calories) => createNutrients({ calories, fat: calories / 7 })),
      [33.3, 0.49].map((calories) => createNutrients({ calories, fat: calories / 7 })),
    ];

    const day = totalNutrients(meals.flat());

    const ofMeals = totalNutrients(meals.map(totalNutrients));
    expect(day).toEqual(ofMeals);
    expect(day.calories).toBe(1 + 105 + 89 + 33 + 0);
  });

  it('should add up the known amounts and say that the total is incomplete', () => {
    const total = totalNutrients([
      createNutrients({ sugar: 5, fibre: null }),
      createNutrients({ sugar: null, fibre: null }),
    ]);

    expect(total).toMatchObject({ sugar: 5, fibre: null, salt: 0 });
    expect(total.incomplete).toEqual(['fibre', 'sugar']);
  });
});
