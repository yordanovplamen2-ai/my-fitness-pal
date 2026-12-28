import {
  ChangeDetectionStrategy,
  Component,
  inject,
  model,
  output,
  viewChild,
} from '@angular/core';
import {
  type Entry,
  type Food,
  localDay,
  type Meal,
  type SessionResponse,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { SelectedDay } from '../core/selected-day';
import { EntriesApiService } from '../diary/entries-api.service';
import { EntryDialog, type EntryValues } from '../diary/entry-dialog';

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
  private readonly dialog = viewChild<EntryDialog<Food>>(EntryDialog);

  /** The meal to add to, or `null` until the user chooses one. */
  readonly meal = model.required<Meal | null>();
  /** The food was logged. */
  readonly added = output<Entry>();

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
  open(food: Food): void {
    const serving = food.servings.at(0)?.name ?? null;
    this.dialog()?.open(food, { amount: serving === null ? 100 : 1, serving });
  }

  protected readonly save = async (
    user: SessionResponse,
    food: Food,
    values: EntryValues,
  ): Promise<Entry> => {
    // Today's date is read now, because the page can have been open since yesterday.
    const day = this.selected.chosen() ?? localDay(new Date());
    const entry = await this.api.saveEntry(user, this.entryId, { day, foodId: food.id, ...values });
    this.entryId = crypto.randomUUID();
    return entry;
  };
}
