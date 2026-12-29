import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { type Entry, roundNutrient } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { EntriesApiService } from '../diary/entries-api.service';
import { UndoNotice } from '../diary/undo-notice';
import { SessionService } from '../session/session.service';

/** The entry that was added last, which can be removed again. */
interface LastAdded {
  readonly entry: Entry;
  readonly calories: string;
  readonly state: 'added' | 'undone' | 'undoFailed';
}

/**
 * Says which food was logged last, and removes it again when the user wants that.
 */
@Component({
  selector: 'app-added-notice',
  imports: [TranslocoDirective, UndoNotice],
  templateUrl: './added-notice.html',
  styleUrl: './added-notice.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddedNotice {
  private readonly entriesApi = inject(EntriesApiService);
  private readonly session = inject(SessionService);
  private readonly notice = viewChild(UndoNotice);
  protected readonly lastAdded = signal<LastAdded | null>(null);
  protected readonly undoing = signal(false);

  /**
   * Says that a food was logged.
   *
   * @param entry - What was logged.
   */
  show(entry: Entry): void {
    this.setLast(entry, 'added');
  }

  protected async undo(entry: Entry): Promise<void> {
    const user = this.session.user.value();
    if (!user || this.undoing()) {
      return;
    }
    this.undoing.set(true);
    try {
      await this.entriesApi.removeEntry(user, entry.id);
      // Another food can have been added meanwhile.
      if (this.lastAdded()?.entry === entry) {
        this.setLast(entry, 'undone');
        this.notice()?.focusIfLost();
      }
    } catch (error) {
      this.setLast(entry, 'undoFailed');
      await this.session.restartIfEnded(error);
    } finally {
      this.undoing.set(false);
    }
  }

  private setLast(entry: Entry, state: LastAdded['state']): void {
    const calories = roundNutrient('calories', entry.nutrients.calories).toLocaleString();
    this.lastAdded.set({ entry, calories, state });
  }
}
