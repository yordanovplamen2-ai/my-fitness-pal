import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Card } from 'primeng/card';

/**
 * The only page of a site that is not open yet.
 */
@Component({
  selector: 'app-not-open',
  imports: [Card, TranslocoDirective],
  templateUrl: './not-open.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotOpen {}
