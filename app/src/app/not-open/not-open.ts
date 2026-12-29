import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Card } from 'primeng/card';
import { SiteApiService } from '../core/site-api.service';

/**
 * The only page of a site that is not open yet. When the visitor returns to it later, it looks again.
 */
@Component({
  selector: 'app-not-open',
  imports: [Card, TranslocoDirective],
  templateUrl: './not-open.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotOpen {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly siteApi = inject(SiteApiService);

  constructor() {
    const look = () => void this.openIfReady();
    this.document.addEventListener('visibilitychange', look);
    inject(DestroyRef).onDestroy(() => this.document.removeEventListener('visibilitychange', look));
  }

  private async openIfReady(): Promise<void> {
    if (this.document.visibilityState !== 'visible') {
      return;
    }
    try {
      if ((await this.siteApi.reloadSite()).open) {
        await this.router.navigateByUrl(this.router.url, { onSameUrlNavigation: 'reload' });
      }
    } catch {
      // It looks again next time.
    }
  }
}
