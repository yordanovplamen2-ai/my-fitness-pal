import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Installation } from '../core/installation';

/**
 * Explains how to put the app on the home screen, unless it is there.
 */
@Component({
  selector: 'app-install-help',
  imports: [Button, TranslocoDirective],
  templateUrl: './install-help.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InstallHelp {
  protected readonly installation = inject(Installation);
  protected readonly phones = ['android', 'iphone'] as const;
}
