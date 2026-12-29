/**
 * What an amount in a description is counted in: `g`, `ml`, or the name of a serving such as `cup` or
 * `slice`. It is `null` for servings of any kind. A Bulgarian word that can be several servings stands
 * for itself, see {@link listServingUnits}.
 */
export type DescribedUnit = string | null;

/**
 * The words that {@link parseDescription} knows, in lower case. The parser itself knows no words.
 */
export interface DescriptionWords {
  /** Words between two foods. */
  readonly separators: readonly string[];
  /** The separators that "&" stands for, and that can join a number and a fraction. */
  readonly ands: readonly string[];
  /** The separators that also add a smaller unit to a larger one, as in "килограм и двеста грама". */
  readonly sumWords: readonly string[];
  /** The separators that can also stand between a vessel and what is in it, as in "чаша с мляко". */
  readonly fillings: readonly string[];
  /** Words after a percentage that say more about the food before it, as in "мляко с 2% масленост". */
  readonly percentWords: readonly string[];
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
  /** Fractions that add to the amount before them without an article, as in "два банана и половина". */
  readonly extraFractions: Readonly<Record<string, number>>;
  /** The extra fractions that belong to a unit even before a food, as in "чаша и половина мляко". */
  readonly unitFractions: readonly string[];
  /** Words for "each", as in "2 филии по 30 г". */
  readonly each: readonly string[];
  /** Words after such an amount that only repeat it, as in "2 филии по 30 г всяка". */
  readonly eachEnds: readonly string[];
  /** Each word for a unit, with how much of the unit it is. Its parts have one space between them. */
  readonly units: Readonly<Record<string, readonly [unit: DescribedUnit, factor: number]>>;
  /** Words for a unit that mean one of it when a food follows, as in "филия хляб". */
  readonly singularUnits: readonly string[];
  /** Words for a unit that are not short for one, so that a dot after them ends a sentence. */
  readonly fullUnits: readonly string[];
  /** Units that can be filled with a food. */
  readonly fillableUnits: readonly string[];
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
  ands: ['and'],
  sumWords: [],
  fillings: [],
  percentWords: [],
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
  extraFractions: {},
  unitFractions: [],
  each: [],
  eachEnds: [],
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
  singularUnits: [],
  fullUnits: [],
  fillableUnits: [],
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

/** Lists the words for a unit that have several parts, divided by commas. */
function phrases(name: DescribedUnit, words: string) {
  return Object.fromEntries(words.split(', ').map((word) => [word, [name, 1] as const]));
}

const BULGARIAN_UNITS: DescriptionWords['units'] = {
  ...unit('g', 'г гр грам грама грамове'),
  ...unit('g', 'кг кило кила килограм килограма килограми', 1000),
  ...unit('ml', 'мл милилитър милилитра милилитри'),
  ...unit('ml', 'дл децилитър децилитра децилитри', 100),
  ...unit('ml', 'л литър литра литри', 1000),
  ...unit('чаша', 'чаша чаши'),
  ...phrases('чаша', 'чаена чаша, чаени чаши, ч . ч'),
  ...phrases('shot', 'малка чашка, малки чашки'),
  ...unit('tbsp', 'лъжица лъжици сл'),
  ...phrases('tbsp', 'супена лъжица, супени лъжици, с . л, с л, с . лъжица, с . лъжици'),
  ...phrases('tbsp', 'суп . л, суп . лъжица, суп . лъжици'),
  ...unit('tsp', 'лъжичка лъжички чл'),
  ...phrases('tsp', 'чаена лъжичка, чаени лъжички, чаена лъжица, чаени лъжици'),
  ...phrases('tsp', 'ч . л, ч л, ч . лъжичка, ч . лъжички, ч . лъжица, ч . лъжици'),
  ...phrases('scoop', 'мерителна лъжица, мерителни лъжици'),
  ...phrases('scoop', 'мерителна лъжичка, мерителни лъжички'),
  // "2 бр. яйца" and "2 пъти по 100 г".
  ...unit(null, 'порция порции бр брой броя бройки път пъти'),
  ...unit('slice', 'филия филии филийка филийки'),
  ...unit('резен', 'резен резена резени резенче резенчета'),
  ...unit('парче', 'парче парчета парченце парченца'),
  ...unit('can', 'консерва консерви кен кена кенове кенче кенчета'),
  ...unit('кутия', 'кутия кутии кутийка кутийки'),
  ...unit('bottle', 'бутилка бутилки шише шишета'),
  ...unit('bowl', 'купа купи купичка купички паница паници паничка панички'),
  ...unit('plate', 'чиния чинии'),
  ...unit('handful', 'шепа шепи'),
  ...unit('пакет', 'пакет пакета пакети пакетче пакетчета'),
  ...unit('container', 'кофичка кофички'),
  ...unit('bar', 'блокче блокчета'),
  ...unit('fillet', 'филе филета'),
  ...unit('clove', 'скилидка скилидки'),
  ...unit('small', 'малък малка малко малки'),
  ...unit('medium', 'среден средна средно средни'),
  ...phrases('medium', 'средно голям, средно голяма, средно голямо, средно големи'),
  ...unit('large', 'голям голяма голямо големи'),
};

/** The servings that a Bulgarian word can mean, the most likely first. */
const SERVING_UNITS: Readonly<Record<string, readonly string[]>> = {
  чаша: ['cup', 'glass'],
  резен: ['slice', 'wedge'],
  парче: ['piece', 'slice', 'wedge'],
  кутия: ['box', 'can', 'packet', 'container'],
  пакет: ['packet', 'bag', 'stick'],
};

/** Lists the genders and the plural of adjectives that only change their ending. */
function adjectives(words: string): string[] {
  return words.split(' ').flatMap((word) => ['', 'а', 'о', 'и'].map((ending) => word + ending));
}

const BULGARIAN: DescriptionWords = {
  separators: ['и', 'с', 'със', 'плюс'],
  ands: ['и'],
  sumWords: ['и'],
  fillings: ['с', 'със'],
  percentWords: ['масленост', 'съдържание', 'мазнина', 'мазнини', 'какао'],
  articles: [],
  fillers: [
    ...['около', 'към', 'приблизително', 'примерно', 'почти', 'от', 'няколко', 'малко'],
    ...['аз', 'ми', 'си', 'съм', 'ядох', 'изядох', 'хапнах', 'пих', 'изпих', 'имах'],
    ...['също', 'още', 'после'],
  ],
  links: ['от'],
  numbers: {
    ...{ нула: 0, един: 1, една: 1, едно: 1, два: 2, две: 2, двама: 2, двата: 2, двете: 2 },
    ...{ три: 3, трима: 3, трите: 3, четири: 4, четирима: 4, четирите: 4, пет: 5, петима: 5 },
    ...{ шест: 6, шестима: 6, седем: 7, осем: 8, девет: 9, десет: 10, десетина: 10 },
    ...{ единадесет: 11, единайсет: 11, дванадесет: 12, дванайсет: 12 },
    ...{ тринадесет: 13, тринайсет: 13, четиринадесет: 14, четиринайсет: 14 },
    ...{ петнадесет: 15, петнайсет: 15, петнайсетина: 15, петнадесетина: 15 },
    ...{ шестнадесет: 16, шестнайсет: 16, седемнадесет: 17, седемнайсет: 17 },
    ...{ осемнадесет: 18, осемнайсет: 18, деветнадесет: 19, деветнайсет: 19 },
    ...{ двадесет: 20, двайсет: 20, двадесетина: 20, двайсетина: 20 },
    ...{ тридесет: 30, трийсет: 30, тридесетина: 30, трийсетина: 30 },
    ...{ четиридесет: 40, четирийсет: 40, четирсет: 40, петдесет: 50, петдесетина: 50 },
    ...{ шестдесет: 60, шейсет: 60, седемдесет: 70, осемдесет: 80, деветдесет: 90 },
    ...{
      сто: 100,
      стотина: 100,
      стотин: 100,
      двеста: 200,
      триста: 300,
      четиристотин: 400,
      петстотин: 500,
    },
    ...{ шестстотин: 600, седемстотин: 700, осемстотин: 800, деветстотин: 900 },
  },
  multipliers: { хиляда: 1000, хиляди: 1000, дузина: 12, дузини: 12, чифт: 2, чифта: 2 },
  fractions: {
    ...{ половин: 1 / 2, половина: 1 / 2, половината: 1 / 2 },
    ...{ половинка: 1 / 2, половинки: 1 / 2, половинката: 1 / 2 },
    ...{ трета: 1 / 3, трети: 1 / 3, третина: 1 / 3 },
    ...{ четвърт: 1 / 4, четвърти: 1 / 4, четвъртина: 1 / 4 },
    ...{ четвъртинка: 1 / 4, четвъртинки: 1 / 4 },
  },
  extraFractions: {
    ...{ половина: 1 / 2, половин: 1 / 2, половинка: 1 / 2 },
    ...{ четвърт: 1 / 4, четвъртина: 1 / 4, четвъртинка: 1 / 4 },
  },
  unitFractions: ['половина'],
  each: ['по'],
  eachEnds: ['всеки', 'всяка', 'всяко'],
  units: BULGARIAN_UNITS,
  singularUnits: [
    ...['кг', 'кило', 'килограм', 'литър', 'чаша', 'чаена чаша', 'малка чашка', 'порция'],
    ...['с . л', 'с . лъжица', 'супена лъжица', 'лъжица', 'мерителна лъжица'],
    ...['ч . л', 'ч . лъжичка', 'чаена лъжичка', 'чаена лъжица', 'лъжичка', 'мерителна лъжичка'],
    ...['филия', 'филийка', 'резен', 'резенче', 'парче', 'парченце', 'консерва', 'кен', 'кенче'],
    ...['кутия', 'кутийка', 'бутилка', 'шише', 'купа', 'купичка', 'паница', 'паничка', 'чиния'],
    ...['шепа', 'пакет', 'пакетче', 'кофичка', 'блокче', 'скилидка'],
  ],
  // Short forms such as "гр" have no vowel.
  fullUnits: Object.keys(BULGARIAN_UNITS).filter((word) => /[аеиоуъюя]/.test(word)),
  fillableUnits: ['чаша', 'shot', 'кутия', 'bottle', 'bowl', 'plate', 'пакет', 'container'],
  bundles: [],
  ranges: ['до', 'или'],
  fixedNames: [
    ...['7 дни', 'седем дни', '3 в 1', 'три в едно', '2 в 1', 'две в едно'],
    ...['4 сирена', 'четири сирена', '4 сезона', 'четири сезона', 'филе елена'],
  ],
  descriptions: [
    ...adjectives('варен сварен печен изпечен опечен пържен изпържен задушен запечен'),
    ...adjectives('пушен готвен сготвен суров нарязан консервиран замразен обикновен'),
    ...['бял', 'бяла', 'бяло', 'бели', 'черен', 'черна', 'черно', 'черни'],
    ...['кафяв', 'кафява', 'кафяво', 'кафяви'],
    ...['на', 'скара', 'фурна', 'пара', 'тиган'],
  ],
  containers: ['чаша', 'кутия', 'пакет'],
  sizes: [],
};

type WordTable = readonly string[] | Readonly<Record<string, unknown>>;

/** Joins the words of two languages. No word is in both, because their letters differ. */
function joinWords(one: DescriptionWords, other: DescriptionWords): DescriptionWords {
  const others: Readonly<Record<string, WordTable>> = { ...other };
  const isList = (words: WordTable): words is readonly string[] => Array.isArray(words);
  const joined = Object.entries<WordTable>({ ...one }).map(([kind, words]) => {
    const more = others[kind];
    return [kind, isList(words) && isList(more) ? [...words, ...more] : { ...words, ...more }];
  });
  return Object.fromEntries(joined) as DescriptionWords;
}

/** The words of all languages, because a description can have several, such as "200g ориз". */
export const DESCRIPTION_WORDS: DescriptionWords = joinWords(ENGLISH, BULGARIAN);

/**
 * Lists the servings of our foods that a unit can mean.
 *
 * @param unit - The unit, also with a size, such as `large парче`.
 * @returns The unit itself, then the others with the most likely first, such as `large piece`.
 */
export function listServingUnits(unit: string): string[] {
  const words = unit.split(' ');
  const last = words[words.length - 1];
  const others = Object.hasOwn(SERVING_UNITS, last) ? SERVING_UNITS[last] : [];
  return [last, ...others].map((name) => [...words.slice(0, -1), name].join(' '));
}
