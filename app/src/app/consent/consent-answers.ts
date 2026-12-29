import { Injectable } from '@angular/core';
import { signalPerUser } from '../core/signal-per-user';

/**
 * Keeps what the user chose in the consent step while they read the privacy page. Nothing is chosen
 * at the start, and nothing is stored on the device.
 */
@Injectable({ providedIn: 'root' })
export class ConsentAnswers {
  readonly atLeast14 = signalPerUser<boolean | null>(null);
  readonly agreed = signalPerUser(false);
}
