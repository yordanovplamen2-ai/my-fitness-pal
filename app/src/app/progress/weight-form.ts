import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstWeightDay, parseWeight, type Weight } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { CurrentDay } from '../core/current-day';
import { DayField } from '../core/day-field';
import { DayNames } from '../core/day-names';
import { injectFocusIfLost } from '../core/inject-focus-if-lost';
import { Numbers } from '../core/numbers';
import { signalPerUser } from '../core/signal-per-user';
import { UndoNotice } from '../diary/undo-notice';
import { SessionService } from '../session/session.service';
import { WeightField } from './weight-field';
import { type Store, WeightsApiService } from './weights-api.service';

/** The weight that was removed last. */
interface Removal {
  readonly weight: Weight;
  readonly state: 'removed' | 'restored' | 'restoreFailed' | 'replaced';
}

/**
 * The form that logs, replaces and removes the weight of today or of an earlier day.
 */
@Component({
  selector: 'app-weight-form',
  imports: [
    Button,
    Card,
    DayField,
    FormsModule,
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
  private readonly numbers = inject(Numbers);
  private readonly focusIfLost = injectFocusIfLost();
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly notice = viewChild(UndoNotice);

  /** The logged weights, with all from {@link firstWeightDay} on. */
  readonly weights = input.required<readonly Weight[]>();
  readonly store = input.required<Store>();
  /** A weight was stored. */
  readonly saved = output<Weight>();
  /** The weight of a day was removed. */
  readonly removed = output<string>();

  protected readonly names = inject(DayNames);
  protected readonly today = this.currentDay.day;
  protected readonly firstDay = computed(() => firstWeightDay(this.today()));

  /** The day that the user chose, or `null` for today, which moves on at midnight. */
  private readonly chosenDay = signalPerUser<string | null>(null);
  protected readonly day = computed(() => this.chosenDay() ?? this.today());
  /** Whether the day can be chosen, also after midnight. */
  protected readonly possible = computed(
    () => this.day() >= this.firstDay() && this.day() <= this.today(),
  );
  /** The weight that is stored for the day. */
  protected readonly stored = computed(() => this.weights().find(({ day }) => day === this.day()));
  /** What the user typed, or `null` when the field shows what is stored. */
  private readonly typed = signalPerUser<string | null>(null);
  protected readonly text = computed(
    () => this.typed() ?? this.numbers.writeField(this.stored()?.kilograms),
  );
  protected readonly complete = computed(
    () => this.possible() && parseWeight(this.text()) !== null,
  );

  protected readonly busy = signal<'saving' | 'removing' | 'restoring' | null>(null);
  protected readonly result = signalPerUser<
    'saved' | 'failed' | 'removeFailed' | 'changedElsewhere' | null
  >(null);
  protected readonly removal = signalPerUser<Removal | null>(null);

  protected setText(text: string): void {
    this.typed.set(text);
    this.result.set(null);
  }

  protected setDay(day: string): void {
    this.chosenDay.set(day === this.today() ? null : day);
    // A typed weight stays, because the date can be chosen after it.
    if (this.typed()?.trim() === '') {
      this.typed.set(null);
    }
    this.result.set(null);
  }

  protected async save(): Promise<void> {
    // Midnight can have passed some seconds ago. Then yesterday's weight is not today's.
    this.currentDay.update();
    const [user, text, day] = [this.session.user.value(), this.text(), this.day()];
    const kilograms = parseWeight(text);
    if (!user || kilograms === null || !this.possible() || this.busy()) {
      return;
    }
    this.busy.set('saving');
    this.result.set(null);
    try {
      await this.store()(
        () => this.api.saveWeight(user, { day, kilograms }),
        (stored) => findWeight(stored.weights, day) === kilograms,
      );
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
      await this.store()(
        () => this.api.removeWeight(user, weight),
        (stored) => findWeight(stored.weights, weight.day) === undefined,
      );
      this.removed.emit(weight.day);
      this.removal.set({ weight, state: 'removed' });
    } catch (error) {
      this.result.set(isChangedElsewhere(error) ? 'changedElsewhere' : 'removeFailed');
      await this.session.restartIfEnded(error);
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
      await this.store()(
        () => this.api.restoreWeight(user, weight),
        (stored) => findWeight(stored.weights, weight.day) === weight.kilograms,
      );
      this.saved.emit(weight);
      this.removal.set({ weight, state: 'restored' });
    } catch (error) {
      this.removal.set({ weight, state: isChangedElsewhere(error) ? 'replaced' : 'restoreFailed' });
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
}

function findWeight(weights: readonly Weight[], day: string): number | undefined {
  return weights.find((weight) => weight.day === day)?.kilograms;
}

/** Checks that the API refused to change a weight that this device has not seen. */
function isChangedElsewhere(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 412;
}
