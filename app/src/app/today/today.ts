import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MACROS, MEALS } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { Skeleton } from 'primeng/skeleton';
import { CurrentDay } from '../core/current-day';
import { LoadError } from '../core/load-error';
import { GoalsApiService } from '../goals/goals-api.service';
import { SessionService } from '../session/session.service';
import { GoalProgress } from './goal-progress';

/** Food can't be logged yet. */
const NOTHING_EATEN = { calories: 0, protein: 0, carbs: 0, fat: 0 };

/**
 * The first page of a signed-in user: today's goals and meals.
 */
@Component({
  selector: 'app-today',
  imports: [
    ButtonDirective,
    Card,
    GoalProgress,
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
  private readonly api = inject(GoalsApiService);
  private readonly session = inject(SessionService);
  private readonly title = viewChild<string, ElementRef<HTMLElement>>('title', {
    read: ElementRef,
  });
  private retried = false;

  protected readonly macros = MACROS;
  protected readonly meals = MEALS;
  protected readonly eaten = NOTHING_EATEN;
  protected readonly goals = resource({
    params: inject(CurrentDay).day,
    loader: ({ params: day }) => this.api.getGoals(day),
  });

  /** Whether it is being checked again who is signed in. */
  protected readonly restarting = signal(false);

  constructor() {
    effect(() => {
      if (this.goals.isLoading() || !this.retried) {
        return;
      }
      this.retried = false;
      if (this.goals.hasValue()) {
        // The button that had the focus is gone.
        this.title()?.nativeElement.focus();
      }
    });
  }

  protected async retry(): Promise<void> {
    const error = this.goals.error();
    if (error instanceof HttpErrorResponse && [401, 403].includes(error.status)) {
      // The session or the account has ended meanwhile, so this page can't load again.
      this.restarting.set(true);
      try {
        await this.session.restart();
      } catch {
        // The error stays on the page.
        return;
      } finally {
        this.restarting.set(false);
      }
    }
    // Also after a restart, because this page stays when a user is signed in again.
    this.retried = true;
    this.goals.reload();
  }
}
