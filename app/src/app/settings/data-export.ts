import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { downloadFile } from '../core/download-file';
import { SessionService } from '../session/session.service';
import { ExportService } from './export.service';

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
  styleUrl: './data-export.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataExport {
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly export = inject(ExportService);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  protected readonly state = this.export.state;
  protected readonly unsaved = this.export.unsaved;

  protected async load(): Promise<void> {
    const userId = this.session.userId();
    if (!userId || this.state() === 'loading') {
      return;
    }
    this.state.set('loading');
    this.unsaved.set(null);
    try {
      const file = await this.export.load(userId);
      // The user can have signed out meanwhile.
      if (this.session.userId() !== userId) {
        return;
      }
      this.state.set('start');
      if (!this.canShare(file)) {
        downloadFile(this.document, file);
        return;
      }
      this.unsaved.set(file);
      // On another page, it would come as a surprise. Settings still has the file.
      if (!this.destroyRef.destroyed) {
        await this.share(file);
      }
    } catch (error) {
      if (this.session.userId() !== userId) {
        return;
      }
      this.state.set('failed');
      if (this.destroyRef.destroyed) {
        return;
      }
      await this.session.restartIfEnded(error);
      if (this.session.user.hasValue() && !this.session.user.value()) {
        await this.router.navigateByUrl('/?signInProblem=ended');
      }
    }
  }

  protected async share(file: File): Promise<void> {
    this.state.set('start');
    try {
      await navigator.share({ files: [file] });
      this.unsaved.set(null);
    } catch (error) {
      if (!NOT_SHARED.includes((error as Error).name)) {
        this.unsaved.set(null);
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
