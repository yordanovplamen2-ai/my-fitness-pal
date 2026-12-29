import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { injectFocusIfLost } from '../core/inject-focus-if-lost';

/**
 * Says above the bottom bar what happened to entries, with a button to undo it.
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
  private readonly focusElementIfLost = injectFocusIfLost();

  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** What happened, or `null` to show nothing. */
  readonly text = input.required<string | null>();
  readonly undoable = input.required<boolean>();
  readonly undoing = input.required<boolean>();
  readonly undo = output();

  /** Takes the focus when the button that had it is gone, unless the user has moved on. */
  focusIfLost(): void {
    this.focusElementIfLost(() => this.element);
  }
}
