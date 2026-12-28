/** What the user can switch on and off. It is kept for the account. */
export interface Settings {
  /** Whether "+" selects the meal that fits the time of day. */
  readonly preselectMeal: boolean;
}

/**
 * The body of `PUT /api/settings`.
 */
export interface SaveSettingsRequest extends Settings {
  /** The user who changes them. Another one can have signed in since, in another tab. */
  readonly userId: string;
}
