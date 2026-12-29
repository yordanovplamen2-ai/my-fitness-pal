import { computed, inject, Injectable } from '@angular/core';
import {
  chooseName,
  chooseServingName,
  type FoodNames,
  type Language,
  type Serving,
  type ShownText,
} from '@calorie-tracker/shared';
import { TranslocoService } from '@jsverse/transloco';

/** A number of servings, to write it with the text {@link key}. */
export interface ShownServings {
  /** `foods.counted` when the name has a form for the number, else `foods.times`. */
  readonly key: string;
  readonly amount: number;
  readonly name: string;
  readonly grams: number;
  readonly lang: ShownText['lang'];
}

/** Finds the names of foods and servings in the language of the app, or in the one that they have. */
@Injectable({ providedIn: 'root' })
export class FoodTexts {
  private readonly texts = inject(TranslocoService);
  /** The language of the app. */
  readonly language = computed(() => this.texts.activeLang() as Language);

  /**
   * Finds the name to show.
   *
   * @param food - The food, entry or saved meal.
   * @returns The name and its language.
   */
  name(food: FoodNames): ShownText {
    return chooseName(food, this.language());
  }

  /**
   * Finds the name of one serving.
   *
   * @param serving - The serving.
   * @returns The name and its language.
   */
  serving(serving: Serving): ShownText {
    return chooseServingName(serving, this.language(), true);
  }

  /**
   * Describes servings to choose from.
   *
   * @param servings - The servings.
   * @returns For each, the name that it is stored with and the one to show.
   */
  options(servings: readonly Serving[]) {
    return servings.map((serving) => ({
      name: serving.name,
      shown: this.serving(serving),
      grams: serving.grams,
    }));
  }

  /**
   * Describes a number of servings.
   *
   * @param amount - How many.
   * @param name - The name that the serving is stored with.
   * @param grams - What they weigh together.
   * @param servings - The servings of the food, which have the names in other languages.
   * @returns The text to use with its values.
   */
  count(amount: number, name: string, grams: number, servings: readonly Serving[]): ShownServings {
    const serving = servings.find((own) => own.name === name) ?? { name };
    const { text, lang } = chooseServingName(serving, this.language(), amount === 1);
    // Not for "2 резена", which has a number itself.
    const isCounted =
      this.language() === 'bg' && 'bg' in serving && !!serving.bg && !/^\d/.test(text);
    return { key: isCounted ? 'foods.counted' : 'foods.times', amount, name: text, grams, lang };
  }
}
