import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  amountDecimals,
  amountFromGrams,
  caloriesInFood,
  gramsInAmount,
  maxAmount,
  parseDecimal,
  type SavedMealFood,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { InputText } from 'primeng/inputtext';
import { FoodTexts } from '../core/food-texts';
import { Numbers } from '../core/numbers';

/** A food in a form, with its amount as it was typed. */
export interface Row {
  /** Only for this form. */
  readonly key: number;
  readonly food: SavedMealFood;
  readonly text: string;
  readonly serving: string | null;
}

/**
 * Starts a row with the amount that a food has.
 *
 * @param food - The food.
 * @param key - A number that no other row of the form has.
 * @param numbers - Writes the amount.
 * @returns The row.
 */
export function toRow(food: SavedMealFood, key: number, numbers: Numbers): Row {
  return { key, food, text: numbers.writeField(food.amount), serving: food.serving };
}

/**
 * Reads the food in a row.
 *
 * @param row - The row.
 * @param portions - How many portions the food is for, which raises the limits.
 * @returns The food with the typed amount, or `null` when that is not valid.
 */
export function readRow({ food, text, serving }: Row, portions = 1): SavedMealFood | null {
  const amount = parseDecimal(text, amountDecimals(serving));
  const grams = gramsInAmount(amount, serving, food.servings, portions);
  if (amount === null || grams === null) {
    return null;
  }
  const { foodId, name, nameBg, servings } = food;
  const { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt } = food;
  const nutrients = { calories, protein, carbs, fat, fibre, sugar, saturatedFat, salt };
  return { foodId, name, nameBg, servings, ...nutrients, amount, serving, grams };
}

/**
 * The foods in a form with their amounts, to change and remove them.
 */
@Component({
  selector: 'app-food-rows',
  imports: [FormsModule, InputText, TranslocoDirective],
  templateUrl: './food-rows.html',
  styleUrl: './food-rows.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FoodRows {
  private readonly numbers = inject(Numbers);
  private readonly texts = inject(FoodTexts);

  readonly rows = model.required<readonly Row[]>();
  /** How many portions the foods are for. */
  readonly portions = input(1);
  /** Whether to mark the foods that the search does not find anymore. */
  readonly marksGone = input(false, { transform: booleanAttribute });
  /** A food was removed, and its button had the focus. */
  readonly removed = output();

  protected readonly shown = computed(() =>
    this.rows().map((row) => describe(row, this.portions(), this.texts)),
  );

  protected remove(key: number): void {
    this.rows.update((rows) => rows.filter((row) => row.key !== key));
    this.removed.emit();
  }

  protected setText(key: number, text: string): void {
    this.change(key, () => ({ text }));
  }

  /** Switches between servings and grams, and converts the amount. */
  protected setServing(key: number, serving: string | null): void {
    this.change(key, (row) => {
      const stored = readRow(row, this.portions());
      return {
        serving,
        ...(stored && {
          text: this.numbers.writeField(
            amountFromGrams(stored.grams, serving, row.food.servings) || null,
          ),
        }),
      };
    });
  }

  private change(key: number, change: (row: Row) => Partial<Row>): void {
    this.rows.update((rows) =>
      rows.map((row) => (row.key === key ? { ...row, ...change(row) } : row)),
    );
  }
}

function describe(row: Row, portions: number, texts: FoodTexts) {
  const { key, food, text, serving } = row;
  const stored = readRow(row, portions);
  return {
    key,
    name: texts.name(food),
    isGone: food.foodId === null,
    text,
    serving,
    servings: texts.options(food.servings),
    /** `null` when the amount is not valid. */
    calories: stored && caloriesInFood(food, stored.grams),
    limits: {
      max: maxAmount(serving, food.servings, portions),
      decimals: amountDecimals(serving),
    },
  };
}
