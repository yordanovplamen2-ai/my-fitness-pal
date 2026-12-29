import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { parseWeight } from '@calorie-tracker/shared';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { injectFocusIfLost } from '../core/inject-focus-if-lost';
import { SessionService } from '../session/session.service';
import { WeightField } from './weight-field';
import { WeightsApiService } from './weights-api.service';

/**
 * The form that sets and removes the optional target weight.
 */
@Component({
  selector: 'app-target-form',
  imports: [Button, Card, FormsModule, Message, TranslocoDirective, WeightField],
  templateUrl: './target-form.html',
  styleUrl: './target-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TargetForm {
  private readonly api = inject(WeightsApiService);
  private readonly session = inject(SessionService);
  private readonly focusIfLost = injectFocusIfLost();
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  /** The stored target weight in kg, or `null` when there is none. */
  readonly target = input.required<number | null>();
  /** The target weight was stored, or removed with `null`. */
  readonly changed = output<number | null>();

  /** What the user typed, or `null` when the field shows what is stored. */
  private readonly typed = this.forUser<string | null>(null);
  protected readonly text = computed(() => this.typed() ?? this.target()?.toString() ?? '');
  protected readonly complete = computed(() => parseWeight(this.text()) !== null);
  protected readonly busy = signal<'saving' | 'removing' | null>(null);
  protected readonly result = this.forUser<'saved' | 'removed' | 'failed' | null>(null);

  protected setText(text: string): void {
    this.typed.set(text);
    this.result.set(null);
  }

  protected async submit(): Promise<void> {
    const kilograms = parseWeight(this.text());
    if (kilograms !== null) {
      await this.store(kilograms);
    }
  }

  /** Stores a target weight, or removes it with `null`. */
  protected async store(kilograms: number | null): Promise<void> {
    const [user, text] = [this.session.user.value(), this.text()];
    if (!user || this.busy()) {
      return;
    }
    this.busy.set(kilograms === null ? 'removing' : 'saving');
    this.result.set(null);
    try {
      await this.api.saveTarget(user, kilograms);
      this.changed.emit(kilograms);
      // The field can have changed meanwhile.
      if (this.text() === text) {
        this.typed.set(null);
        this.result.set(kilograms === null ? 'removed' : 'saved');
      }
    } catch (error) {
      this.result.set('failed');
      await this.session.restartIfEnded(error);
    } finally {
      this.busy.set(null);
      // A button is gone, or was disabled while it was busy.
      this.focusIfLost(() => this.heading()?.nativeElement);
    }
  }

  /** Creates a signal that starts again when another user signs in. */
  private forUser<T>(start: T) {
    return linkedSignal<unknown, T>({ source: this.session.userId, computation: () => start });
  }
}
