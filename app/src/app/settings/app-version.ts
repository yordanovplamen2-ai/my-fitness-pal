import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { localDay } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { AppUpdates } from '../core/app-updates';
import { DayNames } from '../core/day-names';
import { RUNNING_BUILD } from '../core/running-build';

/**
 * Shows which version of the app runs here, and offers another one of the site.
 */
@Component({
  selector: 'app-version',
  imports: [Button, TranslocoDirective],
  templateUrl: './app-version.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppVersion {
  private readonly build = inject(RUNNING_BUILD);
  private readonly dayNames = inject(DayNames);

  protected readonly updates = inject(AppUpdates);
  protected readonly text = computed(() =>
    [
      this.build.version,
      this.build.builtAt && this.dayNames.withoutWeekday(localDay(new Date(this.build.builtAt))),
      this.build.commit?.slice(0, 7),
    ]
      .filter(Boolean)
      .join(' · '),
  );
}
