import { ChangeDetectionStrategy, Component, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { localDay } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { GoalsApiService } from './goals-api.service';
import { GoalsForm } from './goals-form';

/**
 * The page where the user sets their goals by hand, or opens the goal wizard.
 */
@Component({
  selector: 'app-goals',
  imports: [ButtonDirective, Card, GoalsForm, Message, RouterLink, Skeleton, TranslocoDirective],
  templateUrl: './goals.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Goals {
  private readonly api = inject(GoalsApiService);

  protected readonly loaded = resource({ loader: () => this.api.getGoals(localDay(new Date())) });
}
