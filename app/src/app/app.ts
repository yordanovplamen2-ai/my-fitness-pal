import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoDirective, translateSignal } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { SessionService } from './session/session.service';

/**
 * The frame around every page.
 */
@Component({
  selector: 'app-root',
  imports: [Button, Message, RouterLink, RouterOutlet, TranslocoDirective],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  protected readonly name = translateSignal('app.name');
  protected readonly user = this.session.user;
  protected readonly signingOut = signal(false);
  protected readonly signOutFailed = signal(false);

  constructor() {
    const title = inject(Title);
    effect(() => title.setTitle(this.name()));
  }

  protected async signOut(): Promise<void> {
    this.signingOut.set(true);
    this.signOutFailed.set(false);
    try {
      await this.session.signOut();
      // Reloads, because the consent step can be at the same address.
      await this.router.navigateByUrl('/', { onSameUrlNavigation: 'reload' });
    } catch {
      this.signOutFailed.set(true);
    } finally {
      this.signingOut.set(false);
    }
  }
}
