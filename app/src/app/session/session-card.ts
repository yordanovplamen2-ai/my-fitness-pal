import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { SIGN_IN_PROBLEMS } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { LoadError } from '../core/load-error';
import { SessionService } from './session.service';
import { SignInProvider } from './sign-in-provider';

/**
 * Lets a visitor sign in.
 */
@Component({
  selector: 'app-session-card',
  imports: [Button, Card, LoadError, Message, Skeleton, TranslocoDirective],
  templateUrl: './session-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SessionCard {
  private readonly session = inject(SessionService);
  private readonly signInProvider = inject(SignInProvider);

  /** Why the last sign-in did not work. It comes from the address, so it can be anything. */
  readonly problem = input<string>();

  /** The user tries again after an error. */
  readonly retry = output();

  protected readonly user = this.session.user;
  protected readonly retrying = signal(false);
  protected readonly shownProblem = computed(() =>
    SIGN_IN_PROBLEMS.find((problem) => problem === this.problem()),
  );

  protected signIn(): void {
    this.signInProvider.start();
  }

  protected async tryAgain(): Promise<void> {
    this.retry.emit();
    this.retrying.set(true);
    try {
      await this.session.restart();
    } catch {
      // The error stays on the page.
    } finally {
      this.retrying.set(false);
    }
  }
}
