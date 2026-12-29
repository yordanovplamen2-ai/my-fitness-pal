import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Checkbox } from 'primeng/checkbox';
import { Message } from 'primeng/message';
import { RadioButton } from 'primeng/radiobutton';
import { DeleteAccount } from '../account/delete-account';
import { PrivacyLink } from '../privacy/privacy-link';
import { SessionService } from '../session/session.service';
import { ConsentAnswers } from './consent-answers';

/**
 * The step before the first use: the user's age, and consent to storing health data.
 */
@Component({
  selector: 'app-consent',
  imports: [
    Button,
    Card,
    Checkbox,
    DeleteAccount,
    FormsModule,
    Message,
    PrivacyLink,
    RadioButton,
    TranslocoDirective,
  ],
  templateUrl: './consent.html',
  styleUrl: './consent.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Consent {
  private readonly answers = inject(ConsentAnswers);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);

  protected readonly atLeast14 = this.answers.atLeast14;
  protected readonly agreed = this.answers.agreed;
  protected readonly under14 = computed(() => this.atLeast14() === false);
  protected readonly complete = computed(
    () => this.under14() || (this.atLeast14() === true && this.agreed()),
  );
  protected readonly sending = signal(false);
  protected readonly deleting = signal(false);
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
        // Reloads, because this step covers every address.
        await this.router.navigateByUrl('/?signInProblem=underAge', {
          onSameUrlNavigation: 'reload',
        });
      } else {
        await this.session.giveConsent(user);
        // Only new users come here, so the goal wizard opens once by itself.
        await this.router.navigateByUrl('/goal-wizard', { onSameUrlNavigation: 'reload' });
        this.document.querySelector('main')?.focus();
      }
    } catch {
      this.failed.set(true);
    } finally {
      this.sending.set(false);
    }
  }
}
