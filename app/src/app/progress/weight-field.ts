import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { parseWeight, WEIGHT_RANGE } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { InputText } from 'primeng/inputtext';

/**
 * A labelled text field for a weight in kg, with its limits below it when they are not kept.
 */
@Component({
  selector: 'app-weight-field',
  imports: [FormsModule, InputText, TranslocoDirective],
  templateUrl: './weight-field.html',
  styleUrl: './weight-field.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeightField {
  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  /** What the user typed. */
  readonly text = model.required<string>();

  protected readonly range = WEIGHT_RANGE;
  protected readonly invalid = computed(
    () => this.text().trim() !== '' && parseWeight(this.text()) === null,
  );
}
