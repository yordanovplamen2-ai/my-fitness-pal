/** The languages of the app. */
export const LANGUAGES = ['en', 'bg'] as const;

export type Language = (typeof LANGUAGES)[number];

/** What the user can change in Settings. It is kept for the account. */
export interface Settings {
  /** Whether "+" selects the meal that fits the time of day. */
  readonly preselectMeal: boolean;
  /** The language of the app, or `null` until the user chooses one. It is the device's then. */
  readonly language: Language | null;
}

/** The settings to change, at least one. */
export interface SettingsChanges {
  readonly preselectMeal?: boolean;
  readonly language?: Language;
}

/**
 * The body of `PUT /api/settings`. Settings that it leaves out stay as they are.
 */
export interface SaveSettingsRequest extends SettingsChanges {
  /** The user who changes them. Another one can have signed in since, in another tab. */
  readonly userId: string;
}

/**
 * Checks a language.
 *
 * @param value - Anything, such as part of a request.
 * @returns Whether the app has it.
 */
export function isLanguage(value: unknown): value is Language {
  return (LANGUAGES as readonly unknown[]).includes(value);
}
