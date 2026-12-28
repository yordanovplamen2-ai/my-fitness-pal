import { ChangeDetectionStrategy, Component, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { type Meal, MEALS } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { RadioButton } from 'primeng/radiobutton';

/**
 * Asks in a dialog for one of the four meals.
 */
@Component({
  selector: 'app-meal-choice',
  imports: [FormsModule, RadioButton, TranslocoDirective],
  templateUrl: './meal-choice.html',
  styleUrl: './meal-choice.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MealChoice {
  /** The meal, or `null` until the user chooses one. */
  readonly meal = model.required<Meal | null>();

  protected readonly meals = MEALS;
}
