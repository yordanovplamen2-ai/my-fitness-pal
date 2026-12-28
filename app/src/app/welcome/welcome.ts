import { ChangeDetectionStrategy, Component, inject, input, resource } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { SessionCard } from '../session/session-card';
import { WelcomeApiService } from './welcome-api.service';

/**
 * The first page, with a text from the database.
 */
@Component({
  selector: 'app-welcome',
  imports: [Card, Message, SessionCard, Skeleton, TranslocoDirective],
  templateUrl: './welcome.html',
  styleUrl: './welcome.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Welcome {
  private readonly api = inject(WelcomeApiService);

  /** Why the last sign-in did not work, from the query of the address. */
  readonly signInProblem = input<string>();

  protected readonly text = resource({ loader: () => this.api.getText() });
}
