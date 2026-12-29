/**
 * What an amount in a description is counted in: `g`, `ml`, or the name of a serving such as `cup` or
 * `slice`. It is `null` for servings of any kind.
 */
export type DescribedUnit = string | null;

/**
 * The words of a language that {@link parseDescription} knows, in lower case. The parser itself knows
 * no words.
 */
export interface DescriptionWords {
  /** Words between two foods. The first one is what "&" stands for. */
  readonly separators: readonly string[];
  /** Words that can stand for 1, or before another number, such as "a hundred". */
  readonly articles: readonly string[];
  /** Words before an amount or a food that say nothing about it. */
  readonly fillers: readonly string[];
  /** Words between an amount and its food. */
  readonly links: readonly string[];
  /** Numbers that can be added up, such as "twenty" and "five". */
  readonly numbers: Readonly<Record<string, number>>;
  /** Numbers that multiply the one before them. */
  readonly multipliers: Readonly<Record<string, number>>;
  readonly fractions: Readonly<Record<string, number>>;
  /** Each word for a unit, with how much of the unit it is. */
  readonly units: Readonly<Record<string, readonly [unit: DescribedUnit, factor: number]>>;
  /** Words between two numbers that leave open which one it is. */
  readonly ranges: readonly string[];
  /** Words that after a comma say more about the food before it, as in "rice, cooked". */
  readonly descriptions: readonly string[];
  /** Units that only say what a weight or volume is in, as in "330 ml can cola". */
  readonly containers: readonly string[];
  /** Words that make a number the size of a pack, as in "a six pack". Its amount is not clear. */
  readonly bundles: readonly string[];
  /** Names that start with a number, a fraction or a unit. */
  readonly fixedNames: readonly string[];
  /** The units that can stand before another one, as in "large slice". */
  readonly sizes: readonly string[];
}

/** Lists the words for a unit. */
function unit(name: DescribedUnit, words: string, factor = 1) {
  return Object.fromEntries(words.split(' ').map((word) => [word, [name, factor] as const]));
}

const ENGLISH: DescriptionWords = {
  separators: ['and', 'with', 'plus'],
  articles: ['a', 'an'],
  fillers: [
    ...['the', 'some', 'my', 'about', 'around', 'approximately', 'approx'],
    ...['i', "i've", 'we', 'had', 'have', 'ate', 'eaten', 'also', 'then'],
  ],
  links: ['of'],
  numbers: {
    ...{ zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 },
    ...{ ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16 },
    ...{ seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50 },
    ...{ sixty: 60, seventy: 70, eighty: 80, ninety: 90 },
  },
  multipliers: { hundred: 100, thousand: 1000, dozen: 12, couple: 2 },
  fractions: {
    ...{ half: 1 / 2, halves: 1 / 2, third: 1 / 3, thirds: 1 / 3 },
    ...{ quarter: 1 / 4, quarters: 1 / 4 },
  },
  units: {
    ...unit('g', 'g gr gms gram grams gramme grammes'),
    ...unit('g', 'kg kgs kilo kilos kilogram kilograms kilogramme kilogrammes', 1000),
    ...unit('g', 'oz ounce ounces', 28.35),
    ...unit('g', 'lb lbs pound pounds', 453.6),
    ...unit('ml', 'ml mls millilitre millilitres milliliter milliliters'),
    ...unit('ml', 'cl centilitre centilitres centiliter centiliters', 10),
    ...unit('ml', 'dl decilitre decilitres deciliter deciliters', 100),
    ...unit('ml', 'l litre litres liter liters', 1000),
    ...unit('cup', 'cup cups c'),
    ...unit('tbsp', 'tbsp tbsps tbs tablespoon tablespoons'),
    ...unit('tsp', 'tsp tsps teaspoon teaspoons'),
    ...unit(null, 'serving servings portion portions helping helpings'),
    ...unit('slice', 'slice slices'),
    ...unit('piece', 'piece pieces pc pcs'),
    ...unit('can', 'can cans tin tins'),
    ...unit('bottle', 'bottle bottles'),
    ...unit('glass', 'glass glasses'),
    // A British one is larger than an American one.
    ...unit('pint', 'pint pints'),
    ...unit('bowl', 'bowl bowls'),
    ...unit('plate', 'plate plates'),
    ...unit('handful', 'handful handfuls'),
    ...unit('packet', 'packet packets pack packs'),
    ...unit('container', 'container containers tub tubs'),
    ...unit('bag', 'bag bags'),
    ...unit('bar', 'bar bars'),
    ...unit('scoop', 'scoop scoops'),
    ...unit('stick', 'stick sticks'),
    ...unit('fillet', 'fillet fillets'),
    ...unit('clove', 'clove cloves'),
    ...unit('wedge', 'wedge wedges'),
    ...unit('small', 'small'),
    ...unit('medium', 'medium'),
    ...unit('large', 'large big'),
  },
  bundles: ['pack'],
  ranges: ['to', 'or'],
  fixedNames: [
    '7 up',
    'seven up',
    '7 days',
    'seven days',
    'half fat',
    'big mac',
    'pound cake',
    'four cheese',
    '4 cheese',
  ],
  descriptions: [
    ...['raw', 'cooked', 'boiled', 'baked', 'fried', 'grilled', 'roasted', 'steamed', 'smoked'],
    ...['white', 'brown', 'plain', 'sliced', 'chopped', 'canned', 'frozen'],
  ],
  containers: ['can', 'bottle', 'glass', 'packet', 'container', 'bag', 'bowl'],
  sizes: ['small', 'medium', 'large'],
};

/** The words of each language in which food can be described. */
export const DESCRIPTION_WORDS = { en: ENGLISH } as const;

export type DescriptionLanguage = keyof typeof DESCRIPTION_WORDS;

/**
 * Checks the language of a description.
 *
 * @param value - Anything, such as part of a request.
 * @returns Whether food can be described in it.
 */
export function isDescriptionLanguage(value: unknown): value is DescriptionLanguage {
  return typeof value === 'string' && Object.hasOwn(DESCRIPTION_WORDS, value);
}
