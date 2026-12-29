import { createCalorieAxis } from './calorie-axis';

describe('createCalorieAxis', () => {
  it.each([
    [[], [0, 100]],
    [[0], [0, 100]],
    [
      [430, 380],
      [0, 100, 200, 300, 400, 500],
    ],
    [
      [1850, 2000],
      [0, 500, 1000, 1500, 2000],
    ],
    [[2501], [0, 1000, 2000, 3000]],
    [[45_000], [0, 10_000, 20_000, 30_000, 40_000, 50_000]],
  ])('should start at 0 and have room for %j', (calories, ticks) => {
    expect(createCalorieAxis(calories)).toEqual({ max: ticks.at(-1), ticks });
  });
});
