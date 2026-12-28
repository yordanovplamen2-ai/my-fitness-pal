import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { DayNames } from '../core/day-names';
import { SelectedDay } from '../core/selected-day';

/**
 * Says which day a page is about when it is not today, with a link back to that day. It also says
 * when nothing can be logged to it.
 */
@Component({
  selector: 'app-day-note',
  imports: [RouterLink, TranslocoDirective],
  templateUrl: './day-note.html',
  styleUrl: './day-note.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayNote {
  protected readonly selected = inject(SelectedDay);
  protected readonly names = inject(DayNames);
}
