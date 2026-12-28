import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  addDays,
  type DiaryPart,
  isDay,
  MAX_COPIED_ENTRIES,
  type Meal,
  yearAround,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { CurrentDay } from '../core/current-day';
import { DayNames } from '../core/day-names';
import { SelectedDay } from '../core/selected-day';
import { SessionService } from '../session/session.service';
import { EntriesApiService } from './entries-api.service';
import { MealChoice } from './meal-choice';

/** A copy to undo. */
export interface Copy {
  readonly id: string;
  readonly to: DiaryPart;
}

/**
 * The dialog that asks where to copy a meal or a day to, and copies it.
 */
@Component({
  selector: 'app-copy-dialog',
  imports: [Button, Dialog, FormsModule, InputText, MealChoice, Message, TranslocoDirective],
  templateUrl: './copy-dialog.html',
  styleUrl: './copy-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CopyDialog {
  private readonly api = inject(EntriesApiService);
  private readonly document = inject(DOCUMENT);
  private readonly selected = inject(SelectedDay);
  private readonly session = inject(SessionService);
  private readonly today = inject(CurrentDay).day;

  readonly copied = output<Copy>();
  /** The dialog was closed after an answer was lost, so the copy can have been stored. */
  readonly unconfirmed = output<Copy>();

  /**
   * The ID of the copy, a new one each time the dialog opens. It stays the same for another attempt,
   * because an answer can be lost after the copy was stored. That attempt then replaces the copy.
   */
  private copyId = '';
  /** The last attempt whose answer was lost, and who made it. */
  private lost: { readonly userId: string; readonly copy: Copy } | null = null;
  private opener: Element | null = null;

  protected readonly names = inject(DayNames);
  protected readonly max = MAX_COPIED_ENTRIES;
  /** Closes when another user has signed in. */
  protected readonly visible = linkedSignal({
    source: this.session.userId,
    computation: () => false,
  });
  protected readonly from = signal<DiaryPart | null>(null);
  /** The chosen date, which is empty while it is incomplete. */
  protected readonly day = signal('');
  protected readonly meal = signal<Meal | null>(null);
  protected readonly saving = signal(false);
  protected readonly problem = signal<'failed' | 'nothing' | 'tooMany' | null>(null);

  protected readonly year = computed(() => yearAround(this.today()));
  protected readonly loggable = computed(
    () => isDay(this.day()) && this.selected.isLoggable(this.day()),
  );

  /**
   * Asks where to copy to. It suggests today, or tomorrow for what is from today.
   *
   * @param from - What to copy.
   */
  open(from: DiaryPart): void {
    this.opener = this.document.activeElement;
    if (!this.saving()) {
      const today = this.today();
      this.copyId = crypto.randomUUID();
      this.from.set(from);
      this.day.set(from.day === today ? addDays(today, 1) : today);
      this.meal.set(from.meal);
      this.problem.set(null);
    }
    // While saving, Escape closed the dialog, and the answer still belongs to what is in it.
    this.visible.set(true);
  }

  protected finish(): void {
    const lost = this.lost;
    this.lost = null;
    if (lost && lost.userId === this.session.userId()) {
      this.unconfirmed.emit(lost.copy);
    }
    // PrimeNG does not return the focus.
    if (this.opener instanceof HTMLElement) {
      this.opener.focus();
    }
  }

  protected async submit(): Promise<void> {
    const [user, from] = [this.session.user.value(), this.from()];
    if (!user || !from || !this.loggable() || this.saving()) {
      return;
    }
    const to: DiaryPart = { day: this.day(), meal: this.meal() };
    const copy: Copy = { id: this.copyId, to };
    this.saving.set(true);
    this.problem.set(null);
    try {
      await this.api.copy(user, copy.id, { from, to });
      this.lost = null;
      this.visible.set(false);
      this.copied.emit(copy);
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      if (status === 0 || status >= 500) {
        this.lost = { userId: user.userId, copy };
      }
      this.problem.set(status === 404 ? 'nothing' : status === 422 ? 'tooMany' : 'failed');
      // Escape can have closed the dialog, which shows the problem.
      this.visible.set(this.session.userId() === user.userId);
      await this.session.restartIfEnded(error);
    } finally {
      this.saving.set(false);
    }
  }
}
