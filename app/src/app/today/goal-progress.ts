import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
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
  /** Calories are shown whole and macros with one decimal. Only calories say what is left. */
  readonly unit = input.required<'kcal' | 'g'>();

  protected readonly roundedEaten = computed(() => {
    const factor = this.unit() === 'kcal' ? 1 : 10;
    return Math.round(this.eaten() * factor) / factor;
  });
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
