import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import type { Language, SettingsChanges } from '@calorie-tracker/shared';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Dialog } from 'primeng/dialog';
import { Message } from 'primeng/message';
import { RadioButton } from 'primeng/radiobutton';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { AppLanguage } from '../core/app-language';
import { findUnsaved, SessionService } from '../session/session.service';
import { AppVersion } from './app-version';
import { DataExport } from './data-export';
import { InstallHelp } from './install-help';

/** Each language in its own words, so that everyone finds theirs. */
const LANGUAGE_NAMES: readonly { readonly value: Language; readonly name: string }[] = [
  { value: 'en', name: 'English' },
  { value: 'bg', name: 'Български' },
];

/**
 * The settings of the signed-in user.
 */
@Component({
  selector: 'app-settings',
  imports: [
    AppVersion,
    Button,
    Card,
    DataExport,
    Dialog,
    FormsModule,
    InstallHelp,
    Message,
    RadioButton,
    ToggleSwitch,
    TranslocoDirective,
  ],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Settings {
  private readonly appLanguage = inject(AppLanguage);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly shownLanguage = inject(TranslocoService).activeLang;

  private readonly opener = viewChild<string, ElementRef<HTMLElement>>('opener', {
    read: ElementRef,
  });

  protected readonly user = this.session.user;
  protected readonly confirming = signal(false);
  protected readonly deleting = signal(false);
  protected readonly failed = signal(false);

  /** What is being saved, by the name of the setting. */
  private readonly wanted = signal<SettingsChanges>({});
  protected readonly preselectMeal = computed(
    () => this.wanted().preselectMeal ?? this.user.value()?.preselectMeal ?? false,
  );
  protected readonly languages = LANGUAGE_NAMES;
  /** The chosen language, or the one of the device until there is one. */
  protected readonly language = computed(
    () => this.wanted().language ?? (this.shownLanguage() as Language),
  );
  /** The settings that could not be saved. */
  protected readonly notSaved = signal<readonly (keyof SettingsChanges)[]>([]);

  /** Saves a setting. When that fails, it goes back to what is stored. */
  protected async change(changes: SettingsChanges): Promise<void> {
    const saving = Object.keys(this.wanted()).length > 0;
    this.wanted.update((wanted) => ({ ...wanted, ...changes }));
    if (saving) {
      // Saved after the current request, so that the last change wins.
      return;
    }
    this.notSaved.set([]);
    // Once the change is shown, so that a failure can take it back.
    await new Promise<void>((resolve) => {
      afterNextRender(() => resolve(), { injector: this.injector });
    });
    let sent: SettingsChanges = {};
    try {
      let user = this.user.value();
      const userId = user?.userId;
      while (user && user.userId === userId && findUnsaved(this.wanted(), user).length) {
        sent = this.wanted();
        await this.session.saveSettings(user, sent);
        user = this.user.value();
      }
      // A stored language is not shown when its texts did not load at the start.
      if (this.isLanguageHidden()) {
        await this.appLanguage.load(this.language());
        await this.appLanguage.use(this.language());
      }
    } catch (error) {
      const user = this.user.value();
      // What was sent can have been stored although it is not wanted anymore.
      this.notSaved.set(
        user ? [...findUnsaved(sent, user), ...findUnsaved(this.wanted(), user)] : [],
      );
      if (this.isLanguageHidden()) {
        this.notSaved.update((names) => [...names, 'language']);
      }
      await this.session.restartIfEnded(error);
    } finally {
      this.wanted.set({});
    }
  }

  private isLanguageHidden(): boolean {
    return this.language() !== this.shownLanguage();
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
