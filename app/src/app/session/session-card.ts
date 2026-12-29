import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { SIGN_IN_PROBLEMS } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { Connection } from '../core/connection';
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
  private readonly connection = inject(Connection);
  private readonly session = inject(SessionService);
  private readonly signInProvider = inject(SignInProvider);

  /** Why to sign in, such as a problem last time. It comes from the address, so it can be anything. */
  readonly problem = input<string>();

  protected readonly user = this.session.user;
  protected readonly retrying = signal(false);
  protected readonly shownProblem = computed(() =>
    SIGN_IN_PROBLEMS.find((problem) => problem === this.problem()),
  );

  /** Stays here without a connection, because an installed app can't go back from the browser's error. */
  protected async signIn(): Promise<void> {
    if (await this.connection.check()) {
      this.signInProvider.start();
    }
  }

  protected async tryAgain(): Promise<void> {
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
