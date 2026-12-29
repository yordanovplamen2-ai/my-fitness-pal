import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  addUpFoods,
  type Entry,
  type FoundFood,
  type Meal,
  type SavedMeal,
  type Serving,
  servingsOfSavedMeal,
  type SessionResponse,
  type WholeSavedMeal,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { SelectedDay } from '../core/selected-day';
import { EntriesApiService } from '../diary/entries-api.service';
import { EntryDialog, type EntryValues } from '../diary/entry-dialog';
import type { LoggableFood } from './food-list';
import { OpenFoodFactsCredit } from './open-food-facts-credit';

/** A saved meal in the dialog. */
interface LoggableSavedMeal extends Pick<SavedMeal, 'id' | 'name'> {
  readonly servings: readonly Serving[];
  readonly whole: WholeSavedMeal;
}

type Loggable = LoggableFood | LoggableSavedMeal;

/**
 * Asks for the amount and the meal of a food or a saved meal, and logs it.
 */
@Component({
  selector: 'app-add-food',
  imports: [Button, EntryDialog, OpenFoodFactsCredit, TranslocoDirective],
  templateUrl: './add-food.html',
  styleUrl: './add-food.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddFood {
  private readonly api = inject(EntriesApiService);
  private readonly selected = inject(SelectedDay);
  private readonly dialog = viewChild<EntryDialog<Loggable>>(EntryDialog);

  /** The meal to add to, or `null` until the user chooses one. */
  readonly meal = model.required<Meal | null>();
  /** Gets the focus when the food that opened the dialog is gone from the page. */
  readonly fallbackFocus = input<HTMLElement>();
  /** The food was logged to a day. */
  readonly added = output<{ readonly entry: Entry; readonly day: string }>();
  /** The user wants to correct a food that they did not add. */
  readonly correct = output<FoundFood>();
  /** The food or saved meal is not anymore as it was found. */
  readonly outdated = output();

  /** The food in the dialog, when the user can save a corrected copy of it. */
  protected readonly correctable = computed(() => {
    const food = this.dialog()?.food();
    const isGone = this.problem() === 'addFood.gone';
    return food && !isGone && 'addedBy' in food && food.addedBy !== 'me' ? food : null;
  });
  /** The food in the dialog, when some of its values come from Open Food Facts. */
  protected readonly fromOpenFoodFacts = computed(() => {
    const food = this.dialog()?.food();
    return food && 'fromOpenFoodFacts' in food && food.fromOpenFoodFacts ? food : null;
  });
  protected readonly saving = computed(() => !!this.dialog()?.saving());

  /** The food to correct once the dialog is gone. */
  private toCorrect: FoundFood | null = null;

  /** The day of the last attempt. */
  private day = '';

  /** The key of the text that says why the last attempt failed. */
  protected readonly problem = signal('addFood.failed');

  /**
   * The ID of the next entry. It stays the same until one is stored, because an answer can be lost
   * after the entry was stored. The next attempt then replaces that entry.
   */
  private entryId = crypto.randomUUID();

  /**
   * Asks for the amount of a food, starting with its first serving or 100 g.
   *
   * @param food - The food to log.
   */
  open(food: LoggableFood): void {
    this.start(food);
  }

  /**
   * Asks for the amount of a saved meal, starting with one portion.
   *
   * @param savedMeal - The saved meal to log.
   */
  openSavedMeal(savedMeal: SavedMeal): void {
    const { id, name, foods } = savedMeal;
    const whole = addUpFoods(foods, savedMeal);
    this.start({ id, name, whole, servings: servingsOfSavedMeal(whole) });
  }

  private start(food: Loggable): void {
    const serving = food.servings.at(0)?.name ?? null;
    if (!this.saving()) {
      this.problem.set('addFood.failed');
    }
    this.dialog()?.open(food, { amount: serving === null ? 100 : 1, serving });
  }

  protected finish(entry: Entry): void {
    this.added.emit({ entry, day: this.day });
  }

  protected startCorrecting(food: FoundFood): void {
    this.toCorrect = food;
    this.dialog()?.close();
  }

  /** Waits for the dialog to be gone, because it would take the focus from what opens. */
  protected correctChosen(): void {
    const food = this.toCorrect;
    this.toCorrect = null;
    if (food) {
      this.correct.emit(food);
    }
  }

  protected readonly save = async (
    user: SessionResponse,
    food: Loggable,
    values: EntryValues,
  ): Promise<Entry> => {
    const day = this.selected.readForLogging();
    this.day = day;
    const id =
      'whole' in food
        ? { savedMealId: food.id }
        : 'id' in food
          ? { foodId: food.id }
          : { usdaId: food.usdaId };
    const entry = await this.api
      .saveEntry(user, this.entryId, { day, ...id, ...values })
      .catch((error: unknown) => {
        const problem = describeProblem(food, error);
        this.problem.set(problem);
        if (['addFood.gone', 'addFood.changed', 'addFood.tooHeavy'].includes(problem)) {
          this.outdated.emit();
        }
        throw error;
      });
    this.entryId = crypto.randomUUID();
    return entry;
  };
}

function describeProblem(food: Loggable, error: unknown): string {
  const status = error instanceof HttpErrorResponse && error.status;
  if (status === 404) {
    return 'addFood.gone';
  }
  // Its owner removed or changed the serving.
  if (status === 400) {
    return 'addFood.changed';
  }
  // The foods of a saved meal got heavier.
  if (status === 422) {
    return 'addFood.tooHeavy';
  }
  // Only a food that comes from USDA can fail because of it.
  switch ('usdaId' in food && status) {
    case 429:
      return 'addFood.tooMany';
    case 502:
    case 503:
      return 'addFood.unavailable';
    default:
      return 'addFood.failed';
  }
}
