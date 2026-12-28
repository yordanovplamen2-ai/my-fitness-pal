import { describe, expect, it } from 'vitest';
import { createUsdaFood } from '../dev/fake-usda';
import { readUsdaFood, type UsdaAnswer } from '../src/foods/usda-food';

const MACROS = { 203: 1, 204: 2, 205: 10 };

function readNutrients(nutrients: Record<number, number>) {
  return readUsdaFood(createUsdaFood(1, 'Soup', { nutrients }));
}

function readServings(foodPortions: UsdaAnswer['foodPortions']) {
  return readUsdaFood({ ...createUsdaFood(1, 'Soup'), foodPortions })?.servings;
}

describe('converting a food from USDA', () => {
  it('should keep its nutrients per 100 g, and convert sodium in mg to salt in g', () => {
    const food = createUsdaFood(2705384, ' Milk, whole ', {
      otherNames: ['leche fresca', 'all types'],
      nutrients: {
        203: 3.27,
        204: 3.2,
        205: 4.63,
        208: 60,
        269: 4.81,
        291: 0,
        307: 38,
        606: 1.8606,
      },
      portions: [['1 cup', 244]],
    });

    expect(readUsdaFood(food)).toEqual({
      usdaId: 2705384,
      name: 'Milk, whole',
      otherNames: 'leche fresca; all types',
      calories: 60,
      protein: 3.27,
      carbs: 4.63,
      fat: 3.2,
      fibre: 0,
      sugar: 4.81,
      saturatedFat: 1.861,
      salt: 0.095,
      servings: [{ name: 'cup', grams: 244 }],
    });
  });

  it('should leave missing optional nutrients unknown', () => {
    expect(readNutrients({ ...MACROS, 208: 62 })).toMatchObject({
      fibre: null,
      sugar: null,
      saturatedFat: null,
      salt: null,
    });
  });

  it.each([
    ['kcal before the same in kJ', { 208: 62, 268: 259 }, 62],
    ['kJ alone', { 268: 418.4 }, 100],
    ['0 kcal', { 208: 0, 268: 0 }, 0],
    ["Atwater's specific factors before the general ones", { 957: 60, 958: 58 }, 58],
    ["Atwater's general factors alone", { 957: 60 }, 60],
  ])('should read the calories from %s', (_, energy, calories) => {
    expect(readNutrients({ ...MACROS, ...energy })?.calories).toBe(calories);
  });

  it.each([
    ['no calories', MACROS],
    ['no protein', { 204: 2, 205: 10, 208: 62 }],
    ['no carbs', { 203: 1, 204: 2, 208: 62 }],
    ['no fat', { 203: 1, 205: 10, 208: 62 }],
    ['negative calories', { ...MACROS, 208: -5 }],
    ['more calories than pure fat', { ...MACROS, 208: 903 }],
    ['more macros than food', { 203: 40, 204: 22, 205: 40, 208: 500 }],
  ])('should leave out a food with %s', (_, nutrients) => {
    expect(readNutrients(nutrients)).toBeNull();
  });

  it('should keep a pure fat, whose rounded macros are slightly above 100 g', () => {
    expect(readNutrients({ 203: 0.11, 204: 100, 205: 0, 208: 902 })).not.toBeNull();
  });

  it('should take impossible optional nutrients as unknown', () => {
    expect(readNutrients({ ...MACROS, 208: 62, 269: 101, 291: -1, 307: 60_000 })).toMatchObject({
      sugar: null,
      fibre: null,
      salt: null,
    });
  });

  it('should not read an amount in an unknown unit', () => {
    const food = createUsdaFood(1, 'Soup');
    const foodNutrients = food.foodNutrients?.map(({ nutrient, amount }) => ({
      nutrient: { ...nutrient, unitName: 'IU' },
      amount,
    }));

    expect(readUsdaFood({ ...food, foodNutrients })).toBeNull();
  });

  it.each(['Branded', 'Foundation', ''])('should leave out the data type "%s"', (dataType) => {
    expect(readUsdaFood(createUsdaFood(1, 'Soup', { dataType }))).toBeNull();
  });

  it('should read the weight of one serving from SR Legacy', () => {
    expect(
      readServings([
        { sequenceNumber: 2, amount: 0.5, modifier: 'fillet', gramWeight: 154 },
        { sequenceNumber: 1, amount: 3, modifier: 'oz', gramWeight: 85 },
        { sequenceNumber: 3, amount: 1, modifier: 'cup (8 fl oz)', gramWeight: 244.04 },
      ]),
    ).toEqual([
      { name: 'fillet', grams: 308 },
      { name: 'cup (8 fl oz)', grams: 244 },
    ]);
  });

  it('should leave out servings that say nothing or have no weight', () => {
    const portions = [
      ['Quantity not specified', 170],
      ['Guideline amount per cup of hot cereal', 100],
      ['5 balls', 50],
      ['1 fl oz (no ice)', 30],
      ['1 cubic inch', 9],
      ['1 slice', 0],
      ['1 truck', 6000],
      ['1 bowl', 250],
      ['1 bowl', 300],
    ] as const;

    expect(readUsdaFood(createUsdaFood(1, 'Soup', { portions }))?.servings).toEqual([
      { name: 'bowl', grams: 250 },
    ]);
  });
});
