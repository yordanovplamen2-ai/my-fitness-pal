import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Card } from 'primeng/card';

/**
 * Stands in for the progress page, which is still being built.
 */
@Component({
  selector: 'app-not-ready',
  imports: [Card, TranslocoDirective],
  templateUrl: './not-ready.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotReady {}
