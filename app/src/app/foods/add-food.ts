import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  model,
  output,
  signal,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AMOUNT_DECIMALS,
  AMOUNT_RANGES,
  type Entry,
  type Food,
  gramsInAmount,
  localDay,
  type Meal,
  MEALS,
  nutrientsForAmount,
  parseDecimal,
  roundNutrient,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { RadioButton } from 'primeng/radiobutton';
import { EntriesApiService } from '../diary/entries-api.service';
import { SessionService } from '../session/session.service';

/**
 * The dialog that asks for the amount and the meal of a food, and logs it.
 */
@Component({
  selector: 'app-add-food',
  imports: [Button, Dialog, FormsModule, InputText, Message, RadioButton, TranslocoDirective],
  templateUrl: './add-food.html',
  styleUrl: './add-food.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddFood {
  private readonly api = inject(EntriesApiService);
  private readonly document = inject(DOCUMENT);
  private readonly session = inject(SessionService);

  /** The meal to add to, or `null` until the user chooses one. */
  readonly meal = model.required<Meal | null>();
  /** The food was logged. */
  readonly added = output<Entry>();

  /**
   * The ID of the next entry. It stays the same until one is stored, because an answer can be lost
   * after the entry was stored. The next attempt then replaces that entry.
   */
  private entryId = crypto.randomUUID();
  private opener: Element | null = null;

  protected readonly meals = MEALS;
  protected readonly visible = signal(false);
  protected readonly food = signal<Food | null>(null);
  /** What the user typed as the amount. */
  protected readonly text = signal('');
  /** The name of the chosen serving, or `null` for grams. */
  protected readonly serving = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly failed = signal(false);

  private readonly decimals = computed(() =>
    this.serving() === null ? AMOUNT_DECIMALS.grams : AMOUNT_DECIMALS.servings,
  );
  private readonly amount = computed(() => parseDecimal(this.text(), this.decimals()));
  private readonly grams = computed(() =>
    gramsInAmount(this.amount(), this.serving(), this.food()?.servings ?? []),
  );
  protected readonly calories = computed(() => {
    const [food, grams] = [this.food(), this.grams()];
    return food && grams !== null
      ? roundNutrient('calories', nutrientsForAmount(food, grams).calories).toLocaleString()
      : null;
  });
  protected readonly invalid = computed(() => this.text().trim() !== '' && this.grams() === null);
  protected readonly limits = computed(() => {
    const weight = this.food()?.servings.find(({ name }) => name === this.serving())?.grams;
    const max = weight
      ? Math.min(
          AMOUNT_RANGES.maxServings,
          Math.floor((AMOUNT_RANGES.maxGrams / weight) * 100) / 100,
        )
      : AMOUNT_RANGES.maxGrams;
    return { max: max.toLocaleString(), decimals: this.decimals() };
  });
  protected readonly complete = computed(() => this.grams() !== null && this.meal() !== null);

  /**
   * Asks for the amount of a food, starting with its first serving or 100 g.
   *
   * @param food - The food to log.
   */
  open(food: Food): void {
    this.opener = this.document.activeElement;
    const serving = food.servings.at(0)?.name ?? null;
    this.food.set(food);
    this.serving.set(serving);
    this.text.set(serving === null ? '100' : '1');
    this.failed.set(false);
    this.visible.set(true);
  }

  /** Switches between servings and grams, and converts the amount. */
  protected setServing(serving: string | null): void {
    const grams = this.grams();
    this.serving.set(serving);
    if (grams === null) {
      return;
    }
    const weight = this.food()?.servings.find(({ name }) => name === serving)?.grams ?? 1;
    const factor = 10 ** this.decimals();
    const amount = Math.round((grams / weight) * factor) / factor;
    this.text.set(amount > 0 ? String(amount) : '');
  }

  /** Returns the focus to the food that opened the dialog, because PrimeNG does not. */
  protected focusOpener(): void {
    if (this.opener instanceof HTMLElement) {
      this.opener.focus();
    }
  }

  protected async add(): Promise<void> {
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
      const entry = await this.api.saveEntry(user, this.entryId, {
        // The date is read now, because the page can have been open since yesterday.
        day: localDay(new Date()),
        meal,
        foodId: food.id,
        amount,
        serving: this.serving(),
      });
      this.entryId = crypto.randomUUID();
      this.visible.set(false);
      this.added.emit(entry);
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
