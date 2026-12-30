import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Card } from 'primeng/card';
import { InstallCard } from '../install/install-card';
import { PrivacyLink } from '../privacy/privacy-link';
import { SessionCard } from '../session/session-card';

/**
 * The first page for a visitor.
 */
@Component({
  selector: 'app-welcome',
  imports: [Card, InstallCard, PrivacyLink, SessionCard, TranslocoDirective],
  templateUrl: './welcome.html',
  styleUrl: './welcome.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Welcome {
  /** Why the last sign-in did not work, or is needed again, from the query of the address. */
  readonly signInProblem = input<string>();
}
