import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstWeightDay, isDay, parseWeight, type Weight } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { CurrentDay } from '../core/current-day';
import { DayNames } from '../core/day-names';
import { injectFocusIfLost } from '../core/inject-focus-if-lost';
import { UndoNotice } from '../diary/undo-notice';
import { SessionService } from '../session/session.service';
import { WeightField } from './weight-field';
import { WeightsApiService } from './weights-api.service';

/** The weight that was removed last. */
interface Removal {
  readonly weight: Weight;
  readonly state: 'removed' | 'restored' | 'restoreFailed';
}

/**
 * The form that logs, replaces and removes the weight of today or of an earlier day.
 */
@Component({
  selector: 'app-weight-form',
  imports: [
    Button,
    Card,
    FormsModule,
    InputText,
    Message,
    TranslocoDirective,
    UndoNotice,
    WeightField,
  ],
  templateUrl: './weight-form.html',
  styleUrl: './weight-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeightForm {
  private readonly api = inject(WeightsApiService);
  private readonly session = inject(SessionService);
  private readonly currentDay = inject(CurrentDay);
  private readonly focusIfLost = injectFocusIfLost();
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly notice = viewChild(UndoNotice);

  /** The logged weights, with all from {@link firstWeightDay} on. */
  readonly weights = input.required<readonly Weight[]>();
  /** A weight was stored. */
  readonly saved = output<Weight>();
  /** The weight of a day was removed. */
  readonly removed = output<string>();
  /** The weights are not the ones that are stored. */
  readonly outdated = output();

  protected readonly names = inject(DayNames);
  protected readonly today = this.currentDay.day;
  protected readonly firstDay = computed(() => firstWeightDay(this.today()));

  /** The day that the user chose, or `null` for today, which moves on at midnight. */
  private readonly chosenDay = this.forUser<string | null>(null);
  /** It is empty while the date is incomplete. */
  protected readonly day = computed(() => this.chosenDay() ?? this.today());
  protected readonly possible = computed(
    () => isDay(this.day()) && this.day() >= this.firstDay() && this.day() <= this.today(),
  );
  /** The weight that is stored for the day. */
  protected readonly stored = computed(() => this.weights().find(({ day }) => day === this.day()));
  /** What the user typed, or `null` when the field shows what is stored. */
  private readonly typed = this.forUser<string | null>(null);
  protected readonly text = computed(
    () => this.typed() ?? this.stored()?.kilograms.toString() ?? '',
  );
  protected readonly complete = computed(
    () => this.possible() && parseWeight(this.text()) !== null,
  );

  protected readonly busy = signal<'saving' | 'removing' | 'restoring' | null>(null);
  protected readonly result = this.forUser<
    'saved' | 'failed' | 'removeFailed' | 'changedElsewhere' | null
  >(null);
  protected readonly removal = this.forUser<Removal | null>(null);

  protected setText(text: string): void {
    this.typed.set(text);
    this.result.set(null);
  }

  protected setDay(day: string): void {
    this.chosenDay.set(day === this.today() ? null : day);
    this.typed.set(null);
    this.result.set(null);
  }

  protected async save(): Promise<void> {
    const [user, text] = [this.session.user.value(), this.text()];
    const kilograms = parseWeight(text);
    // Midnight can have passed some seconds ago.
    this.currentDay.update();
    const day = this.day();
    if (!user || kilograms === null || !this.possible() || this.busy()) {
      return;
    }
    this.busy.set('saving');
    this.result.set(null);
    try {
      await this.api.saveWeight(user, { day, kilograms });
      this.saved.emit({ day, kilograms });
      this.removal.set(null);
      // The fields can have changed meanwhile.
      if (this.text() === text && this.day() === day) {
        this.typed.set(null);
        this.result.set('saved');
      }
    } catch (error) {
      this.result.set('failed');
      await this.session.restartIfEnded(error);
    } finally {
      this.busy.set(null);
      this.keepFocus();
    }
  }

  protected async remove(weight: Weight): Promise<void> {
    const user = this.session.user.value();
    if (!user || this.busy()) {
      return;
    }
    this.busy.set('removing');
    this.result.set(null);
    try {
      await this.api.removeWeight(user, weight);
      if (this.day() === weight.day) {
        this.typed.set(null);
      }
      this.removed.emit(weight.day);
      this.removal.set({ weight, state: 'removed' });
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 412) {
        this.typed.set(null);
        this.result.set('changedElsewhere');
        this.outdated.emit();
      } else {
        this.result.set('removeFailed');
        await this.session.restartIfEnded(error);
      }
    } finally {
      this.busy.set(null);
      this.keepFocus();
    }
  }

  protected async restore(weight: Weight): Promise<void> {
    const user = this.session.user.value();
    if (!user || this.busy()) {
      return;
    }
    this.busy.set('restoring');
    this.result.set(null);
    try {
      await this.api.saveWeight(user, weight);
      this.saved.emit(weight);
      this.removal.set({ weight, state: 'restored' });
    } catch (error) {
      this.removal.set({ weight, state: 'restoreFailed' });
      await this.session.restartIfEnded(error);
    } finally {
      this.busy.set(null);
      this.keepFocus();
    }
  }

  /** Moves the focus from a button that is gone, or was disabled while it was busy. */
  private keepFocus(): void {
    this.focusIfLost(() =>
      this.removal() && !this.result() ? this.notice()?.element : this.heading()?.nativeElement,
    );
  }

  /** Creates a signal that starts again when another user signs in. */
  private forUser<T>(start: T) {
    return linkedSignal<unknown, T>({ source: this.session.userId, computation: () => start });
  }
}
