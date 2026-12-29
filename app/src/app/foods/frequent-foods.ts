import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { caloriesInFood, type Meal } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { SelectedDay } from '../core/selected-day';
import { describeSavedMeal } from '../saved-meals/describe-saved-meal';
import { Additions, type Tappable } from './additions';
import { describeOrigin } from './food-list';

/**
 * Lists the user's frequent foods or saved meals. Each tap adds the usual amount or one portion, and
 * the row shows how much was added to the meal.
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

  readonly foods = input.required<readonly Tappable[]>();
  /** The meal to add to, or `null` until the user chooses one. */
  readonly meal = input.required<Meal | null>();
  /** The user tapped a food or saved meal. */
  readonly tapped = output<Tappable>();

  protected readonly rows = computed(() =>
    this.foods().map((food) => ({ ...describe(food), ...this.describeAdditions(food.id) })),
  );

  private describeAdditions(sourceId: string) {
    const [day, meal] = [this.day(), this.meal()];
    const tally = this.additions.tally(sourceId, day, meal);
    return {
      saving: this.additions
        .all()
        .some((addition) => addition.sourceId === sourceId && addition.state === 'saving'),
      problem: this.additions.findFailed(sourceId, day, meal)?.state,
      added: tally && {
        amount: tally.amount?.toLocaleString(),
        grams: tally.grams.toLocaleString(),
      },
    };
  }
}

function describe(food: Tappable) {
  if ('foods' in food) {
    return { source: food, ...describeSavedMeal(food), note: null };
  }
  const { amount, serving, grams } = food.usual;
  return {
    source: food,
    id: food.id,
    /** The names of the foods in a saved meal. */
    foods: null,
    name: food.name,
    note: describeOrigin(food),
    amount: amount.toLocaleString(),
    serving,
    grams: grams.toLocaleString(),
    calories: caloriesInFood(food, grams).toLocaleString(),
  };
}
