import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { downloadFile } from '../core/download-file';
import { signalPerUser } from '../core/signal-per-user';
import { SessionService } from '../session/session.service';
import { ExportApiService } from './export-api.service';

const FILE_NAME = 'calorie-tracker-export.json';

/** Errors of the share sheet after which the user can open it again. */
const NOT_SHARED = ['AbortError', 'InvalidStateError', 'NotAllowedError'];

/**
 * Saves everything that is stored about the user as a file.
 *
 * An iPhone gets the share sheet, because a download in an installed app opens a page there that can't
 * be left (https://bugs.webkit.org/show_bug.cgi?id=290847).
 */
@Component({
  selector: 'app-data-export',
  imports: [Button, Message, TranslocoDirective],
  templateUrl: './data-export.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataExport {
  private readonly api = inject(ExportApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  protected readonly state = signalPerUser<'start' | 'loading' | 'failed'>('start');
  /** Waits for a tap, because the share sheet only opens shortly after one. */
  protected readonly file = signalPerUser<File | null>(null);

  protected async load(): Promise<void> {
    const userId = this.session.userId();
    if (!userId || this.state() === 'loading') {
      return;
    }
    this.state.set('loading');
    this.file.set(null);
    try {
      const data = await this.api.load(userId);
      // The user can have signed out meanwhile.
      if (this.session.userId() !== userId) {
        return;
      }
      const type = 'application/json';
      const file = new File([JSON.stringify(data, null, 1)], FILE_NAME, { type });
      this.state.set('start');
      if (this.canShare(file)) {
        this.file.set(file);
        await this.share(file);
      } else {
        downloadFile(this.document, file);
      }
    } catch (error) {
      if (this.destroyRef.destroyed) {
        return;
      }
      await this.session.restartIfEnded(error);
      if (this.session.user.hasValue() && !this.session.user.value()) {
        await this.router.navigateByUrl('/?signInProblem=ended');
      }
      this.state.set('failed');
    }
  }

  protected async share(file: File): Promise<void> {
    this.state.set('start');
    try {
      await navigator.share({ files: [file] });
      this.file.set(null);
    } catch (error) {
      if (!NOT_SHARED.includes((error as Error).name)) {
        this.file.set(null);
        this.state.set('failed');
      }
    }
  }

  /** Only iPhones and iPads. A Mac has no way to save a file in its share sheet. */
  private canShare(file: File): boolean {
    return (
      'standalone' in navigator &&
      navigator.maxTouchPoints > 1 &&
      'canShare' in navigator &&
      navigator.canShare({ files: [file] })
    );
  }
}
