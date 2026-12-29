import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { ShownText } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';

/**
 * Names the foods of a saved meal, and how many portions they make when it is more than one.
 */
@Component({
  selector: 'app-saved-meal-foods',
  imports: [TranslocoDirective],
  templateUrl: './saved-meal-foods.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavedMealFoods {
  readonly foods = input.required<readonly ShownText[]>();
  readonly portions = input.required<number>();
}
