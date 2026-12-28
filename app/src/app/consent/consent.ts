import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Checkbox } from 'primeng/checkbox';
import { Message } from 'primeng/message';
import { RadioButton } from 'primeng/radiobutton';
import { SessionService } from '../session/session.service';

/**
 * The step before the first use: the user's age, and consent to storing health data.
 */
@Component({
  selector: 'app-consent',
  imports: [Button, Card, Checkbox, FormsModule, Message, RadioButton, TranslocoDirective],
  templateUrl: './consent.html',
  styleUrl: './consent.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Consent {
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  protected readonly atLeast14 = signal<boolean | null>(null);
  protected readonly agreed = signal(false);
  protected readonly under14 = computed(() => this.atLeast14() === false);
  protected readonly complete = computed(
    () => this.under14() || (this.atLeast14() === true && this.agreed()),
  );
  protected readonly sending = signal(false);
  protected readonly failed = signal(false);

  protected async submit(): Promise<void> {
    const user = this.session.user.value();
    if (!user) {
      return;
    }
    this.sending.set(true);
    this.failed.set(false);
    try {
      if (this.under14()) {
        await this.session.removeAccount(user);
        await this.open('/?signInProblem=underAge');
      } else {
        await this.session.giveConsent(user);
        await this.open(this.router.url);
      }
    } catch {
      this.failed.set(true);
    } finally {
      this.sending.set(false);
    }
  }

  /** Opens a page, also when the address stays the same, because this step covers every address. */
  private async open(url: string): Promise<void> {
    await this.router.navigateByUrl(url, { onSameUrlNavigation: 'reload' });
  }
}
