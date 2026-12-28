import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { isDay, isWithinYear, localDay } from '@calorie-tracker/shared';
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
  private readonly inAddress = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.readAddress()),
    ),
    { initialValue: this.readAddress() },
  );
  /** The day, as `YYYY-MM-DD`. */
  readonly day = computed(() => this.inAddress() ?? this.current());
  readonly isToday = computed(() => this.day() === this.current());
  readonly isPast = computed(() => this.day() < this.current());
  /** Whether food can be logged to it. */
  readonly loggable = computed(() => this.isLoggable(this.day()));
  /** The query of a link that keeps the day. */
  readonly query = computed(() => ({ day: this.inAddress() }));

  /**
   * Builds the query of a link that selects a day.
   *
   * @param day - The day, as `YYYY-MM-DD`.
   * @returns The query, which is empty for today.
   */
  queryFor(day: string): { day: string | null } {
    return { day: day === this.current() ? null : day };
  }

  /**
   * Checks that food can be logged to a day.
   *
   * @param day - The day, as `YYYY-MM-DD`.
   * @returns Whether it is within a year of today.
   */
  isLoggable(day: string): boolean {
    return isWithinYear(day, this.current());
  }

  /**
   * Finds the day to log to at this moment.
   *
   * @returns The day, as `YYYY-MM-DD`.
   */
  readForLogging(): string {
    // Today's date is read now, because the signal can be some seconds late after midnight.
    return this.inAddress() ?? localDay(new Date());
  }

  private readAddress(): string | null {
    const day = this.router.parseUrl(this.router.url).queryParamMap.get('day');
    return isDay(day) ? day : null;
  }
}
