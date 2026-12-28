import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { type Entry, type Meal, type SessionResponse } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { SelectedDay } from '../core/selected-day';
import { EntriesApiService } from '../diary/entries-api.service';
import { EntryDialog, type EntryValues } from '../diary/entry-dialog';
import type { LoggableFood } from './food-list';

/**
 * Asks for the amount and the meal of a food, and logs it.
 */
@Component({
  selector: 'app-add-food',
  imports: [EntryDialog, TranslocoDirective],
  templateUrl: './add-food.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddFood {
  private readonly api = inject(EntriesApiService);
  private readonly selected = inject(SelectedDay);
  private readonly dialog = viewChild<EntryDialog<LoggableFood>>(EntryDialog);

  /** The meal to add to, or `null` until the user chooses one. */
  readonly meal = model.required<Meal | null>();
  /** The food was logged. */
  readonly added = output<Entry>();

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
    const serving = food.servings.at(0)?.name ?? null;
    this.dialog()?.open(food, { amount: serving === null ? 100 : 1, serving });
  }

  protected readonly save = async (
    user: SessionResponse,
    food: LoggableFood,
    values: EntryValues,
  ): Promise<Entry> => {
    const day = this.selected.readForLogging();
    const id = 'id' in food ? { foodId: food.id } : { usdaId: food.usdaId };
    const entry = await this.api
      .saveEntry(user, this.entryId, { day, ...id, ...values })
      .catch((error: unknown) => {
        this.problem.set(describeProblem(food, error));
        throw error;
      });
    this.entryId = crypto.randomUUID();
    return entry;
  };
}

function describeProblem(food: LoggableFood, error: unknown): string {
  const status = error instanceof HttpErrorResponse && error.status;
  if (status === 404) {
    return 'addFood.gone';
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
