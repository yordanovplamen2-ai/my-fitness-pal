import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import {
  addDays,
  averagesInPeriod,
  CALORIES_AND_MACROS,
  MAX_TOTAL_DAYS,
  type Period,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Card } from 'primeng/card';
import { Skeleton } from 'primeng/skeleton';
import { CurrentDay } from '../core/current-day';
import { injectRetry } from '../core/inject-retry';
import { LoadError } from '../core/load-error';
import { SessionService } from '../session/session.service';
import { CalorieChart } from './calorie-chart';
import { DayTotalsApiService } from './day-totals-api.service';

/**
 * Shows what the user ate on average in a period, next to the goals, without a comment (ADR-0006).
 */
@Component({
  selector: 'app-averages',
  imports: [CalorieChart, Card, LoadError, Skeleton, TranslocoDirective],
  templateUrl: './averages.html',
  styleUrl: './averages.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Averages {
  readonly period = input.required<Period>();

  private readonly api = inject(DayTotalsApiService);
  private readonly session = inject(SessionService);
  private readonly today = inject(CurrentDay).day;
  private readonly title = viewChild<ElementRef<HTMLElement>>('heading');

  protected readonly nutrients = CALORIES_AND_MACROS;

  private readonly restarts = signal(0);

  /** The days for every period, so that another period needs no request. */
  protected readonly loaded = resource({
    // Loads again for another user and after midnight, and not while nobody is signed in.
    params: () => {
      const userId = this.session.userId();
      return userId ? { today: this.today(), userId, restarts: this.restarts() } : undefined;
    },
    loader: ({ params: { today } }) => this.api.getDays(addDays(today, 1 - MAX_TOTAL_DAYS), today),
  });
  protected readonly averages = computed(() =>
    this.loaded.hasValue() ? averagesInPeriod(this.loaded.value(), this.period()) : null,
  );
  protected readonly hasBars = computed(() =>
    this.averages()?.bars.some(({ calories }) => calories !== null),
  );

  /** Loads the days again, such as after the goals changed. The shown ones stay until then. */
  reload(): void {
    // It refuses while the first answer is on its way, which can have the state before.
    if (!this.loaded.reload()) {
      this.restarts.update((restarts) => restarts + 1);
    }
  }

  protected readonly retry = injectRetry(this.loaded, this.title);
  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;
}
