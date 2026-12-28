import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Card } from 'primeng/card';

/**
 * Stands in for a page that is still being built.
 */
@Component({
  selector: 'app-not-ready',
  imports: [Card, TranslocoDirective],
  templateUrl: './not-ready.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotReady {
  /** The page, from the route's data. */
  readonly page = input.required<'log' | 'progress'>();
}
