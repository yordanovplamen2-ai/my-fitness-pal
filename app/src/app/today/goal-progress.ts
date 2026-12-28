import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type Macro, roundNutrient } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { ProgressBar } from 'primeng/progressbar';

/**
 * Shows how much of a goal was eaten. Without a goal, it shows only what was eaten.
 *
 * Going over looks the same as staying below (ADR-0006), with a full bar.
 */
@Component({
  selector: 'app-goal-progress',
  imports: [ProgressBar, TranslocoDirective],
  templateUrl: './goal-progress.html',
  styleUrl: './goal-progress.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalProgress {
  readonly eaten = input.required<number>();
  /** The daily goal, or `null` when there is none. */
  readonly goal = input.required<number | null>();
  /** Only calories say what is left. */
  readonly nutrient = input.required<'calories' | Macro>();

  protected readonly unit = computed(() => (this.nutrient() === 'calories' ? 'kcal' : 'g'));
  protected readonly roundedEaten = computed(() => roundNutrient(this.nutrient(), this.eaten()));
  /** Uses the rounded amount, so that the numbers on the page add up. */
  protected readonly left = computed(() => {
    const goal = this.goal();
    if (goal === null) {
      return null;
    }
    const left = goal - this.roundedEaten();
    return { over: left < 0, amount: Math.abs(left) };
  });
  protected readonly percentage = computed(() => {
    const [eaten, goal] = [this.roundedEaten(), this.goal() ?? 0];
    // A macro's goal can be 0.
    return eaten >= goal && eaten > 0 ? 100 : (eaten / (goal || 1)) * 100;
  });
}
