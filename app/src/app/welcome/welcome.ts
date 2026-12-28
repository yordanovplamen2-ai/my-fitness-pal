import { ChangeDetectionStrategy, Component, inject, resource } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { WelcomeApiService } from './welcome-api.service';

/**
 * The first page, with a text from the database.
 */
@Component({
  selector: 'app-welcome',
  imports: [Card, Message, Skeleton, TranslocoDirective],
  templateUrl: './welcome.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Welcome {
  private readonly api = inject(WelcomeApiService);

  protected readonly text = resource({ loader: () => this.api.getText() });
}
