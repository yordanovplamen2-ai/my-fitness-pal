import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { AppUpdates } from '../core/app-updates';
import { Connection } from '../core/connection';

/**
 * Says on every page that the app is offline, or that it can be refreshed. It has no parts that load
 * later, because these can be what is missing.
 */
@Component({
  selector: 'app-notices',
  imports: [TranslocoDirective],
  templateUrl: './notices.html',
  styleUrl: './notices.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Notices {
  private readonly document = inject(DOCUMENT);

  protected readonly offline = inject(Connection).offline;
  protected readonly updates = inject(AppUpdates);

  protected decline(): void {
    this.updates.decline();
    // The button is gone.
    this.document.querySelector('main')?.focus({ preventScroll: true });
  }
}
