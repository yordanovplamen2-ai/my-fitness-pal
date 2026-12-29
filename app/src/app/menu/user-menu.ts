import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TranslocoDirective, translateSignal } from '@jsverse/transloco';
import type { MenuItem } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';
import { Menu } from 'primeng/menu';
import { OPENED_FROM_APP } from '../privacy/privacy-link';

/**
 * The menu at the top right.
 */
@Component({
  selector: 'app-user-menu',
  imports: [ButtonDirective, Menu, TranslocoDirective],
  templateUrl: './user-menu.html',
  styleUrl: './user-menu.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserMenu {
  /** Whether the user gave consent. Without it, they can only read about privacy and sign out. */
  readonly pages = input.required<boolean>();
  /** Whether the user is being signed out. */
  readonly busy = input(false);
  /** The user wants to sign out. */
  readonly signOut = output();

  private readonly myFoods = translateSignal('myFoods.title');
  private readonly goals = translateSignal('goals.title');
  private readonly settings = translateSignal('settings.title');
  private readonly privacy = translateSignal('privacy.title');
  private readonly signOutLabel = translateSignal('session.signOut');

  protected readonly open = signal(false);
  protected readonly items = computed<MenuItem[]>(() => [
    {
      label: this.myFoods(),
      routerLink: '/my-foods',
      visible: this.pages(),
      automationId: 'my-foods-link',
    },
    {
      label: this.goals(),
      routerLink: '/goals',
      visible: this.pages(),
      automationId: 'goals-link',
    },
    {
      label: this.settings(),
      routerLink: '/settings',
      visible: this.pages(),
      automationId: 'settings-link',
    },
    {
      label: this.privacy(),
      routerLink: '/privacy',
      state: OPENED_FROM_APP,
      automationId: 'privacy-link',
    },
    {
      label: this.signOutLabel(),
      command: () => this.signOut.emit(),
      automationId: 'sign-out',
    },
  ]);
}
