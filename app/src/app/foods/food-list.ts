import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import {
  caloriesInFood,
  type FoundFood,
  type MyFood,
  type UsdaFood,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { FoodTexts } from '../core/food-texts';

/** A food that can be logged: one of ours, or one that is saved to our database when logged. */
export type LoggableFood = FoundFood | MyFood | UsdaFood;

/**
 * Lists foods to choose from, each with a serving and its calories.
 */
@Component({
  selector: 'app-food-list',
  imports: [TranslocoDirective],
  templateUrl: './food-list.html',
  styleUrls: ['../diary/food-row.css', './food-list.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FoodList {
  private readonly texts = inject(FoodTexts);

  readonly foods = input.required<readonly LoggableFood[]>();
  /** Whether other foods are being loaded. */
  readonly busy = input(false);
  /** The user chose a food. */
  readonly chosen = output<LoggableFood>();

  protected readonly rows = computed(() => this.foods().map((food) => describe(food, this.texts)));
}

/**
 * Finds the text that says who added a food, or who can see it.
 *
 * @param food - The food.
 * @returns The key of the text, or `null` for none.
 */
export function describeOrigin(food: LoggableFood): string | null {
  if ('addedBy' in food) {
    if (food.addedBy) {
      return { me: 'foods.addedByMe', other: 'foods.addedByUser' }[food.addedBy];
    }
    return food.fromOpenFoodFacts ? 'foods.fromOpenFoodFacts' : null;
  }
  if ('copyOf' in food && food.copyOf) {
    return 'foods.copy';
  }
  return 'shared' in food && food.shared ? 'foods.shared' : null;
}

function describe(food: LoggableFood, texts: FoodTexts) {
  const serving = food.servings.at(0);
  const grams = serving?.grams ?? 100;
  return {
    source: food,
    id: 'id' in food ? food.id : food.usdaId,
    name: texts.name(food),
    note: describeOrigin(food),
    serving: serving && texts.serving(serving),
    grams,
    calories: caloriesInFood(food, grams),
  };
}
