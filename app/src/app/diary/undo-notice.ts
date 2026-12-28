import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  Injector,
  input,
  output,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';

/**
 * Says above the bottom bar what happened to an entry, with a button to undo it.
 */
@Component({
  selector: 'app-undo-notice',
  imports: [Button, TranslocoDirective],
  templateUrl: './undo-notice.html',
  styleUrl: './undo-notice.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'status', tabindex: '-1' },
})
export class UndoNotice {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** What happened, or `null` to show nothing. */
  readonly text = input.required<string | null>();
  readonly undoable = input.required<boolean>();
  readonly undoing = input.required<boolean>();
  readonly undo = output();

  /** Takes the focus when the button that had it is gone, unless the user has moved on. */
  focusIfLost(): void {
    // The user can have left the page before the answer came.
    if (this.destroyRef.destroyed) {
      return;
    }
    afterNextRender(
      () => {
        if (this.document.activeElement === this.document.body) {
          this.element.focus();
        }
      },
      { injector: this.injector },
    );
  }
}
