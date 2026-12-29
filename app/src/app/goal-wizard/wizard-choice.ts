import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RadioButton } from 'primeng/radiobutton';

/** An answer that can be chosen. */
export interface Choice<T> {
  readonly value: T;
  readonly label: string;
}

/**
 * A question of the goal wizard with one answer to choose, and its problem below the question.
 */
@Component({
  selector: 'app-wizard-choice',
  imports: [FormsModule, RadioButton],
  templateUrl: './wizard-choice.html',
  styleUrl: './wizard-choice.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WizardChoice<T> {
  /** Names the question in the page. */
  readonly name = input.required<string>();
  readonly question = input.required<string>();
  readonly hint = input<string>();
  readonly choices = input.required<readonly Choice<T>[]>();
  /** What the user chose, or `null`. */
  readonly chosen = model.required<T | null>();
  /** What is wrong with the answer, or `null`. */
  readonly problem = input.required<string | null>();

  protected readonly describedBy = computed(() => {
    const ids = [this.problem() && `${this.name()}-problem`, this.hint() && `${this.name()}-hint`];
    return ids.filter(Boolean).join(' ') || null;
  });
}
