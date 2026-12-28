import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';

/**
 * The links at the bottom of a user's pages: Today, logging food, and Progress.
 */
@Component({
  selector: 'app-bottom-bar',
  imports: [RouterLink, RouterLinkActive, TranslocoDirective],
  templateUrl: './bottom-bar.html',
  styleUrl: './bottom-bar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BottomBar {}
