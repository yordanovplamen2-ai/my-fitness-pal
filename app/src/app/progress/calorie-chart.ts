import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type CalorieBar, daysBetween, type PeriodAverages } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { DayNames } from '../core/day-names';
import { Numbers } from '../core/numbers';
import { createCalorieAxis } from './calorie-axis';
import { findChartDates } from './chart-dates';

/** How much of its days a bar fills. The rest is the gap to its neighbours. */
const BAR_SHARE = 0.8;

/** Lower bars, in percent of the chart, get a mark. Otherwise they would look like gaps. */
const LOW_HEIGHT = 1.5;

/**
 * Draws the calories of days or weeks as bars and the goal as a line, with a table of the values.
 *
 * Each day has the same width, so a shorter week has a narrower bar, and the line changes on the day
 * on which the goal did. No colour means good or bad (ADR-0006).
 */
@Component({
  selector: 'app-calorie-chart',
  imports: [TranslocoDirective],
  templateUrl: './calorie-chart.html',
  styleUrls: ['./chart.css', './calorie-chart.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalorieChart {
  readonly averages = input.required<PeriodAverages>();

  protected readonly names = inject(DayNames);
  private readonly numbers = inject(Numbers);

  private readonly days = computed(() => this.averages().days);
  protected readonly axis = computed(() =>
    createCalorieAxis([
      ...this.averages().bars.flatMap(({ calories }) => calories ?? []),
      ...this.days().flatMap(({ goals }) => goals?.calories ?? []),
    ]),
  );
  protected readonly ticks = computed(() =>
    this.axis().ticks.map((calories) => ({
      label: this.numbers.write(calories),
      y: this.findY(calories),
    })),
  );
  /** In digits, which are the widest characters of the labels. */
  protected readonly tickWidth = computed(() =>
    Math.max(...this.ticks().map(({ label }) => label.length)),
  );
  private readonly firstDay = computed(() => this.days()[0].day);
  private readonly lastDay = computed(() => this.days()[this.days().length - 1].day);
  protected readonly ends = computed(() => ({
    from: this.names.long(this.firstDay()),
    to: this.names.long(this.lastDay()),
  }));
  protected readonly dates = computed(() => findChartDates(this.firstDay(), this.lastDay()));
  protected readonly bars = computed(() =>
    this.averages().bars.flatMap(({ firstDay, lastDay, calories, isToday }) => {
      if (calories === null) {
        return [];
      }
      const start = this.findX(firstDay);
      const width = this.findX(lastDay) + 100 / this.days().length - start;
      const y = this.findY(calories);
      return {
        ...{ firstDay, isToday, y },
        x: start + (width * (1 - BAR_SHARE)) / 2,
        width: width * BAR_SHARE,
        height: 100 - y,
        isLow: 100 - y < LOW_HEIGHT,
      };
    }),
  );
  protected readonly hasToday = computed(() => this.bars().some(({ isToday }) => isToday));
  /** The level parts of the goal line, and the steps between them. */
  protected readonly goalLines = computed(() => {
    const width = 100 / this.days().length;
    const lines: { x1: number; x2: number; y1: number; y2: number }[] = [];
    for (const [index, { goals }] of this.days().entries()) {
      if (!goals) {
        continue;
      }
      const [x, y] = [index * width, this.findY(goals.calories)];
      const before = lines.at(-1);
      if (before?.y2 === y) {
        before.x2 = x + width;
        continue;
      }
      if (before) {
        lines.push({ x1: x, x2: x, y1: before.y2, y2: y });
      }
      lines.push({ x1: x, x2: x + width, y1: y, y2: y });
    }
    return lines;
  });
  /** The newest first. */
  protected readonly rows = computed(() =>
    this.averages()
      .bars.map((bar) => ({
        ...bar,
        name: this.nameOf(bar),
        calories: this.write(bar.calories),
        goal: this.write(bar.goal),
      }))
      .reverse(),
  );

  private write(calories: number | null): string | null {
    return calories === null ? null : this.numbers.write(calories);
  }

  private nameOf({ firstDay, lastDay }: CalorieBar): string {
    if (!this.averages().isWeekly) {
      return this.names.title(firstDay);
    }
    const [first, last] = [this.names.short(firstDay), this.names.short(lastDay)];
    return first === last ? first : `${first} – ${last}`;
  }

  /** Finds where a day starts. */
  private findX(day: string): number {
    return (daysBetween(this.firstDay(), day) / this.days().length) * 100;
  }

  private findY(calories: number): number {
    return (1 - calories / this.axis().max) * 100;
  }
}
