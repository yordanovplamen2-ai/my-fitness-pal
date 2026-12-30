import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  resource,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type Entry,
  MACROS,
  type Meal,
  MEALS,
  type NutrientTotals,
  OPTIONAL_NUTRIENTS,
  totalNutrients,
} from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { Skeleton } from 'primeng/skeleton';
import { DayNames } from '../core/day-names';
import { injectRetry } from '../core/inject-retry';
import { LoadError } from '../core/load-error';
import { SelectedDay } from '../core/selected-day';
import { CopyToDay } from '../diary/copy-to-day';
import { EntriesApiService } from '../diary/entries-api.service';
import { GoalsApiService } from '../goals/goals-api.service';
import { InstallCard } from '../install/install-card';
import { SessionService } from '../session/session.service';
import { DayRow } from './day-row';
import { GoalProgress } from './goal-progress';

/**
 * The first page of a signed-in user: the goals and what was eaten, today or on another day.
 */
@Component({
  selector: 'app-today',
  imports: [
    ButtonDirective,
    Card,
    CopyToDay,
    DayRow,
    GoalProgress,
    InstallCard,
    LoadError,
    RouterLink,
    Skeleton,
    TranslocoDirective,
  ],
  templateUrl: './today.html',
  styleUrl: './today.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Today {
  private readonly entriesApi = inject(EntriesApiService);
  private readonly goalsApi = inject(GoalsApiService);
  private readonly session = inject(SessionService);
  private readonly title = viewChild<string, ElementRef<HTMLElement>>('title', {
    read: ElementRef,
  });

  protected readonly selected = inject(SelectedDay);
  protected readonly names = inject(DayNames);
  protected readonly macros = MACROS;
  protected readonly meals = MEALS;
  protected readonly optionalNutrients = OPTIONAL_NUTRIENTS;
  protected readonly day = resource({
    // Loads again for another user, and not while nobody is signed in.
    params: () => {
      const userId = this.session.userId();
      return userId ? { day: this.selected.day(), userId } : undefined;
    },
    loader: async ({ params: { day } }) => {
      const [goals, entries] = await Promise.all([
        this.goalsApi.getGoals(day),
        this.entriesApi.getEntries(day),
      ]);
      const total = (logged: readonly Entry[]) =>
        totalNutrients(logged.map(({ nutrients }) => nutrients));
      const meals = Object.fromEntries(
        MEALS.map((name) => [name, total(entries.filter(({ meal }) => meal === name))]),
      ) as Record<Meal, NutrientTotals>;
      return { goals, meals, eaten: total(entries), hasEntries: entries.length > 0 };
    },
  });

  protected readonly retry = injectRetry(this.day, this.title);
  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = this.session.restarting;
}
