import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  firstTrendDay,
  localDay,
  type Period,
  PERIODS,
  roundWeight,
  trendInPeriod,
  type Weight,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Card } from 'primeng/card';
import { RadioButton } from 'primeng/radiobutton';
import { Skeleton } from 'primeng/skeleton';
import { CurrentDay } from '../core/current-day';
import { DayNames } from '../core/day-names';
import { injectRetry } from '../core/inject-retry';
import { LoadError } from '../core/load-error';
import { SessionService } from '../session/session.service';
import { TargetForm } from './target-form';
import { WeightChart } from './weight-chart';
import { WeightForm } from './weight-form';
import { WeightsApiService } from './weights-api.service';

/**
 * Shows the user's weight trend in a period, and logs weights.
 */
@Component({
  selector: 'app-progress',
  imports: [
    Card,
    FormsModule,
    LoadError,
    RadioButton,
    Skeleton,
    TargetForm,
    TranslocoDirective,
    WeightChart,
    WeightForm,
  ],
  templateUrl: './progress.html',
  styleUrl: './progress.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Progress {
  private readonly api = inject(WeightsApiService);
  private readonly session = inject(SessionService);
  private readonly today = inject(CurrentDay).day;
  private readonly title = viewChild<ElementRef<HTMLElement>>('heading');

  protected readonly names = inject(DayNames);
  protected readonly periods = Object.keys(PERIODS) as Period[];
  protected readonly period = signal<Period>('month');

  /** The weights for every period, so that another period needs no request. */
  protected readonly loaded = resource({
    // Loads again for another user, and not while nobody is signed in.
    params: () => this.session.userId(),
    loader: () => this.api.getWeights(firstTrendDay(localDay(new Date()))),
  });
  protected readonly trend = computed(() =>
    this.loaded.hasValue()
      ? trendInPeriod(this.loaded.value().weights, this.period(), this.today())
      : null,
  );
  /** What the trend is at its end, and how it got there. */
  protected readonly summary = computed(() => {
    const { line, change } = this.trend() ?? { line: [], change: null };
    const [start, end] = [line.at(0), line.at(-1)];
    if (!start || !end) {
      return null;
    }
    const direction =
      change === null ? 'single' : change < 0 ? 'less' : change > 0 ? 'more' : 'same';
    return {
      kilograms: roundWeight(end.trend).toLocaleString(),
      day: this.names.long(end.day),
      direction,
      from: {
        change: Math.abs(change ?? 0).toLocaleString(),
        start: roundWeight(start.trend).toLocaleString(),
        day: this.names.long(start.day),
      },
    };
  });

  protected readonly retry = injectRetry(this.loaded, this.title);
  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;

  protected showSaved(weight: Weight): void {
    this.showWithout(weight.day, weight);
  }

  protected showRemoved(day: string): void {
    this.showWithout(day);
  }

  protected showTarget(target: number | null): void {
    this.loaded.update((loaded) => loaded && { ...loaded, target });
  }

  /** Shows the weights without the one of a day, and with another one. */
  private showWithout(day: string, ...added: Weight[]): void {
    this.loaded.update(
      (loaded) =>
        loaded && {
          ...loaded,
          weights: [...loaded.weights.filter((weight) => weight.day !== day), ...added].sort(
            (a, b) => a.day.localeCompare(b.day),
          ),
        },
    );
  }
}
