import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { caloriesInFood, type Meal, type SavedMeal } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { FoodTexts } from '../core/food-texts';
import { SelectedDay } from '../core/selected-day';
import { describeSavedMeal, usesExtra } from '../saved-meals/describe-saved-meal';
import { SavedMealFoods } from '../saved-meals/saved-meal-foods';
import { Additions, type Tappable } from './additions';
import { describeOrigin } from './food-list';

/**
 * Lists the user's frequent foods or saved meals. Each tap adds the usual amount or one portion, and
 * the row shows how much was added to the meal.
 */
@Component({
  selector: 'app-tap-list',
  imports: [SavedMealFoods, TranslocoDirective],
  templateUrl: './tap-list.html',
  styleUrls: ['../diary/food-row.css', './tap-list.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TapList {
  private readonly additions = inject(Additions);
  private readonly day = inject(SelectedDay).day;
  private readonly texts = inject(FoodTexts);

  readonly foods = input.required<readonly Tappable[]>();
  /** The meal to add to, or `null` until the user chooses one. */
  readonly meal = input.required<Meal | null>();
  /** The user tapped a food or saved meal. */
  readonly tapped = output<Tappable>();
  /** The user wants to choose how much of a saved meal to add. */
  readonly amountWanted = output<SavedMeal>();

  protected readonly rows = computed(() =>
    this.foods().map((food) => ({
      ...describe(food, this.texts),
      ...this.describeAdditions(food.id),
    })),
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
        amount: tally.amount,
        grams: tally.grams,
      },
    };
  }
}

function describe(food: Tappable, texts: FoodTexts) {
  if ('foods' in food) {
    // The amount of a simple one can be changed in the diary.
    return {
      source: food,
      ...describeSavedMeal(food, texts),
      note: null,
      savedMeal: usesExtra(food) ? food : null,
    };
  }
  const { amount, serving, grams } = food.usual;
  return {
    source: food,
    id: food.id,
    /** The saved meal, when it can be added in other amounts. */
    savedMeal: null,
    name: texts.name(food),
    note: describeOrigin(food),
    grams,
    servings: serving === null ? null : texts.count(amount, serving, grams, food.servings),
    calories: caloriesInFood(food, grams),
  };
}
