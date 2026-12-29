import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  type Amount,
  amountDecimals,
  amountFromGrams,
  caloriesInFood,
  type Entry,
  type FoodNames,
  gramsInAmount,
  maxAmount,
  maxSavedMealAmount,
  type Meal,
  type Nutrients,
  nutrientsInShare,
  parseDecimal,
  roundNutrient,
  roundTo,
  type Serving,
  type SessionResponse,
  takeAmount,
  type WholeSavedMeal,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { FoodTexts } from '../core/food-texts';
import { Numbers } from '../core/numbers';
import { SessionService } from '../session/session.service';
import { MealChoice } from './meal-choice';

interface Named extends FoodNames {
  readonly servings: readonly Serving[];
}

/** What the dialog needs to know about a food, with its nutrients per 100 g. */
interface SingleFood extends Named, Nutrients {
  readonly whole?: undefined;
}

/** What the dialog needs to know about a saved meal. */
interface DialogSavedMeal extends Named {
  readonly whole: WholeSavedMeal;
}

/** What the dialog asks the amount of. */
export type DialogFood = SingleFood | DialogSavedMeal;

/** What the user entered. */
export interface EntryValues extends Amount {
  readonly meal: Meal;
}

/**
 * The dialog that asks for the amount and the meal of a food, for a new entry or a logged one.
 */
@Component({
  selector: 'app-entry-dialog',
  imports: [Button, Dialog, FormsModule, InputText, MealChoice, Message, TranslocoDirective],
  templateUrl: './entry-dialog.html',
  styleUrl: './entry-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EntryDialog<T extends DialogFood> {
  private readonly document = inject(DOCUMENT);
  private readonly numbers = inject(Numbers);
  private readonly session = inject(SessionService);
  private readonly texts = inject(FoodTexts);

  /** The meal, or `null` until the user chooses one. */
  readonly meal = model.required<Meal | null>();
  readonly submitLabel = input.required<string>();
  /** What to say when saving failed. */
  readonly failedText = input.required<string>();
  /** Stores the entry. The dialog closes without {@link saved} when the answer is `null`. */
  readonly save =
    input.required<
      (user: SessionResponse, food: T, values: EntryValues) => Promise<Entry | null>
    >();
  /** Gets the focus when the button that opened the dialog is gone. */
  readonly fallbackFocus = input<HTMLElement>();
  readonly saved = output<Entry>();
  /** The dialog is gone from the page. */
  readonly closed = output();

  private opener: Element | null = null;

  protected readonly visible = signal(false);
  /** The food in the dialog, also after it was closed. */
  readonly food = signal<T | null>(null);
  /** What the user typed as the amount. */
  protected readonly text = signal('');
  /** The name of the chosen serving, or `null` for grams. */
  protected readonly serving = signal<string | null>(null);
  /** What it started with. */
  private readonly start = signal<string | null>(null);
  /** Whether the amount or the meal differs from what it started with. */
  readonly changed = computed(() => this.start() !== this.describeInput());
  readonly saving = signal(false);
  protected readonly failed = signal(false);

  /** The name to show. */
  protected readonly name = computed(() => {
    const food = this.food();
    return food && this.texts.name(food);
  });
  protected readonly servings = computed(() => this.food()?.servings ?? []);
  protected readonly options = computed(() => this.texts.options(this.servings()));
  private readonly amount = computed(() =>
    parseDecimal(this.text(), amountDecimals(this.serving())),
  );
  /** The amount of a saved meal, or `null` when it is not valid. */
  private readonly taken = computed(() => {
    const whole = this.food()?.whole;
    return whole ? takeAmount(whole, { amount: this.amount(), serving: this.serving() }) : null;
  });
  private readonly grams = computed(() =>
    this.food()?.whole
      ? (this.taken()?.grams ?? null)
      : gramsInAmount(this.amount(), this.serving(), this.servings()),
  );
  protected readonly calories = computed(() => {
    const food: DialogFood | null = this.food();
    const [taken, grams] = [this.taken(), this.grams()];
    if (!food || grams === null) {
      return null;
    }
    const calories = food.whole
      ? roundNutrient('calories', nutrientsInShare(food.whole, taken?.share).calories)
      : caloriesInFood(food, grams);
    return calories;
  });
  /** The weight of a cooked portion, to show it. */
  protected readonly cookedPortion = computed(() =>
    this.food()?.whole?.cookedGrams ? roundTo(this.servings()[0].grams, 1) : null,
  );
  /** Whether grams can be chosen. The foods of a saved meal weigh something else once cooked. */
  protected readonly hasGrams = computed(
    () => !this.food()?.whole || this.cookedPortion() !== null,
  );
  protected readonly invalid = computed(() => this.text().trim() !== '' && this.grams() === null);
  protected readonly limits = computed(() => {
    const [whole, serving] = [this.food()?.whole, this.serving()];
    const max = whole ? maxSavedMealAmount(whole, serving) : maxAmount(serving, this.servings());
    return { max, decimals: amountDecimals(serving) };
  });
  protected readonly complete = computed(() => this.grams() !== null && this.meal() !== null);

  /**
   * Asks for the amount of a food and the meal.
   *
   * @param food - The food.
   * @param start - The amount to start with, and the meal when it differs from the current one.
   */
  open(food: T, start: Amount & { readonly meal?: Meal }): void {
    this.opener = this.document.activeElement;
    if (this.saving()) {
      // Escape closed the dialog, and the answer still belongs to the food in it.
      this.visible.set(true);
      return;
    }
    this.food.set(food);
    this.serving.set(start.serving);
    this.text.set(this.numbers.writeField(start.amount));
    if (start.meal) {
      this.meal.set(start.meal);
    }
    this.start.set(this.describeInput());
    this.failed.set(false);
    this.visible.set(true);
  }

  private describeInput(): string {
    return JSON.stringify([this.text().trim(), this.serving(), this.meal()]);
  }

  /** Closes the dialog without saving. */
  close(): void {
    this.visible.set(false);
  }

  /** Switches between servings and grams, and converts the amount. */
  protected setServing(serving: string | null): void {
    const grams = this.grams();
    this.serving.set(serving);
    if (grams !== null) {
      this.text.set(
        this.numbers.writeField(amountFromGrams(grams, serving, this.servings()) || null),
      );
    }
  }

  /** Returns the focus to what opened the dialog, because PrimeNG does not. */
  protected finishClosing(): void {
    const target = this.opener?.isConnected ? this.opener : this.fallbackFocus();
    if (target instanceof HTMLElement) {
      target.focus();
    }
    this.closed.emit();
  }

  protected async submit(): Promise<void> {
    const [user, food, amount, meal] = [
      this.session.user.value(),
      this.food(),
      this.amount(),
      this.meal(),
    ];
    if (!user || !food || amount === null || !meal || !this.complete() || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.failed.set(false);
    try {
      const entry = await this.save()(user, food, { amount, serving: this.serving(), meal });
      this.visible.set(false);
      if (entry) {
        this.saved.emit(entry);
      }
    } catch (error) {
      this.failed.set(true);
      // Escape can have closed the dialog, which shows the problem.
      this.visible.set(true);
      await this.session.restartIfEnded(error);
    } finally {
      this.saving.set(false);
    }
  }
}
