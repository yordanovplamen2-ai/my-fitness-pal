import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputText } from 'primeng/inputtext';

/**
 * A labelled text field of a form, with its problem below it.
 */
@Component({
  selector: 'app-food-form-field',
  imports: [FormsModule, InputText],
  templateUrl: './food-form-field.html',
  styleUrl: './food-form-field.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FoodFormField {
  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  /** What the user typed. */
  readonly text = model.required<string>();
  /** What is wrong with the text, or `null`. */
  readonly problem = input.required<string | null>();
  /** The ID of an element with a problem that several fields share. */
  readonly sharedProblemId = input<string | null>(null);
  /** The ID of an element with a hint for this field. */
  readonly hintId = input<string | null>(null);
  readonly maxLength = input<number>();
  readonly numeric = input(false, { transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  /** The user left the field. */
  readonly left = output();

  protected readonly describedBy = computed(() => {
    const problemId = this.problem() ? `${this.fieldId()}-problem` : this.sharedProblemId();
    return [problemId, this.hintId()].filter(Boolean).join(' ') || null;
  });
  protected readonly invalid = computed(() => !!this.problem() || !!this.sharedProblemId());
}
