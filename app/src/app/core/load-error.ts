import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';

/**
 * Says that something could not be loaded, with a button to try again.
 */
@Component({
  selector: 'app-load-error',
  imports: [Button, Message, TranslocoDirective],
  templateUrl: './load-error.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoadError {
  /** What could not be loaded. */
  readonly text = input.required<string>();
  /** Whether it is being loaded again. */
  readonly retrying = input(false);
  /** The user wants to try again. */
  readonly retry = output();

  protected tryAgain(): void {
    if (!this.retrying()) {
      this.retry.emit();
    }
  }
}
