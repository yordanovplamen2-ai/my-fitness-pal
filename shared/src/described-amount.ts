import { amountDecimals } from './amount';
import { type DescribedAmount, readDigits } from './description';
import { DESCRIPTION_WORDS, listServingUnits } from './description-words';
import type { WeighedAmount } from './entry';
import type { Serving } from './food';
import { roundTo } from './nutrition';

/** Millilitres in the units of volume, as in USDA's data. */
const VOLUMES: Readonly<Record<string, number>> = { ml: 1, tsp: 5, tbsp: 15, cup: 240 };

/** The units of volume. The weight in one of them can come from another one. */
export const VOLUME_UNITS: readonly string[] = Object.keys(VOLUMES);

/** The unit for each word in the names of servings, without dots. */
const SERVING_WORDS: ReadonlyMap<string, string> = new Map(
  Object.entries(DESCRIPTION_WORDS.units).flatMap(([word, [unit, factor]]) =>
    unit && factor === 1 ? [[word.replaceAll(' . ', ' '), unit]] : [],
  ),
);

/** The words for a half in the names of servings. */
const HALVES: readonly string[] = ['half', 'половин', 'половинка'];

/** What is taken when nothing is known. */
const DEFAULT_GRAMS = 100;

/**
 * What was assumed about an amount, which the user has to see:
 *
 * - `lastAmount`: none was given, so it is the user's last one.
 * - `noAmount`: none was given or logged before, so it is 100 g.
 * - `unclear`: it can mean several numbers.
 * - `noServings`: the food has no servings, so each one is 100 g.
 * - `otherServing`: the food has no such serving, so its first one is counted.
 * - `partServing`: the food's first serving is only a part of it or several, such as "half medium".
 * - `fromVolume`: the weight comes from another serving of the food, which is `basis`.
 * - `asWater`: the food has no weight for a volume, so 1 ml is 1 g.
 */
export type Assumption =
  | 'lastAmount'
  | 'noAmount'
  | 'unclear'
  | 'noServings'
  | 'otherServing'
  | 'fromVolume'
  | 'asWater'
  | 'partServing';

/** A described amount in the units of a food. It is not checked, so it can be out of range. */
export interface DraftAmount {
  /** `null` when it is unclear. */
  readonly amount: number | null;
  /** The name of one of the food's servings, or `null` for grams. */
  readonly serving: string | null;
  readonly assumption: Assumption | null;
  readonly basis?: Serving;
}

/**
 * Finds the amount of a food that a description means.
 *
 * @param described - The amount in the description, or `null` when it has none.
 * @param servings - The food's servings.
 * @param last - The amount that the user logged last, which the food can be logged with now.
 * @returns The amount, with what was assumed for it.
 */
export function fitAmount(
  described: DescribedAmount | null,
  servings: readonly Serving[],
  last: WeighedAmount | null = null,
): DraftAmount {
  if (!described) {
    return last
      ? { amount: last.amount, serving: last.serving, assumption: 'lastAmount' }
      : { amount: DEFAULT_GRAMS, serving: null, assumption: 'noAmount' };
  }
  const { amount, unit } = described;
  const count = (
    { name, grams }: { readonly name: string | null; readonly grams: number },
    assumption: Assumption | null,
    basis?: Serving,
  ): DraftAmount =>
    amount === null
      ? { amount, serving: name, assumption: 'unclear' }
      : {
          amount: roundTo(amount * (name === null ? grams : 1), amountDecimals(name)),
          serving: name,
          assumption,
          ...(basis && { basis }),
        };
  const inGrams = (grams: number, assumption: Assumption | null, basis?: Serving) =>
    count({ name: null, grams }, assumption, basis);
  if (unit === 'g') {
    return inGrams(1, null);
  }
  const units = unit === null ? [] : listServingUnits(unit);
  const own = unit === null ? servings.at(0) : findFirstServing(units, servings);
  if (own) {
    const isPart = (readCount(listUnits(own.name)[0]) ?? 1) !== 1;
    return count(own, unit === null && isPart ? 'partServing' : null);
  }
  const volume = units.map(readVolume).find((known) => known !== undefined);
  if (volume !== undefined) {
    const basis = findVolumeServing(servings);
    return basis
      ? inGrams((volume * basis.serving.grams) / basis.volume, 'fromVolume', basis.serving)
      : inGrams(volume, 'asWater');
  }
  // "Slice" for "large slice".
  const withoutSize = findFirstServing(
    units.flatMap((name) => name.split(' ').slice(1)),
    servings,
  );
  const first = withoutSize ?? servings.at(0);
  return first ? count(first, 'otherServing') : inGrams(DEFAULT_GRAMS, 'noServings');
}

/** Finds the serving for the first unit that has one. */
function findFirstServing(
  units: readonly string[],
  servings: readonly Serving[],
): Serving | undefined {
  return units.map((unit) => findServing(unit, servings)).find((serving) => serving !== undefined);
}

/** Finds the serving for a unit: "cup" itself, then "cup, sliced", then "small cup". */
function findServing(unit: string, servings: readonly Serving[]): Serving | undefined {
  const wanted = unit.split(' ');
  const named = servings.map((serving) => ({ serving, words: listUnits(serving.name) }));
  const startsWithUnit = (words: readonly string[]) =>
    wanted.every((word, index) => words[index] === word);
  return (
    named.find(({ words }) => words.length === wanted.length && startsWithUnit(words)) ??
    named.find(({ words }) => startsWithUnit(words)) ??
    // Not "2 slices", "half cup" or "glass (250 ml)", which are other amounts.
    named.find(({ words }) =>
      wanted.every(
        (word) => words.includes(word) && (readCount(words[words.indexOf(word) - 1]) ?? 1) === 1,
      ),
    )
  )?.serving;
}

/** Finds the serving that says best how much a volume of the food weighs. */
function findVolumeServing(servings: readonly Serving[]) {
  const known = servings.flatMap((serving) => {
    const volume = readVolume(serving.name);
    return volume === undefined ? [] : { serving, volume, isPlain: !serving.name.includes(',') };
  });
  // Large ones have the smallest rounding errors. "cup, sliced" says less about other volumes.
  return known.sort(
    (one, other) => Number(other.isPlain) - Number(one.isPlain) || other.volume - one.volume,
  )[0];
}

/** Reads the millilitres in the name of a serving, such as "cup", "half cup" and "shot (50 ml)". */
function readVolume(name: string): number | undefined {
  const words = listUnits(name);
  for (const [index, word] of words.entries()) {
    const count = readCount(words[index - 1]);
    if (Object.hasOwn(VOLUMES, word) && (index === 0 || count !== null)) {
      // "1 1/2 cups".
      const whole = count !== null && count < 1 ? Number(words.at(Math.max(index - 2, 0))) || 0 : 0;
      return (whole + (count ?? 1)) * VOLUMES[word];
    }
  }
  return undefined;
}

/** Reads the number before a unit in the name of a serving, or `null` when the word is none. */
function readCount(word: string | undefined): number | null {
  const count = word === undefined ? null : HALVES.includes(word) ? 1 / 2 : readDigits(word);
  return count !== null && count > 0 ? count : null;
}

/** Splits the name of a serving into words. Those for units are written as in the generic foods. */
function listUnits(name: string): string[] {
  const words = name.toLowerCase().match(/\d+(?:[.,/]\d+)?|[½⅓⅔¼¾⅛⅜⅝⅞]|\p{L}+/gu) ?? [];
  const units: string[] = [];
  for (let at = 0; at < words.length;) {
    // "Супена лъжица" and "с.л." are one unit.
    const two = SERVING_WORDS.get(words.slice(at, at + 2).join(' '));
    units.push(two ?? SERVING_WORDS.get(words[at]) ?? words[at]);
    at += two && at + 1 < words.length ? 2 : 1;
  }
  return units;
}
