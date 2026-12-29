import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { caloriesInFood, type Meal, type SavedMeal } from '@calorie-tracker/shared';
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
  selector: 'app-tap-list',
  imports: [TranslocoDirective],
  templateUrl: './tap-list.html',
  styleUrls: ['../diary/food-row.css', './tap-list.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TapList {
  private readonly additions = inject(Additions);
  private readonly day = inject(SelectedDay).day;

  readonly foods = input.required<readonly Tappable[]>();
  /** The meal to add to, or `null` until the user chooses one. */
  readonly meal = input.required<Meal | null>();
  /** The user tapped a food or saved meal. */
  readonly tapped = output<Tappable>();
  /** The user wants to choose how much of a saved meal to add. */
  readonly amountWanted = output<SavedMeal>();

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
    // The amount of a simple one can be changed in the diary.
    const hasAmounts = food.portions > 1 || food.cookedGrams !== null;
    return {
      source: food,
      ...describeSavedMeal(food),
      note: null,
      savedMeal: hasAmounts ? food : null,
    };
  }
  const { amount, serving, grams } = food.usual;
  return {
    source: food,
    id: food.id,
    /** The names of the foods in a saved meal. */
    foods: null,
    portions: 1,
    /** The saved meal, when it can be added in other amounts. */
    savedMeal: null,
    name: food.name,
    note: describeOrigin(food),
    amount: amount.toLocaleString(),
    serving,
    grams: grams.toLocaleString(),
    calories: caloriesInFood(food, grams).toLocaleString(),
  };
}
