import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { caloriesInFood, type FrequentFood, type Meal } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { SelectedDay } from '../core/selected-day';
import { Additions, hasFailed } from './additions';
import { describeOrigin } from './food-list';

/**
 * Lists the user's frequent foods. Each tap adds the usual amount once, and the row shows how much
 * was added to the meal.
 */
@Component({
  selector: 'app-frequent-foods',
  imports: [TranslocoDirective],
  templateUrl: './frequent-foods.html',
  styleUrls: ['../diary/food-row.css', './frequent-foods.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FrequentFoods {
  private readonly additions = inject(Additions);
  private readonly day = inject(SelectedDay).day;

  readonly foods = input.required<readonly FrequentFood[]>();
  /** The meal to add to, or `null` until the user chooses one. */
  readonly meal = input.required<Meal | null>();
  /** The user tapped a food. */
  readonly tapped = output<FrequentFood>();

  protected readonly rows = computed(() =>
    this.foods().map((food) => ({ ...describe(food), ...this.describeAdditions(food.id) })),
  );

  private describeAdditions(foodId: string) {
    const additions = this.additions.all().filter((addition) => addition.foodId === foodId);
    const tally = this.additions.tally(foodId, this.day(), this.meal());
    return {
      saving: additions.some(({ state }) => state === 'saving'),
      problem: additions.find(hasFailed)?.state,
      added: tally && {
        amount: tally.amount?.toLocaleString(),
        grams: tally.grams.toLocaleString(),
      },
    };
  }
}

function describe(food: FrequentFood) {
  const { amount, serving, grams } = food.usual;
  return {
    source: food,
    id: food.id,
    name: food.name,
    note: describeOrigin(food),
    amount: amount.toLocaleString(),
    serving,
    grams: grams.toLocaleString(),
    calories: caloriesInFood(food, grams).toLocaleString(),
  };
}
