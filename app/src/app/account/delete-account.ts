import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { SessionService } from '../session/session.service';

/**
 * A button that deletes the account of the signed-in user, after they confirm it.
 */
@Component({
  selector: 'app-delete-account',
  imports: [Button, Dialog, Message, TranslocoDirective],
  templateUrl: './delete-account.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeleteAccount {
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  /** Makes the button plain, for a page where something else comes first. */
  readonly plain = input(false, { transform: booleanAttribute });
  readonly disabled = input(false);
  /** Whether the deletion is running. Escape can close the dialog meanwhile. */
  readonly deleting = model(false);

  private readonly opener = viewChild<string, ElementRef<HTMLElement>>('opener', {
    read: ElementRef,
  });

  protected readonly user = this.session.user;
  protected readonly confirming = signal(false);
  protected readonly failed = signal(false);

  protected ask(): void {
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
      // Reloads, because the consent step can have the same address.
      await this.router.navigateByUrl('/', { onSameUrlNavigation: 'reload' });
    } catch {
      this.failed.set(true);
      // Escape can have closed the dialog, which shows the problem.
      this.confirming.set(true);
    } finally {
      this.deleting.set(false);
    }
  }
}
