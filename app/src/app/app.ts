import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterOutlet } from '@angular/router';
import { translateSignal } from '@jsverse/transloco';

/**
 * The frame around every page.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly name = translateSignal('app.name');

  constructor() {
    const title = inject(Title);
    effect(() => title.setTitle(this.name()));
  }
}
