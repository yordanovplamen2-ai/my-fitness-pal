import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { isDay, isWithinYear } from '@calorie-tracker/shared';
import { filter, map } from 'rxjs';
import { CurrentDay } from './current-day';

/**
 * Knows the day that the user looks at and logs to. It is in the address, as in `/?day=2026-12-28`.
 * Without a valid one, it is today, and moves to the next day at midnight.
 */
@Injectable({ providedIn: 'root' })
export class SelectedDay {
  private readonly router = inject(Router);
  private readonly current = inject(CurrentDay).day;

  /** The day in the address, as `YYYY-MM-DD`, or `null` for today. */
  readonly chosen = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.readAddress()),
    ),
    { initialValue: this.readAddress() },
  );
  /** The day, as `YYYY-MM-DD`. */
  readonly day = computed(() => this.chosen() ?? this.current());
  readonly isToday = computed(() => this.day() === this.current());
  readonly isPast = computed(() => this.day() < this.current());
  /** Whether food can be logged to it. */
  readonly loggable = computed(() => isWithinYear(this.day(), this.current()));
  /** The query of a link that keeps the day. */
  readonly query = computed(() => ({ day: this.chosen() }));

  /**
   * Builds the query of a link that selects a day.
   *
   * @param day - The day, as `YYYY-MM-DD`.
   * @returns The query, which is empty for today.
   */
  queryFor(day: string): { day: string | null } {
    return { day: day === this.current() ? null : day };
  }

  private readAddress(): string | null {
    const day = this.router.parseUrl(this.router.url).queryParamMap.get('day');
    return isDay(day) ? day : null;
  }
}
