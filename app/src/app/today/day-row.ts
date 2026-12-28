import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { addDays, weekOf } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { CurrentDay } from '../core/current-day';
import { DayNames } from '../core/day-names';
import { SelectedDay } from '../core/selected-day';

/**
 * The week of the selected day, with links to its days and to the same weekday a week away.
 *
 * It does not show which days have entries (ADR-0006).
 */
@Component({
  selector: 'app-day-row',
  imports: [RouterLink, TranslocoDirective],
  templateUrl: './day-row.html',
  styleUrl: './day-row.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayRow {
  private readonly selected = inject(SelectedDay);
  private readonly today = inject(CurrentDay).day;
  private readonly names = inject(DayNames);

  protected readonly weekBefore = computed(() => this.queryForWeek(-1));
  protected readonly weekAfter = computed(() => this.queryForWeek(1));
  protected readonly days = computed(() =>
    weekOf(this.selected.day()).map((day) => ({
      day,
      query: this.selected.queryFor(day),
      weekday: this.names.shortWeekday(day),
      number: Number(day.slice(-2)),
      name: this.names.long(day),
      isLoggable: this.selected.isLoggable(day),
      isSelected: day === this.selected.day(),
      isToday: day === this.today(),
    })),
  );

  private queryForWeek(weeks: number) {
    return this.selected.queryFor(addDays(this.selected.day(), weeks * 7));
  }
}
