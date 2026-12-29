import type { Entry } from '@calorie-tracker/shared';

/** What happened last to an entry, which the page of its meal says. */
export interface LastChange {
  readonly entry: Entry;
  readonly state:
    'changed' | 'moved' | 'removed' | 'removeFailed' | 'restored' | 'restoreFailed' | 'gone';
}
