import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { AppUpdates } from '../core/app-updates';
import { BarcodeCamera, CameraError, type CameraProblem } from './barcode-camera';

/**
 * Shows what the camera sees until it has read a barcode. The camera is on as long as this is on the
 * page and the page can be seen.
 */
@Component({
  selector: 'app-barcode-scanner',
  imports: [ButtonDirective, Message, TranslocoDirective],
  templateUrl: './barcode-scanner.html',
  styleUrl: './barcode-scanner.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:visibilitychange)': 'updateVisible()',
    '(document:keydown.escape)': 'escape()',
  },
})
export class BarcodeScanner {
  private readonly camera = inject(BarcodeCamera);
  private readonly document = inject(DOCUMENT);
  private readonly updates = inject(AppUpdates);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly button = viewChild<ElementRef<HTMLElement>>('button');

  /** A barcode was read, as `parseBarcode` returns it. */
  readonly read = output<string>();
  /** The user does not want the camera anymore. */
  readonly closed = output();

  private readonly visible = signal(!this.document.hidden);
  private readonly attempts = signal(0);
  protected readonly state = signal<'starting' | 'scanning'>('starting');
  protected readonly problem = signal<CameraProblem | null>(null);

  constructor() {
    effect((onCleanup) => {
      this.attempts();
      const video = this.video()?.nativeElement;
      if (video && this.visible()) {
        const abort = new AbortController();
        onCleanup(() => abort.abort());
        void this.scan(video, abort.signal);
      }
    });
    // The button that opened this is gone.
    afterNextRender(() => {
      if (this.document.activeElement === this.document.body) {
        this.button()?.nativeElement.focus();
      }
    });
  }

  protected updateVisible(): void {
    this.visible.set(!this.document.hidden);
  }

  /** Closes the camera, unless Escape closes something in front of it, such as the "+" drawer. */
  protected escape(): void {
    if (!this.document.querySelector('.p-overlay-mask')) {
      this.closed.emit();
    }
  }

  protected press(): void {
    if (this.problem()) {
      this.attempts.update((count) => count + 1);
    } else {
      this.closed.emit();
    }
  }

  private async scan(video: HTMLVideoElement, signal: AbortSignal): Promise<void> {
    this.state.set('starting');
    this.problem.set(null);
    try {
      const barcode = await this.camera.scan(video, signal, () => {
        this.state.set('scanning');
        this.updates.noteMissingFile(false);
      });
      if (!signal.aborted) {
        this.read.emit(barcode);
      }
    } catch (error) {
      if (!signal.aborted) {
        const problem = error instanceof CameraError ? error.problem : 'failed';
        this.problem.set(problem);
        if (problem === 'decoder') {
          // Its file can be gone from the server after a deploy.
          this.updates.noteMissingFile();
        }
      }
    }
  }
}
