import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { addDays, daysBetween, type PeriodTrend, roundWeight } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { DayNames } from '../core/day-names';
import { createWeightAxis } from './weight-axis';

/** Which part of the period each date below the chart stands for. */
const DATE_SHARES = [0, 1 / 3, 2 / 3, 1];

/**
 * Draws the weight trend as a line and the logged weights as faint dots, with a table of the values.
 *
 * Positions are percentages, so that the chart fits every width and its lines and texts keep their
 * size. No colour means good or bad (ADR-0006).
 */
@Component({
  selector: 'app-weight-chart',
  imports: [TranslocoDirective],
  templateUrl: './weight-chart.html',
  styleUrls: ['./chart.css', './weight-chart.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeightChart {
  /** The trend, with at least one weight. */
  readonly trend = input.required<PeriodTrend>();
  /** The target weight in kg, or `null` when there is none. */
  readonly target = input.required<number | null>();

  protected readonly names = inject(DayNames);

  protected readonly axis = computed(() => {
    const { weights, line } = this.trend();
    const shown = [...weights.map(({ kilograms }) => kilograms), ...line.map(({ trend }) => trend)];
    return createWeightAxis(shown, this.target());
  });
  protected readonly ticks = computed(() =>
    this.axis().ticks.map((kilograms) => ({ kilograms, y: this.findY(kilograms) })),
  );
  protected readonly targetY = computed(() => {
    const target = this.target();
    return target !== null && this.axis().hasTarget ? this.findY(target) : null;
  });
  protected readonly dates = computed(() => {
    const { firstDay, lastDay } = this.trend();
    const days = daysBetween(firstDay, lastDay);
    return DATE_SHARES.map((share) => addDays(firstDay, Math.round(share * days)));
  });
  protected readonly dots = computed(() =>
    this.trend().weights.map(({ day, kilograms }) => ({
      day,
      x: this.findX(day),
      y: this.findY(kilograms),
    })),
  );
  private readonly points = computed(() =>
    this.trend().line.map(({ day, trend }) => ({ x: this.findX(day), y: this.findY(trend) })),
  );
  /** The parts of the line between two points, because a path can't have percentages. */
  protected readonly segments = computed(() =>
    this.points()
      .slice(1)
      .map((to, index) => ({ from: this.points()[index], to })),
  );
  /** The end of the line, which is all of it for a single weight. */
  protected readonly end = computed(() => this.points().at(-1));
  /** The newest first. */
  protected readonly rows = computed(() =>
    this.trend()
      .weights.map(({ day, kilograms, trend }) => ({
        day,
        kilograms: kilograms.toLocaleString(),
        trend: roundWeight(trend).toLocaleString(),
      }))
      .reverse(),
  );

  private findX(day: string): number {
    const { firstDay, lastDay } = this.trend();
    return (daysBetween(firstDay, day) / daysBetween(firstDay, lastDay)) * 100;
  }

  private findY(kilograms: number): number {
    const { min, max } = this.axis();
    return ((max - kilograms) / (max - min)) * 100;
  }
}
