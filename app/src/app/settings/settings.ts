import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { SessionService } from '../session/session.service';

/**
 * The settings of the signed-in user.
 */
@Component({
  selector: 'app-settings',
  imports: [Button, Card, Dialog, FormsModule, Message, ToggleSwitch, TranslocoDirective],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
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

  /** What the switch was set to while that is being saved, or `null`. */
  private readonly wanted = signal<boolean | null>(null);
  protected readonly preselectMeal = computed(
    () => this.wanted() ?? this.user.value()?.preselectMeal ?? false,
  );
  protected readonly settingFailed = signal(false);

  /** Saves the switch. When that fails, it goes back to what is stored. */
  protected async setPreselectMeal(value: boolean): Promise<void> {
    const saving = this.wanted() !== null;
    this.wanted.set(value);
    if (saving) {
      // Saved after the current request, so that the last change wins.
      return;
    }
    this.settingFailed.set(false);
    try {
      let user = this.user.value();
      while (user && user.preselectMeal !== this.wanted()) {
        await this.session.savePreselectMeal(user, this.preselectMeal());
        user = this.user.value();
      }
    } catch (error) {
      this.settingFailed.set(this.user.value()?.preselectMeal !== this.wanted());
      await this.session.restartIfEnded(error);
    } finally {
      this.wanted.set(null);
    }
  }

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
