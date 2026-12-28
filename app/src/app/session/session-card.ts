import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { SignInProblem } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { SessionService } from './session.service';
import { SignInProvider } from './sign-in-provider';

const PROBLEMS: readonly SignInProblem[] = ['cancelled', 'failed', 'unavailable'];

/**
 * Shows who is signed in, or lets a visitor sign in.
 */
@Component({
  selector: 'app-session-card',
  imports: [Button, Card, Message, Skeleton, TranslocoDirective],
  templateUrl: './session-card.html',
  styleUrl: './session-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SessionCard {
  private readonly signInProvider = inject(SignInProvider);

  /** Why the last sign-in did not work. It comes from the address, so it can be anything. */
  readonly problem = input<string>();

  protected readonly user = inject(SessionService).user;
  protected readonly shownProblem = computed(() =>
    PROBLEMS.find((problem) => problem === this.problem()),
  );

  protected signIn(): void {
    this.signInProvider.start();
  }
}
