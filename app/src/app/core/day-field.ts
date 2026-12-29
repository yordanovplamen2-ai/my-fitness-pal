import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { addDays } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { InputText } from 'primeng/inputtext';
import { DayNames } from './day-names';

/**
 * Asks for a date with a list of months and one of their days.
 *
 * The browser's own date field would write dates and start weeks in the language of the browser. The
 * one of PrimeNG is large, and its days have no role for screen readers.
 */
@Component({
  selector: 'app-day-field',
  imports: [FormsModule, InputText, TranslocoDirective],
  templateUrl: './day-field.html',
  styleUrl: './day-field.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayField {
  private readonly names = inject(DayNames);

  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  /** The first day that can be chosen, as `YYYY-MM-DD`. */
  readonly first = input.required<string>();
  /** The last day that can be chosen. */
  readonly last = input.required<string>();
  /** The chosen day. It can be out of range, such as after midnight. */
  readonly day = model.required<string>();
  readonly disabled = input(false);
  /** The ID of an element that says more about the day. */
  readonly describedBy = input<string | null>(null);

  protected readonly month = computed(() => this.day().slice(0, 7));
  /** The months, with the chosen one. */
  protected readonly months = computed(() => {
    const months: { value: string; name: string }[] = [];
    let day = earlier(this.first(), this.day());
    const last = later(this.last(), this.day());
    while (day.slice(0, 7) <= last.slice(0, 7)) {
      months.push({ value: day.slice(0, 7), name: this.names.month(day) });
      day = startOfNextMonth(day);
    }
    return months;
  });
  /** The days of the month that can be chosen, with the chosen one. */
  protected readonly days = computed(() => {
    const [start, chosen] = [`${this.month()}-01`, this.day()];
    const end = addDays(startOfNextMonth(start), -1);
    const [from, to] = [later(start, this.first()), earlier(end, this.last())];
    const days: { value: string; number: number; weekday: string }[] = [];
    for (let day = start; day <= end; day = addDays(day, 1)) {
      if ((day >= from && day <= to) || day === chosen) {
        days.push({
          value: day,
          number: Number(day.slice(8)),
          weekday: this.names.shortWeekday(day),
        });
      }
    }
    return days;
  });

  /** Keeps the day of the month if possible. */
  protected setMonth(month: string): void {
    const start = `${month}-01`;
    const end = addDays(startOfNextMonth(start), -1);
    const same = earlier(`${month}-${this.day().slice(8)}`, end);
    this.day.set(earlier(later(same, this.first()), this.last()));
  }
}

/** Dates as `YYYY-MM-DD` sort like texts. */
function earlier(a: string, b: string): string {
  return a < b ? a : b;
}

function later(a: string, b: string): string {
  return a > b ? a : b;
}

function startOfNextMonth(day: string): string {
  return `${addDays(`${day.slice(0, 7)}-01`, 31).slice(0, 7)}-01`;
}
