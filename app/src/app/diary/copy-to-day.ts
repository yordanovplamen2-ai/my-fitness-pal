import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  linkedSignal,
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
  readonly state: 'copied' | 'unconfirmed' | 'undone' | 'undoFailed';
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
  // By name, because a reference to the class would load it with the page.
  private readonly dialog = viewChild<CopyDialog>('dialog');
  private readonly notice = viewChild(UndoNotice);

  /** A copy was made, or can have been made. */
  readonly copied = output();
  /** Entries can have been added or removed, on any day. */
  readonly changed = output();

  protected readonly names = inject(DayNames);
  /** What to copy, until the dialog has opened. */
  protected readonly requested = signal<DiaryPart | null>(null);
  /** Belongs to one user, like the open dialog. */
  protected readonly lastCopy = linkedSignal<unknown, LastCopy | null>({
    source: this.session.userId,
    computation: () => null,
  });
  protected readonly undoing = signal(false);

  constructor() {
    effect(() => {
      const [dialog, from] = [this.dialog(), this.requested()];
      if (dialog && from) {
        this.requested.set(null);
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
    this.requested.set(from);
  }

  /** Removes the message about the last copy. */
  dismiss(): void {
    this.requested.set(null);
    this.lastCopy.set(null);
  }

  protected show(copy: Copy, state: 'copied' | 'unconfirmed'): void {
    this.lastCopy.set({ copy, state });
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
