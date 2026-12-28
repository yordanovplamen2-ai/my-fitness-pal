import { computed, inject, Injectable, signal } from '@angular/core';
import { localDay, mealAt } from '@calorie-tracker/shared';
import { SelectedDay } from '../core/selected-day';
import { SessionService } from '../session/session.service';

/**
 * Knows the meal that "+" selects: the one that fits the time when the search was opened.
 */
@Injectable({ providedIn: 'root' })
export class SuggestedMeal {
  private readonly selected = inject(SelectedDay);
  private readonly user = inject(SessionService).user;
  private readonly openedAt = signal(new Date());

  /**
   * The meal, or `null` when the user has to choose one: when they turned this off, when the setting
   * is not known, and on another day, about which the time says nothing.
   */
  readonly meal = computed(() => {
    const { day } = this.selected.query();
    const enabled = this.user.hasValue() && this.user.value()?.preselectMeal;
    const isToday = day === null || day === localDay(this.openedAt());
    return enabled && isToday ? mealAt(this.openedAt()) : null;
  });

  /** Takes the time again. Call it when the search is opened, so that the meal stays after that. */
  update(): void {
    this.openedAt.set(new Date());
  }
}
