import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Message } from 'primeng/message';
import { AppLanguage } from './core/app-language';
import { Connection } from './core/connection';
import { InstallDialog } from './install/install-dialog';
import { InstallOffer } from './install/install-offer';
import { BottomBar } from './menu/bottom-bar';
import { UserMenu } from './menu/user-menu';
import { Notices } from './notices/notices';
import { SessionService } from './session/session.service';

/**
 * The frame around every page.
 */
@Component({
  selector: 'app-root',
  imports: [
    BottomBar,
    InstallDialog,
    Message,
    Notices,
    RouterLink,
    RouterOutlet,
    TranslocoDirective,
    UserMenu,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly document = inject(DOCUMENT);
  protected readonly installOffer = inject(InstallOffer);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  /** The page stays empty until its language is ready. */
  protected readonly language = inject(AppLanguage);
  protected readonly user = this.session.user;
  protected readonly signingOut = signal(false);
  protected readonly signOutFailed = signal(false);

  /** Whether to load the dialog that offers to install the app. */
  protected readonly offersInstall = computed(
    () => this.installOffer.way() !== null && !this.installOffer.wasMade(),
  );

  constructor() {
    const { offline } = inject(Connection);
    let wasOffline = false;
    effect(() => {
      if (wasOffline && !offline() && untracked(() => this.user.error())) {
        void this.findUserAgain();
      }
      wasOffline = offline();
    });
  }

  /** Continues without a tap when the app was opened offline. */
  private async findUserAgain(): Promise<void> {
    if (this.router.url.split('?')[0] !== '/') {
      // Somebody can be reading a page that needs no user.
      this.user.reload();
      return;
    }
    try {
      await this.session.restart();
    } catch {
      // The page has a button to try again.
    }
  }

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
