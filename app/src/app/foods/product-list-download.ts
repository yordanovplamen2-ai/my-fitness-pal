import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { SessionService } from '../session/session.service';
import { FoodsApiService } from './foods-api.service';

/**
 * Saves the products that we have from Open Food Facts as a file. It is put together here, because
 * the API can't send all of them at once.
 */
@Component({
  selector: 'app-product-list-download',
  imports: [TranslocoDirective],
  templateUrl: './product-list-download.html',
  styleUrl: './product-list-download.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductListDownload {
  private readonly api = inject(FoodsApiService);
  private readonly document = inject(DOCUMENT);
  private readonly session = inject(SessionService);

  protected readonly state = signal<'ready' | 'loading' | 'failed'>('ready');

  protected async download(): Promise<void> {
    if (this.state() === 'loading') {
      return;
    }
    this.state.set('loading');
    try {
      this.save(JSON.stringify(await this.api.listOpenFoodFactsProducts()));
      this.state.set('ready');
    } catch (error) {
      // An ended session leads to the sign-in.
      await this.session.restartIfEnded(error);
      this.state.set('failed');
    }
  }

  private save(json: string): void {
    const address = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = this.document.createElement('a');
    link.href = address;
    link.download = 'open-food-facts-products.json';
    link.click();
    // The browser needs it until the download has started.
    setTimeout(() => URL.revokeObjectURL(address), 60_000);
  }
}
