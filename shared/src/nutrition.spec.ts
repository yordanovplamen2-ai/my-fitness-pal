import { describe, expect, it } from 'vitest';
import { nutrientForAmount } from './index';

describe('nutrientForAmount', () => {
  it.each([
    { per100g: 165, grams: 200, expected: 330 },
    { per100g: 3.6, grams: 50, expected: 1.8 },
    { per100g: 0, grams: 80, expected: 0 },
  ])('should be $expected for $grams g at $per100g per 100 g', ({ per100g, grams, expected }) => {
    expect(nutrientForAmount(per100g, grams)).toBeCloseTo(expected);
  });

  it('should keep an unknown nutrient unknown', () => {
    expect(nutrientForAmount(null, 200)).toBeNull();
  });
});
