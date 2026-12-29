import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Message } from 'primeng/message';
import { AppLanguage } from './core/app-language';
import { BottomBar } from './menu/bottom-bar';
import { UserMenu } from './menu/user-menu';
import { SessionService } from './session/session.service';

/**
 * The frame around every page.
 */
@Component({
  selector: 'app-root',
  imports: [BottomBar, Message, RouterLink, RouterOutlet, TranslocoDirective, UserMenu],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  /** The page stays empty until its language is ready. */
  protected readonly language = inject(AppLanguage);
  protected readonly user = this.session.user;
  protected readonly signingOut = signal(false);
  protected readonly signOutFailed = signal(false);

  protected reload(): void {
    this.document.location.reload();
  }

  protected async signOut(): Promise<void> {
    if (this.signingOut()) {
      return;
    }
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
