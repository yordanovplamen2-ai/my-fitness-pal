import { describe, expect, it } from 'vitest';
import { createProduct } from '../dev/fake-open-food-facts';
import { readProduct } from '../src/foods/read-product';

const MACROS = { proteins: 2, carbohydrates: 12, fat: 2.5 };
const COMPLETE = { 'energy-kcal': 80, ...MACROS };

function read(product: Parameters<typeof createProduct>[1]) {
  return readProduct(createProduct('3800123456787', product));
}

function readFood(product: Parameters<typeof createProduct>[1]) {
  const result = read(product);
  expect(result?.food).not.toBeNull();
  return result?.food;
}

function readIncomplete(product: Parameters<typeof createProduct>[1]) {
  const result = read(product);
  return result && !result.food ? result.incomplete : undefined;
}

describe('readProduct', () => {
  it('should convert a complete product', () => {
    const result = read({
      product_name_bg: 'Лютеница',
      product_name_en: 'Lyutenitsa',
      product_name: 'Ljutenica',
      brands: 'Olineza, Other',
      serving_size: '1 spoon (15 g)',
      serving_quantity: '15',
      serving_quantity_unit: 'g',
      nutrients: { ...COMPLETE, fiber: 1.234, sugars: 9, 'saturated-fat': 0.3, salt: 1.1 },
    });

    expect(result).toEqual({
      food: {
        name: 'Lyutenitsa, Olineza',
        calories: 80,
        protein: 2,
        carbs: 12,
        fat: 2.5,
        fibre: 1.23,
        sugar: 9,
        saturatedFat: 0.3,
        salt: 1.1,
        servings: [{ name: 'spoon', grams: 15 }],
      },
      nameBg: 'Лютеница, Olineza',
      otherNames: 'Ljutenica; Other',
    });
  });

  it.each([
    [{ product_name_en: 'Milk', product_name: 'Lait' }, 'Milk'],
    [{ product_name: 'Lait' }, 'Lait'],
    [{ product_name_bg: ' ', product_name_en: '???', product_name: 'Lait' }, 'Lait'],
    [{ product_name: 'Nutella', brands: 'Ferrero, nutella' }, 'Nutella'],
    [{ product_name: undefined, brands: 'Ferrero' }, 'Ferrero'],
    [{ product_name: 'A\u0000B\n C\u202e', brands: ', ' }, 'A B C'],
    [{ product_name: '<b>Salt</b> &amp; &quot;more&quot;' }, '<b>Salt</b> & "more"'],
    [{ product_name: 'x'.repeat(95), brands: 'Long brand' }, 'x'.repeat(95)],
    [{ product_name: `${'x'.repeat(99)}😀` }, 'x'.repeat(99)],
    [{ product_name: 'Milk', brands: 42 }, 'Milk'],
  ])('should name %j', (names, expected) => {
    expect(readFood(names)?.name).toBe(expected);
  });

  it.each([
    // The product's own name is Bulgarian, too.
    [{ product_name_en: 'Milk', product_name: 'Мляко' }, 'Milk', 'Мляко'],
    [{ product_name_bg: 'Мляко', product_name: 'Lait' }, 'Мляко', null],
    [{ product_name_bg: 'Мляко', product_name_en: 'Мляко' }, 'Мляко', null],
    [{ product_name_bg: 'Nutella', product_name_en: 'Nutella' }, 'Nutella', null],
    [{ product_name_en: 'Milk', product_name: 'Молоко с ягодами ы' }, 'Milk', null],
  ])('should name %j in both languages', (names, name, nameBg) => {
    const result = read(names);

    expect(result?.food?.name).toBe(name);
    expect(result?.food && result.nameBg).toBe(nameBg);
  });

  it('should name an incomplete product in Bulgarian', () => {
    const names = { product_name_bg: 'Мляко', product_name_en: 'Milk' };

    expect(readIncomplete({ ...names, nutrients: { fat: 3 } })?.name).toBe('Мляко');
  });

  it('should find words with accents without them, too', () => {
    const result = read({ product_name: 'Crème brûlée', brands: 'Müller' });

    expect(result?.food && result.otherNames).toBe('creme brulee, muller');
  });

  it('should leave unknown nutrients unknown, not 0', () => {
    expect(readFood({ nutrients: COMPLETE })).toMatchObject({
      fibre: null,
      sugar: null,
      saturatedFat: null,
      salt: null,
    });
  });

  it.each([
    ['kJ alone', { 'energy-kj': 335, ...MACROS }, { calories: 80 }],
    ['kJ in place of kcal', { 'energy-kcal': 335, 'energy-kj': 335, ...MACROS }, { calories: 80 }],
    ['sodium', { ...COMPLETE, sodium: 0.4 }, { salt: 1 }],
    ['salt and sodium', { ...COMPLETE, salt: 1.1, sodium: 0.4 }, { salt: 1.1 }],
    [
      'carbs with fibre',
      { 'energy-kcal': 80, proteins: 2, fat: 2.5, 'carbohydrates-total': 12 },
      { carbs: 12 },
    ],
    ['texts', { 'energy-kcal': '80', proteins: '2.0', carbohydrates: '12,0', fat: ' 2.5 ' }, {}],
    ['more sugar than carbs', { ...COMPLETE, sugars: 13 }, { sugar: null }],
    ['impossible salt', { ...COMPLETE, salt: 400 }, { salt: null }],
    ['a negative value', { ...COMPLETE, fiber: -1 }, { fibre: null }],
    ['a text that is no number', { ...COMPLETE, fiber: 'traces' }, { fibre: null }],
  ])('should read %s', (_, nutrients, expected) => {
    expect(readFood({ nutrients })).toMatchObject({
      ...{ calories: 80, protein: 2, carbs: 12, fat: 2.5 },
      ...expected,
    });
  });

  it.each([
    ['no calories', MACROS, { calories: null, protein: 2, carbs: 12, fat: 2.5 }],
    ['no fat', { ...COMPLETE, fat: undefined }, { calories: 80, fat: null }],
    ['too many calories', { ...COMPLETE, 'energy-kcal': 2252 }, { calories: null, protein: 2 }],
    [
      'macros above 100 g',
      { ...COMPLETE, carbohydrates: 99 },
      { calories: 80, protein: null, carbs: null, fat: null },
    ],
    ['calories that do not fit', { ...COMPLETE, 'energy-kcal': 335 }, { calories: 335, fat: 2.5 }],
  ])('should not save a product with %s, but return the rest', (_, nutrients, expected) => {
    expect(readIncomplete({ nutrients })).toMatchObject({
      name: 'Product 3800123456787',
      nutrients: expected,
    });
  });

  it.each([
    ['estimated values', { source: 'estimate' }],
    ['values of the prepared product', { preparation: 'prepared' }],
    ['values for another amount', { per: 'serving' }],
    ['no values', { nutrition: null }],
    ['values of another type', { nutrition: { aggregated_set: { per: '100g', nutrients: [] } } }],
  ])('should not trust %s', (_, product) => {
    expect(Object.values(readIncomplete(product)?.nutrients ?? {})).toEqual(Array(8).fill(null));
  });

  it('should not take "more than" or a calculated value, but "less than"', () => {
    const product = createProduct('3800123456787') as {
      nutrition: { aggregated_set: { nutrients: Record<string, { modifier?: string }> } };
    };
    const { nutrients } = product.nutrition.aggregated_set;
    for (const modifier of ['<', '≤']) {
      nutrients['fat'].modifier = modifier;
      expect(readProduct(product)?.food?.fat).toBe(2.5);
    }

    for (const modifier of ['>', '>=', '≥', '~']) {
      nutrients['fat'].modifier = modifier;
      expect(readProduct(product)?.food).toBeNull();
    }
  });

  it('should count the alcohol on the label', () => {
    const product = createProduct('3800123456787', {
      per: '100ml',
      nutrients: { 'energy-kcal': 43, proteins: 0.5, carbohydrates: 3.5, fat: 0 },
    }) as { nutrition: { aggregated_set: { nutrients: Record<string, object> } } };
    expect(readProduct(product)?.food).toBeNull();

    const alcohol = { value: 5, unit: '% vol', source: 'packaging' };
    product.nutrition.aggregated_set.nutrients['alcohol'] = alcohol;
    expect(readProduct(product)?.food?.calories).toBe(43);

    // Too few calories for so much alcohol.
    alcohol.value = 40;
    expect(readProduct(product)?.food).toBeNull();
  });

  it('should read very long texts quickly', () => {
    const long = `${'1'.repeat(400_000)}x`;
    const start = performance.now();

    readFood({
      ...{ product_name: long, brands: long, serving_size: long },
      ...{ serving_quantity: 30, serving_quantity_unit: 'g' },
    });

    expect(performance.now() - start).toBeLessThan(100);
  });

  it('should return what is known of a product without a name', () => {
    expect(readIncomplete({ product_name: '' })).toMatchObject({
      name: '',
      nutrients: { calories: 80 },
    });
    expect(read({ product_name: '', nutrients: {} })).toBeNull();
  });

  it('should count 1 ml of a drink as 1 g, and show it', () => {
    const drink = {
      per: '100ml',
      serving_size: '330 ml',
      serving_quantity: 330,
      serving_quantity_unit: 'ml',
    };

    expect(readFood(drink)?.servings).toEqual([
      { name: 'serving', grams: 330 },
      { name: '100 ml', grams: 100 },
    ]);
    expect(readFood({ per: '100ml' })?.servings).toEqual([{ name: '100 ml', grams: 100 }]);
  });

  it.each([
    { serving_size: '30 g' },
    { serving_quantity: 0, serving_quantity_unit: 'g' },
    { serving_quantity: 9000, serving_quantity_unit: 'g' },
    { serving_quantity: 30, serving_quantity_unit: 'oz' },
    { serving_quantity: 'a slice', serving_quantity_unit: 'g' },
  ])('should leave out the serving of %j', (serving) => {
    expect(readFood(serving)?.servings).toEqual([]);
  });
});
