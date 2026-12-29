import { ChangeDetectionStrategy, Component, inject, viewChild } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { UndoNotice } from '../diary/undo-notice';
import { Additions } from './additions';

/**
 * Says which food was logged last, and removes it again when the user wants that.
 */
@Component({
  selector: 'app-added-notice',
  imports: [TranslocoDirective, UndoNotice],
  templateUrl: './added-notice.html',
  styleUrl: './added-notice.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddedNotice {
  protected readonly additions = inject(Additions);
  private readonly notice = viewChild(UndoNotice);

  protected async undo(): Promise<void> {
    await this.additions.undo();
    this.notice()?.focusIfLost();
  }
}
