import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';

/** Tells the privacy page that it was opened from the app, so that it can lead back there. */
export const OPENED_FROM_APP = { openedFromApp: true } as const;

/**
 * A link to the privacy page.
 */
@Component({
  selector: 'app-privacy-link',
  imports: [RouterLink, TranslocoDirective],
  template: `<a
    *transloco="let t"
    routerLink="/privacy"
    [state]="state"
    data-testid="privacy-link"
    >{{ t('privacy.title') }}</a
  >`,
  styles: `
    a {
      color: inherit;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrivacyLink {
  protected readonly state = OPENED_FROM_APP;
}
