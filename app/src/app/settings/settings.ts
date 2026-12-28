import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { SessionService } from '../session/session.service';

/**
 * The settings of the signed-in user.
 */
@Component({
  selector: 'app-settings',
  imports: [Button, Card, Dialog, Message, TranslocoDirective],
  templateUrl: './settings.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Settings {
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  private readonly opener = viewChild<string, ElementRef<HTMLElement>>('opener', {
    read: ElementRef,
  });

  protected readonly user = this.session.user;
  protected readonly confirming = signal(false);
  protected readonly deleting = signal(false);
  protected readonly failed = signal(false);

  protected askToDelete(): void {
    this.failed.set(false);
    this.confirming.set(true);
  }

  /** Returns the focus to the button that opened the dialog, because PrimeNG does not. */
  protected focusOpener(): void {
    this.opener()?.nativeElement.querySelector('button')?.focus();
  }

  protected async deleteAccount(): Promise<void> {
    const user = this.user.value();
    if (!user) {
      return;
    }
    this.deleting.set(true);
    this.failed.set(false);
    try {
      await this.session.removeAccount(user);
      await this.router.navigateByUrl('/');
    } catch {
      this.failed.set(true);
      // Escape can have closed the dialog, which shows the problem.
      this.confirming.set(true);
    } finally {
      this.deleting.set(false);
    }
  }
}
