import { computed, inject, Injectable, signal } from '@angular/core';
import { mealAt } from '@calorie-tracker/shared';
import { CurrentDay } from '../core/current-day';
import { SelectedDay } from '../core/selected-day';
import { SessionService } from '../session/session.service';

/**
 * Knows the meal that "+" selects: the one that fits the time when the search was opened.
 */
@Injectable({ providedIn: 'root' })
export class PreselectedMeal {
  private readonly currentDay = inject(CurrentDay).day;
  private readonly selected = inject(SelectedDay);
  private readonly user = inject(SessionService).user;
  private readonly openings = signal(0);

  /** Changes each time the search is opened. */
  readonly opening = this.openings.asReadonly();

  /** The meal at the opening. A search that is still open on the next day would log to that day. */
  private readonly timely = computed(() => {
    this.openings();
    this.currentDay();
    return mealAt(new Date());
  });

  /**
   * The meal, or `null` when the user has to choose one: when they turned this off, when the setting
   * is not known, and on another day, about which the time says nothing.
   */
  readonly meal = computed(() => {
    const enabled = this.user.hasValue() && this.user.value()?.preselectMeal;
    const timely = this.timely();
    return enabled && this.selected.isToday() ? timely : null;
  });

  /** Starts again with the current time. Call it when the user opens the search. */
  open(): void {
    this.openings.update((count) => count + 1);
  }
}
