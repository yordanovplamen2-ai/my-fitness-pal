import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  type FoundFood,
  MAX_DESCRIBED_FOODS,
  MAX_FOOD_QUERY_LENGTH,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { FoodTexts } from '../core/food-texts';
import { injectFocusLater } from '../core/inject-focus-later';
import { describeOrigin } from '../foods/food-list';
import { FoodPicker } from '../saved-meals/food-picker';
import { Draft } from './draft';
import { type DraftRow, limitsOf, readAmount, unitsOf } from './draft-row';

/**
 * The parts of a description, with the food and the amount of each to correct.
 */
@Component({
  selector: 'app-draft-rows',
  imports: [Button, FoodPicker, FormsModule, InputText, TranslocoDirective],
  templateUrl: './draft-rows.html',
  styleUrls: ['../saved-meals/food-rows.css', './draft-rows.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftRows {
  protected readonly draft = inject(Draft);
  private readonly focusLater = injectFocusLater();
  private readonly texts = inject(FoodTexts);

  /** A part was left out, and its button had the focus. */
  readonly removed = output();

  protected readonly maxFoods = MAX_DESCRIBED_FOODS;
  protected readonly shown = computed(() =>
    (this.draft.rows() ?? []).map((row) => describe(row, this.texts)),
  );
  /** The part that the user chooses a food for. */
  protected readonly choosingFor = signal<string | null>(null);

  protected async remove(id: string): Promise<void> {
    await this.draft.remove(id);
    this.removed.emit();
  }

  protected openPicker(id: string): void {
    this.choosingFor.set(id);
    this.focusLater('#picker-query');
  }

  protected closePicker(id: string): void {
    this.choosingFor.set(null);
    this.focusLater(`#choose-${id} button`);
  }

  protected choose(id: string, food: FoundFood): void {
    this.choosingFor.set(null);
    void this.draft.choose(id, food);
    this.focusLater(`#amount-${id}`);
  }
}

function describe(row: DraftRow, texts: FoodTexts) {
  const { id, text, name, state, match, amountText, serving, note, problem } = row;
  const units = match && unitsOf(match);
  return {
    ...{ id, text, state, amountText, serving, problem },
    /** What the search for another food starts with. */
    query: name.slice(0, MAX_FOOD_QUERY_LENGTH).trim(),
    title: match && texts.name(match.kind === 'food' ? match.food : match.savedMeal),
    origin: match?.kind === 'food' ? describeOrigin(match.food) : null,
    isSavedMeal: match?.kind === 'savedMeal',
    servings: texts.options(units?.servings ?? []),
    inGrams: units?.inGrams,
    /** `null` when the amount is not valid. */
    calories: readAmount(row)?.calories ?? null,
    limits: match && limitsOf(match, serving),
    note: note && {
      key: `describe.note.${note.kind}`,
      values: {
        name: note.serving && texts.serving(note.serving).text,
        grams: note.serving?.grams,
      },
    },
  };
}
