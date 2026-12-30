import { DOCUMENT, Location } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  InjectionToken,
} from '@angular/core';
import { Router } from '@angular/router';
import { CONTACT_EMAIL } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { DayNames } from '../core/day-names';
import type { OPENED_FROM_APP } from './privacy-link';

/** The day of the last change of the page's texts. Change it with them. */
const LAST_CHANGED = '2026-12-30';

/** The parts of the page, by their names in the texts. */
const SECTIONS = [
  'stored',
  'purpose',
  'device',
  'processors',
  'lookups',
  'shared',
  'duration',
  'leaving',
  'consent',
] as const;

/** Those who process data for the app. Their names are not translated. */
const POLICIES = [
  { name: 'Cloudflare', address: 'https://www.cloudflare.com/privacypolicy/' },
  { name: 'Neon', address: 'https://neon.com/privacy-policy' },
  { name: 'Google', address: 'https://policies.google.com/privacy' },
] as const;

/** The developer's email address, or nothing until there is one. Tests replace it. */
export const CONTACT = new InjectionToken<string>('contact', {
  providedIn: 'root',
  factory: () => CONTACT_EMAIL,
});

/**
 * Says what the app stores about its users. It opens for everyone, also without consent.
 */
@Component({
  selector: 'app-privacy',
  imports: [Button, Card, TranslocoDirective],
  templateUrl: './privacy.html',
  styleUrl: './privacy.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Privacy {
  private readonly dayNames = inject(DayNames);
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  protected readonly contact = inject(CONTACT);
  protected readonly policies = POLICIES;
  protected readonly sections = SECTIONS;
  protected readonly lastChanged = computed(() => this.dayNames.withoutWeekday(LAST_CHANGED));

  constructor() {
    const document = inject(DOCUMENT);
    // Otherwise it opens as far down as the page with the link was.
    afterNextRender(() => {
      document.documentElement.scrollTop = 0;
      document.querySelector('main')?.focus({ preventScroll: true });
    });
  }

  /** Goes back to where the reader was, or to the first page when they opened the address itself. */
  protected goBack(): void {
    const state = this.location.getState() as Partial<typeof OPENED_FROM_APP> | null;
    if (state?.openedFromApp) {
      this.location.back();
    } else {
      void this.router.navigateByUrl('/');
    }
  }
}
