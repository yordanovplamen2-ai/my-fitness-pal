import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { DiaryPart } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { DayNames } from '../core/day-names';
import { SessionService } from '../session/session.service';
import { type Copy, CopyDialog } from './copy-dialog';
import { EntriesApiService } from './entries-api.service';
import { UndoNotice } from './undo-notice';

/** The copy that was made last, which can be undone. */
interface LastCopy {
  readonly copy: Copy;
  readonly state: 'copied' | 'undone' | 'undoFailed';
}

/**
 * Copies a meal or a day to another date, and says so above the bottom bar with a button to undo it.
 */
@Component({
  selector: 'app-copy-to-day',
  imports: [CopyDialog, TranslocoDirective, UndoNotice],
  templateUrl: './copy-to-day.html',
  styleUrl: './copy-to-day.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CopyToDay {
  private readonly api = inject(EntriesApiService);
  private readonly session = inject(SessionService);
  private readonly dialog = viewChild(CopyDialog);
  private readonly notice = viewChild(UndoNotice);

  /** A copy was made. */
  readonly copied = output();
  /** Entries were added or removed, on any day. */
  readonly changed = output();

  protected readonly names = inject(DayNames);
  /** What to copy, until the dialog has loaded. */
  protected readonly asked = signal<DiaryPart | null>(null);
  protected readonly lastCopy = signal<LastCopy | null>(null);
  protected readonly undoing = signal(false);

  constructor() {
    effect(() => {
      const [dialog, from] = [this.dialog(), this.asked()];
      if (dialog && from) {
        this.asked.set(null);
        dialog.open(from);
      }
    });
  }

  /**
   * Asks where to copy to.
   *
   * @param from - What to copy.
   */
  open(from: DiaryPart): void {
    this.asked.set(from);
  }

  /** Stops offering to undo the last copy. */
  dismiss(): void {
    this.lastCopy.set(null);
  }

  protected show(copy: Copy): void {
    this.lastCopy.set({ copy, state: 'copied' });
    this.copied.emit();
    this.changed.emit();
  }

  protected async undo(copy: Copy): Promise<void> {
    const user = this.session.user.value();
    if (!user || this.undoing()) {
      return;
    }
    this.undoing.set(true);
    try {
      await this.api.undoCopy(user, copy.id);
      this.update(copy, 'undone');
      this.changed.emit();
    } catch (error) {
      this.update(copy, 'undoFailed');
      await this.session.restartIfEnded(error);
    } finally {
      this.undoing.set(false);
      this.notice()?.focusIfLost();
    }
  }

  /** Says what became of a copy, unless something else has happened meanwhile. */
  private update(copy: Copy, state: LastCopy['state']): void {
    if (this.lastCopy()?.copy === copy) {
      this.lastCopy.set({ copy, state });
    }
  }
}
