import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import type { Language } from '@calorie-tracker/shared';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

/**
 * Switches the language of the app. Its texts are loaded before it is shown.
 */
@Injectable({ providedIn: 'root' })
export class AppLanguage {
  private readonly document = inject(DOCUMENT);
  private readonly texts = inject(TranslocoService);
  private readonly title = inject(Title);

  private wanted: Language | null = null;
  private shown: Language | null = null;
  private readonly state = signal<'waiting' | 'ready' | 'failed'>('waiting');
  /** Whether the first language is known. Nothing is written before, so that no other one flashes. */
  readonly ready = computed(() => this.state() === 'ready');
  /** Whether no text could be loaded at all. */
  readonly failed = computed(() => this.state() === 'failed');

  /**
   * Shows the app in a language. When its texts can't be loaded, the app stays as it is. At the start,
   * it takes the other language then.
   *
   * @param language - The user's language, or `null` for the one of the device.
   */
  async use(language: Language | null): Promise<void> {
    const wanted = language ?? this.readDeviceLanguage();
    this.wanted = wanted;
    const loaded = await this.findLoadable(wanted);
    // Another language can have been asked for meanwhile.
    if (this.wanted !== wanted) {
      return;
    }
    if (!loaded) {
      this.state.update((state) => (state === 'ready' ? state : 'failed'));
      return;
    }
    this.shown = loaded;
    this.texts.setActiveLang(loaded);
    this.document.documentElement.lang = loaded;
    this.title.setTitle(this.texts.translate('app.name'));
    this.document
      .querySelector('meta[name="apple-mobile-web-app-title"]')
      ?.setAttribute('content', this.texts.translate('app.shortName'));
    this.state.set('ready');
  }

  /**
   * Loads the texts of a language without showing them.
   *
   * @param language - The language.
   * @throws Error when they can't be loaded.
   */
  async load(language: Language): Promise<void> {
    await firstValueFrom(this.texts.load(language));
    // Transloco shows a language itself when it loads after an error.
    if (this.shown && this.texts.getActiveLang() !== this.shown) {
      this.texts.setActiveLang(this.shown);
    }
  }

  private async findLoadable(wanted: Language): Promise<Language | null> {
    const other: Language = wanted === 'en' ? 'bg' : 'en';
    for (const language of this.ready() ? [wanted] : [wanted, other]) {
      try {
        await this.load(language);
        return language;
      } catch {
        // The next one is tried.
      }
    }
    return null;
  }

  /** Reads the first language of the device. The app has English for all but Bulgarian. */
  private readDeviceLanguage(): Language {
    const language = this.document.defaultView?.navigator.language ?? '';
    return /^bg\b/i.test(language) ? 'bg' : 'en';
  }
}
