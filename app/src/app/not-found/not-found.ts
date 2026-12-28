import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Card } from 'primeng/card';

/**
 * The page for an address that does not exist.
 */
@Component({
  selector: 'app-not-found',
  imports: [Card, RouterLink, TranslocoDirective],
  templateUrl: './not-found.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFound {}
