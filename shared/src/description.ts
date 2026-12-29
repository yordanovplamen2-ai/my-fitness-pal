import { isCyrillicWord, unmixLetters } from './bulgarian-words';
import { DESCRIPTION_WORDS, type DescribedUnit } from './description-words';

/** How long a description can be. */
export const MAX_DESCRIPTION_LENGTH = 500;

/** How many parts of a name separators can divide, as in "burrito with beans and beef". */
const MAX_JOINED = 4;

/** Limits the names to look up. A normal description has a few. */
const MAX_POSSIBLE_NAMES = 200;
const MAX_NAME_LENGTH = 100;

/** Far above every amount that can be logged. */
const MAX_VALUE = 1_000_000;

const FRACTION_SIGNS: Readonly<Record<string, number>> = {
  ...{ '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4 },
  ...{ '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 },
};

/** The first words of the units with several, so that the others are found quickly. */
const PHRASE_STARTS: ReadonlySet<string> = new Set(
  Object.keys(DESCRIPTION_WORDS.units).flatMap((unit) =>
    unit.includes(' ') ? unit.split(' ', 1) : [],
  ),
);
const FIXED_NAMES = DESCRIPTION_WORDS.fixedNames.map((name) => name.split(' '));

/** An amount as it was described. */
export interface DescribedAmount {
  /** The number, not rounded. It is `null` when it can mean several, such as "1,500" or "2-3". */
  readonly amount: number | null;
  readonly unit: DescribedUnit;
}

/** What a description says about one food. */
export interface DescribedPart {
  /** The words as they were typed. */
  readonly text: string;
  /** The food's name in it. It is empty when there is only an amount. */
  readonly name: string;
  /** `null` when none was given. */
  readonly amount: DescribedAmount | null;
}

interface Token {
  readonly kind: 'number' | 'word' | 'mark' | 'line';
  /** In lower case. */
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

/** An amount that was read. */
interface ReadAmount extends Read<DescribedAmount> {
  /** What a half of its unit is multiplied with. */
  readonly factor: number;
  readonly hasUnit: boolean;
}

/** A unit that was read, with how much of it the word is. */
interface ReadUnit extends Read<readonly [DescribedUnit, number]> {
  /** The word in the table. */
  readonly word: string;
}

/** An amount after a name. */
interface TrailingAmount {
  readonly name: string;
  readonly amount: DescribedAmount;
  /** Whether it is about each one, as in "бири по 500 мл". */
  readonly isEach: boolean;
}

interface Segment {
  readonly tokens: readonly Token[];
  /** Whether the next one can belong to the same name. A new line always starts another food. */
  readonly isJoinable: boolean;
}

/** Something that was read, with the index of the token after it. */
interface Read<T> {
  readonly value: T;
  readonly next: number;
}

/**
 * Lists the names in a description that decide how it is read, for example "mac and cheese" and
 * "3 bean salad". The caller finds out which of them are names of foods.
 *
 * @param text - The description.
 * @returns The names, or none when there is only one way to read it.
 */
export function listPossibleNames(text: string): string[] {
  const reader = new Reader(text);
  const segments = reader.split();
  const names = segments.flatMap((segment, start) => {
    const { whole, part } = reader.read(segment.tokens);
    const joined = listEnds(reader, segments, start).flatMap((end) => {
      const longer = reader.read(joinTokens(reader, segments, start, end));
      return [longer.whole, longer.part.name];
    });
    return part.amount && part.name ? [whole, part.name, ...joined] : joined;
  });
  return [...new Set(names)]
    .filter((name) => name && name.length <= MAX_NAME_LENGTH)
    .slice(0, MAX_POSSIBLE_NAMES);
}

/**
 * Reads the foods and amounts in a description.
 *
 * It splits the text on commas, new lines and words such as "and", but not within a number or a known
 * name. A known name also keeps its own number, as in "3 bean salad".
 *
 * @param text - What the user typed or dictated, in English, Bulgarian or both.
 * @param isKnownName - Tells which of the {@link listPossibleNames} are names of foods.
 * @returns The parts in their order. Every word is in one of them, apart from the separators.
 */
export function parseDescription(
  text: string,
  isKnownName: (name: string) => boolean = () => false,
): DescribedPart[] {
  const reader = new Reader(text);
  const segments = reader.split();
  const parts: DescribedPart[] = [];
  let startOfPrevious = 0;
  for (let start = 0; start < segments.length; start++) {
    const end = listEnds(reader, segments, start).find((last) => {
      const { whole, part } = reader.read(joinTokens(reader, segments, start, last));
      return isKnownName(whole) || isKnownName(part.name);
    });
    const { whole, part } = reader.read(joinTokens(reader, segments, start, end ?? start));
    const isWhole = part.amount && isKnownName(whole) && !isKnownName(part.name);
    const previous = parts.at(-1);
    if (end === undefined && previous?.amount === null) {
      // "Rice, 200 g".
      const amount = reader.readOnlyAmount(segments[start].tokens);
      if (amount) {
        const { text } = reader.read(joinTokens(reader, segments, startOfPrevious, start)).part;
        parts[parts.length - 1] = { ...previous, text, amount };
        continue;
      }
    }
    parts.push(isWhole ? { ...part, name: whole, amount: null } : part);
    startOfPrevious = start;
    start = end ?? start;
  }
  return parts;
}

/** Lists the last segments with which a name can go on, the longest name first. */
function listEnds(reader: Reader, segments: readonly Segment[], start: number): number[] {
  // In "rice, 200 g, egg", the amount does not belong to the egg.
  if (reader.readOnlyAmount(segments[start].tokens)) {
    return [];
  }
  const ends: number[] = [];
  for (let end = start; segments[end]?.isJoinable && ends.length < MAX_JOINED - 1; end++) {
    if (end + 1 < segments.length) {
      ends.unshift(end + 1);
    }
  }
  return ends;
}

/** Finds the tokens of neighbouring segments, with the separators between them. */
function joinTokens(
  { tokens }: Reader,
  segments: readonly Segment[],
  start: number,
  end: number,
): readonly Token[] {
  const first = segments[start].tokens[0];
  const last = segments[end].tokens[segments[end].tokens.length - 1];
  return tokens.slice(tokens.indexOf(first), tokens.indexOf(last) + 1);
}

/** Reads the tokens of one description. */
class Reader {
  private readonly source: string;
  private readonly words = DESCRIPTION_WORDS;
  readonly tokens: readonly Token[];

  constructor(text: string) {
    this.source = unmixLetters(text.normalize('NFC').replaceAll('⁄', '/'));
    this.tokens = leaveOutListNumbers(readTokens(this.source));
  }

  /** Divides the description at its separators. Segments without a word or number are left out. */
  split(): Segment[] {
    const { tokens } = this;
    const segments: Segment[] = [];
    let start = 0;
    const finish = (end: number, isJoinable: boolean) => {
      const own = tokens.slice(start, end);
      const previous = segments.at(-1);
      const isDescription =
        tokens[start - 1]?.text === ',' &&
        own.filter(isContent).every(({ text }) => this.words.descriptions.includes(text));
      if (previous && isDescription && own.some(isContent)) {
        // "Rice, cooked".
        const from = tokens.indexOf(previous.tokens[0]);
        segments[segments.length - 1] = { tokens: tokens.slice(from, end), isJoinable };
      } else if (own.some(isContent)) {
        segments.push({ tokens: own, isJoinable });
      } else if (!isJoinable && segments.length > 0) {
        segments.push({ ...(segments.pop() as Segment), isJoinable });
      }
    };
    for (let at = 0; at < tokens.length;) {
      const isHard = tokens[at].kind === 'line' || tokens[at].text === ';';
      const half = this.readExtraFraction(tokens, at);
      if (half && this.isEndOfFood(tokens, half.next)) {
        // "One egg and a half".
        at = half.next;
      } else if (isHard || (this.isSeparator(tokens, at) && !this.isFilling(tokens, start, at))) {
        finish(at, !isHard);
        start = ++at;
      } else {
        // The "and" in "two and a half" and "a cup and a half" is no separator.
        const read =
          this.readSumOfOneFood(tokens, start, at) ??
          this.readAmount(tokens, at) ??
          this.readUnitWithLink(tokens, at);
        const next = read?.next ?? this.readNumber(tokens, at)?.next ?? at + 1;
        at = this.isNextHalf(tokens, start, at, next) ? next - 2 : next;
      }
    }
    finish(tokens.length, false);
    return segments;
  }

  /**
   * Reads what is about one food.
   *
   * @param tokens - Its tokens.
   * @returns The part, and the whole text as a name.
   */
  read(tokens: readonly Token[]): { readonly whole: string; readonly part: DescribedPart } {
    const text = this.source.slice(tokens[0].start, tokens[tokens.length - 1].end);
    const whole = this.readName(tokens);
    const { name, amount } = this.readLeading(tokens) ??
      this.readTrailing(tokens) ??
      this.readOneAndHalf(tokens) ?? {
        name: this.readName(tokens.slice(this.skipFillers(tokens, 0))) || whole,
        amount: null,
      };
    return { whole, part: { text, name, amount } };
  }

  /**
   * Reads an amount that stands alone, as after the comma in "rice, 200 g".
   *
   * @param tokens - The tokens between two separators.
   * @returns The amount, or `null` when there is something else.
   */
  readOnlyAmount(tokens: readonly Token[]): DescribedAmount | null {
    const start = this.skipFillers(tokens, 0);
    const read = this.readTimes(tokens, start) ?? this.readSingularUnit(tokens, start);
    return read?.hasUnit && !tokens.slice(read.next).some(isContent) ? read.value : null;
  }

  /** Reads an amount before the name, as in "200 g of rice", "an egg" and "cup of rice". */
  private readLeading(tokens: readonly Token[]): Omit<DescribedPart, 'text'> | null {
    const start = this.skipFillers(tokens, 0);
    const read = this.readTimes(tokens, start) ?? this.readUnitWithLink(tokens, start);
    if (!read) {
      return null;
    }
    const { next } = read;
    const half = this.readLastFraction(tokens, next);
    const amount = half ? addHalf(read, half.value) : read.value;
    const hasFilling = this.isFilling(tokens, start, next);
    const foodStart = this.skipFillers(tokens, hasFilling ? next + 1 : next);
    const rest = tokens.slice(foodStart, half?.start);
    const inside = hasFilling && rest.length > 0 ? this.readLeading(rest) : null;
    if (inside?.amount) {
      // "Чаша с 200 мл мляко" and "чиния с две яйца".
      return { ...inside, amount: multiply(amount, inside.amount) };
    }
    if (!hasFilling && isOneOf(rest.at(0), this.words.fillings)) {
      // In "филия със семена", nothing but the unit can be the food.
      return { name: this.readName(tokens.slice(next - 1)), amount: { ...amount, unit: null } };
    }
    if (!rest.some(isContent)) {
      // "2 slices" has no unit then, but "200 g" no name.
      const isFood =
        amount.unit !== null && !isMeasure(amount.unit) && !this.words.sizes.includes(amount.unit);
      // Without the half in "две филии и половина".
      const hasHalf = find(this.words.extraFractions, tokens[next - 1].text) !== undefined;
      const food = hasHalf ? tokens.slice(next - 3, next - 2) : tokens.slice(next - 1);
      return isFood
        ? { name: this.readName(food), amount: { ...amount, unit: null } }
        : { name: '', amount };
    }
    const trailing = this.readTrailing(rest);
    if (trailing?.isEach && !isMeasure(amount.unit) && isMeasure(trailing.amount.unit)) {
      // "2 бири по 500 мл".
      return { name: trailing.name, amount: multiply(amount, trailing.amount) };
    }
    const hasTimes = isTimes(rest.at(-2));
    if (trailing && isMeasure(amount.unit) && hasTimes) {
      // "100 g yoghurt x2".
      return { ...trailing, amount: multiply(trailing.amount, amount) };
    }
    if (trailing && !isMeasure(amount.unit) && isMeasure(trailing.amount.unit)) {
      // "2 yoghurts 150 g" can be 150 g or 300 g.
      const isOne = amount.amount === 1;
      return isOne ? trailing : { ...trailing, amount: { ...trailing.amount, amount: null } };
    }
    return { name: this.readName(rest), amount };
  }

  /** Reads an amount after the name, as in "rice 200 g" and "eggs x2". */
  private readTrailing(tokens: readonly Token[]): TrailingAmount | null {
    for (let at = 1; at < tokens.length; at++) {
      const isEach = isOneOf(tokens[at], this.words.each);
      const start = isEach || isTimes(tokens[at]) ? at + 1 : at;
      const [before, first] = [tokens[start - 1], tokens[start]];
      const isPartOfName = before.kind === 'mark' && isGlued(before, first) && before.text !== '(';
      const read =
        !first ||
        // "Coke zero 330 ml".
        find(this.words.numbers, first.text) === 0 ||
        this.words.articles.includes(first.text) ||
        (isPartOfName && !isTimes(before) && isGlued(tokens[start - 2], before))
          ? null
          : (this.readTimes(tokens, start) ?? this.readSingularUnit(tokens, start));
      const end = read && isEach ? this.skipEachEnd(tokens, read.next) : read?.next;
      if (
        read &&
        !tokens.slice(end).some(isContent) &&
        tokens.slice(0, at).some(isContent) &&
        (first.kind === 'number' || read.hasUnit)
      ) {
        return { name: this.readName(tokens.slice(0, at)), amount: read.value, isEach };
      }
    }
    return null;
  }

  /** Reads "банан и половина", which is one and a half. */
  private readOneAndHalf(tokens: readonly Token[]): Omit<DescribedPart, 'text'> | null {
    const start = this.skipFillers(tokens, 0);
    const half = this.readLastFraction(tokens, start);
    // Not "egg and a half".
    return half && tokens.length - half.start === 2
      ? {
          name: this.readName(tokens.slice(start, half.start)),
          amount: { amount: 1 + half.value, unit: null },
        }
      : null;
  }

  /** Reads an amount that can have several numbers, as in "2 x 100 g" and "1 cup (200 g)". */
  private readTimes(tokens: readonly Token[], start: number): ReadAmount | null {
    const first = this.readSum(tokens, start) ?? this.readAmount(tokens, start);
    if (!first) {
      return null;
    }
    let read = first;
    const each = isOneOf(tokens.at(first.next), this.words.each)
      ? this.readAmount(tokens, first.next + 1)
      : null;
    const isCount = first.value.unit === null;
    if (each && (isCount || (isMeasure(each.value.unit) && !isMeasure(first.value.unit)))) {
      // "2 пъти по две яйца" and "2 филии по 30 г".
      const next = this.skipEachEnd(tokens, each.next);
      return { ...each, value: multiply(first.value, each.value), next };
    }
    const second = this.readAmount(
      tokens,
      isTimes(tokens.at(first.next)) ? first.next + 1 : first.next,
    );
    if (second?.hasUnit && first.value.unit === null && !first.hasUnit) {
      // "Two fifty g" can be 250 g.
      const isSpoken =
        [tokens[start], tokens[first.next]].every(({ kind }) => kind === 'word') &&
        !this.words.articles.includes(tokens[start].text);
      const total = isSpoken
        ? { ...second.value, amount: null }
        : multiply(first.value, second.value);
      read = { ...second, value: total };
    } else if (second && !second.hasUnit && first.hasUnit && isTimes(tokens.at(first.next))) {
      read = { ...first, value: multiply(second.value, first.value), next: second.next };
    }
    const inner =
      tokens.at(read.next)?.text === '(' ? this.readAmount(tokens, read.next + 1) : null;
    if (!inner?.hasUnit || tokens.at(inner.next)?.text !== ')') {
      return read;
    }
    const next = this.skipLink(tokens, inner.next + 1);
    if (isMeasure(read.value.unit) || !isMeasure(inner.value.unit)) {
      return { ...read, next };
    }
    // In "2 slices (80 g)", it can be each of them or both.
    const isOne = read.value.amount === 1;
    return { ...inner, value: isOne ? inner.value : { ...inner.value, amount: null }, next };
  }

  /** Reads a sum in {@link split}, but not in "домати 1 кг и 200 г сирене", where it is two foods. */
  private readSumOfOneFood(tokens: readonly Token[], start: number, at: number): ReadAmount | null {
    const sum = this.readSum(tokens, at);
    const isAlone =
      sum && (at === this.skipFillers(tokens, start) || this.isEndOfFood(tokens, sum.next));
    return isAlone ? sum : null;
  }

  /** Reads a large unit and a smaller one, as in "килограм и двеста грама". */
  private readSum(tokens: readonly Token[], start: number): ReadAmount | null {
    const unit = this.readUnit(tokens, start);
    const isSingular = unit && this.words.singularUnits.includes(unit.word);
    const large = isSingular
      ? { ...unit, value: { amount: unit.value[1], unit: unit.value[0] }, factor: unit.value[1] }
      : this.readAmount(tokens, start);
    // English keeps "a kilo and 200 g" apart.
    if (
      !large ||
      !isMeasure(large.value.unit) ||
      !isOneOf(tokens.at(large.next), this.words.sumWords)
    ) {
      return null;
    }
    const small = this.readAmount(tokens, large.next + 1);
    return small &&
      small.value.unit === large.value.unit &&
      small.factor < large.factor &&
      small.value.amount !== null &&
      large.value.amount !== null
      ? {
          ...small,
          value: { ...small.value, amount: large.value.amount + small.value.amount },
        }
      : null;
  }

  /** Reads a number with its unit and a word such as "of". */
  private readAmount(tokens: readonly Token[], start: number): ReadAmount | null {
    const number = this.readNumber(tokens, start);
    if (!number) {
      return null;
    }
    const last = tokens[number.next - 1];
    // "A couple of slices".
    const afterLink = this.skipLink(tokens, number.next);
    const isLinked =
      find(this.words.multipliers, last.text) !== undefined && this.readUnit(tokens, afterLink);
    let next = isLinked ? afterLink : number.next;
    const after = tokens.at(next);
    const unit = this.readUnit(tokens, next);
    const isTimesSign = isTimes(after) && next + 1 < tokens.length;
    // "2% milk", "7up" and '12" pizza' are names.
    const isName = last.kind === 'number' && after?.kind === 'word' && isGlued(last, after);
    if (['%', '"', '”', '″'].includes(after?.text ?? '') || (isName && !unit && !isTimesSign)) {
      return null;
    }
    const pack = after?.text === '-' ? next + 1 : next;
    if (number.value !== null && number.value > 1 && isOneOf(tokens.at(pack), this.words.bundles)) {
      const amount = { amount: null, unit: null };
      return { value: amount, factor: 1, next: this.skipLink(tokens, pack + 1), hasUnit: true };
    }
    if (isTimesSign) {
      next++;
    }
    const measured = isTimesSign ? this.readUnit(tokens, next) : unit;
    const [name, factor] = measured?.value ?? [null, 1];
    // Nobody means half a gram.
    const half =
      measured && !(isMeasure(name) && factor === 1)
        ? this.readExtraFraction(tokens, measured.next, true)
        : null;
    const amount =
      number.value === null
        ? null
        : Math.min((number.value + (half?.value ?? 0)) * factor, MAX_VALUE);
    const end = half?.next ?? measured?.next ?? next;
    // "330 ml can of cola" and "330 ml can cola".
    const container = isMeasure(name)
      ? (this.readUnitWithLink(tokens, end) ?? this.readContainer(tokens, end))
      : null;
    return {
      value: { amount, unit: name },
      factor,
      next: container?.next ?? this.skipLink(tokens, end),
      hasUnit: !!measured,
    };
  }

  /**
   * Reads one unit without a number, as in "slice of bread" and "cup and a half of milk". Bulgarian
   * needs no word such as "of", as in "филия хляб".
   */
  private readUnitWithLink(tokens: readonly Token[], start: number): ReadAmount | null {
    const unit = this.readUnit(tokens, start);
    if (!unit) {
      return null;
    }
    const half = this.readExtraFraction(tokens, unit.next, true);
    const end = half?.next ?? unit.next;
    const next = this.skipLink(tokens, end);
    const isFilled =
      isOneOf(tokens.at(next), this.words.fillings) && this.isFillable(unit.value[0]);
    const isOne =
      this.words.singularUnits.includes(unit.word) &&
      (half !== null || isFilled || !this.isEndOfFood(tokens, next));
    if (next === end && !isOne) {
      return null;
    }
    const [name, factor] = unit.value;
    const amount = factor * (1 + (half?.value ?? 0));
    return { value: { amount, unit: name }, factor, next, hasUnit: true };
  }

  /** Reads "чаша и половина" after a food. Without the half, "филия" could be a food itself. */
  private readSingularUnit(tokens: readonly Token[], start: number): ReadAmount | null {
    const word = this.readUnit(tokens, start)?.word;
    return word !== undefined && this.words.singularUnits.includes(word)
      ? this.readUnitWithLink(tokens, start)
      : null;
  }

  private readContainer(tokens: readonly Token[], at: number) {
    const unit = this.readUnit(tokens, at);
    return unit?.value[0] && this.words.containers.includes(unit.value[0]) ? unit : null;
  }

  /**
   * Reads "and a half" and "и половина", which add to the amount before them.
   *
   * @param tokens - The tokens.
   * @param at - Where it starts.
   * @param isAfterUnit - Whether a unit is before it. In "чаша и половина мляко" the half then belongs
   *   to the cup, but in "филия и половин авокадо" to the avocado.
   */
  private readExtraFraction(
    tokens: readonly Token[],
    at: number,
    isAfterUnit = false,
  ): Read<number> | null {
    const { ands, articles, extraFractions, fractions, unitFractions } = this.words;
    const [and, second, third] = tokens.slice(at, at + 3).map(({ text }) => text);
    if (!ands.includes(and)) {
      return null;
    }
    const withArticle = articles.includes(second) ? find(fractions, third) : undefined;
    if (withArticle !== undefined) {
      return { value: withArticle, next: at + 3 };
    }
    const value = find(extraFractions, second);
    const next = at + 2;
    const isEnd = this.isEndOfFood(tokens, next);
    return value !== undefined && (isEnd || (isAfterUnit && unitFractions.includes(second)))
      ? { value, next }
      : null;
  }

  /** Reads an extra fraction at the very end, as in "two eggs and a half". */
  private readLastFraction(
    tokens: readonly Token[],
    from: number,
  ): { readonly value: number; readonly start: number } | null {
    for (const start of [tokens.length - 3, tokens.length - 2]) {
      const half = start > from ? this.readExtraFraction(tokens, start) : null;
      if (half?.next === tokens.length) {
        return { value: half.value, start };
      }
    }
    return null;
  }

  private isEndOfFood(tokens: readonly Token[], at: number): boolean {
    return !isContent(tokens.at(at)) || this.isSeparator(tokens, at);
  }

  /**
   * Checks for a half that belongs to the next food, as in "хляб 2 филии и половина домат", because
   * the amount before it already has a food.
   */
  private isNextHalf(tokens: readonly Token[], start: number, at: number, end: number): boolean {
    return (
      at !== this.skipFillers(tokens, start) &&
      end - 2 > at &&
      isOneOf(tokens[end - 2], this.words.ands) &&
      find(this.words.extraFractions, tokens[end - 1].text) !== undefined &&
      !this.isEndOfFood(tokens, end)
    );
  }

  private isFillable(unit: DescribedUnit): boolean {
    return unit !== null && this.words.fillableUnits.includes(unit);
  }

  /** Checks for the "с" in "чаша с мляко", which has no food before it. */
  private isFilling(tokens: readonly Token[], start: number, at: number): boolean {
    if (!isOneOf(tokens.at(at), this.words.fillings)) {
      return false;
    }
    const first = this.skipFillers(tokens, start);
    const read = this.readAmount(tokens, first) ?? this.readUnitWithLink(tokens, first);
    return read?.next === at && this.isFillable(read.value.unit);
  }

  /** Finds the longest word for a unit, which can have several parts, such as "супена лъжица". */
  private findUnit(tokens: readonly Token[], at: number) {
    for (const size of PHRASE_STARTS.has(tokens.at(at)?.text ?? '') ? [3, 2, 1] : [1]) {
      const parts = tokens.slice(at, at + size);
      const word = parts.map(({ text }) => text).join(' ');
      const value = parts.length === size ? find(this.words.units, word) : undefined;
      if (value) {
        return { word, value, next: at + size };
      }
    }
    return null;
  }

  private readUnit(tokens: readonly Token[], at: number): ReadUnit | null {
    const { fullUnits, sizes } = this.words;
    const unit = this.findUnit(tokens, at);
    if (!unit || this.isFixedName(tokens, at)) {
      return null;
    }
    const [size] = unit.value;
    const sized = size && sizes.includes(size) ? this.findUnit(tokens, unit.next) : null;
    const after = sized?.value[0];
    if (sized && after === null && fullUnits.includes(sized.word)) {
      // A size says nothing about a portion that has no weight.
      return sized;
    }
    if (sized && after && !['g', 'ml', ...sizes].includes(after)) {
      return { ...sized, value: [`${size} ${after}`, 1] };
    }
    const isAbbreviated = tokens.at(unit.next)?.text === '.' && !fullUnits.includes(unit.word);
    return isAbbreviated ? { ...unit, next: unit.next + 1 } : unit;
  }

  /** Reads a number in digits or words. Its value is `null` when it can mean several. */
  private readNumber(tokens: readonly Token[], start: number): Read<number | null> | null {
    const number = this.readOneNumber(tokens, start);
    if (!number) {
      return null;
    }
    const { next } = number;
    const [last, sign, after] = [tokens[next - 1], tokens.at(next), tokens.at(next + 1)];
    const isDash = sign?.text === '-' || sign?.text === '–';
    if (sign && (isDash || this.words.ranges.includes(sign.text))) {
      const other = this.readOneNumber(tokens, next + 1, false);
      if (other) {
        // "2 to 3".
        return { value: null, next: other.next };
      }
    }
    // "3-egg omelette" and "half-fat milk", but not "200-g" and "6-pack".
    const isName = isDash && isGlued(last, sign) && isGlued(sign, after) && after?.kind === 'word';
    return isName && !this.readUnit(tokens, next + 1) ? null : number;
  }

  /** Checks for any word of a name such as "7 up" and "3 в 1", in which nothing is an amount. */
  private isFixedName(tokens: readonly Token[], at: number): boolean {
    return FIXED_NAMES.some((words) =>
      words.some(
        (own, before) =>
          own === tokens.at(at)?.text &&
          words.every((word, index) => tokens[at - before + index]?.text === word),
      ),
    );
  }

  private readOneNumber(
    tokens: readonly Token[],
    start: number,
    allowArticle = true,
  ): Read<number | null> | null {
    const { articles, multipliers, separators } = this.words;
    const isArticle = (at: number) => articles.includes(tokens.at(at)?.text ?? '');
    if (this.isFixedName(tokens, start)) {
      return null;
    }
    if (allowArticle && isArticle(start)) {
      return this.readOneNumber(tokens, start + 1, false) ?? { value: 1, next: start + 1 };
    }
    const fraction = this.readFraction(tokens, start);
    if (fraction) {
      return this.finishFraction(tokens, fraction);
    }
    const whole = this.readWhole(tokens, start);
    if (!whole) {
      return null;
    }
    const hasSeparator = ['&', ...separators].includes(tokens.at(whole.next)?.text ?? '');
    const afterSeparator = whole.next + (hasSeparator ? 1 : 0);
    const at = hasSeparator && isArticle(afterSeparator) ? afterSeparator + 1 : afterSeparator;
    const rest =
      this.readFraction(tokens, at) ?? (hasSeparator ? this.readFractions(tokens, at) : null);
    if (!rest || whole.value === null || rest.value === null || !Number.isInteger(whole.value)) {
      return whole;
    }
    // "three quarters", but "one and a half" and "1 1/2".
    if (tokens[at].kind === 'word' && !hasSeparator) {
      return this.finishFraction(tokens, { value: whole.value * rest.value, next: rest.next });
    }
    // "A dozen and a half" and "one and a half dozen".
    const scale = find(multipliers, tokens[whole.next - 1].text) ?? 1;
    const value = whole.value + rest.value * scale;
    const multiplier = find(multipliers, tokens.at(rest.next)?.text);
    return multiplier === undefined
      ? { value, next: rest.next }
      : { value: value * multiplier, next: rest.next + 1 };
  }

  /** Reads several fractions, as in the end of "three and three quarters". */
  private readFractions(tokens: readonly Token[], at: number): Read<number | null> | null {
    const count = this.readWhole(tokens, at);
    const fraction = count && this.readFraction(tokens, count.next);
    return fraction && fraction.value !== null && count.value !== null
      ? { value: count.value * fraction.value, next: fraction.next }
      : null;
  }

  private readFraction(tokens: readonly Token[], at: number): Read<number | null> | null {
    const token = tokens.at(at);
    const value =
      find(this.words.fractions, token?.text) ??
      (token?.kind === 'number' && /^\D$|\//.test(token.text) ? readDigits(token.text) : undefined);
    return value === undefined ? null : { value, next: at + 1 };
  }

  /** Goes on after a fraction, as in "half a cup", "half of the" and "half a dozen". */
  private finishFraction(
    tokens: readonly Token[],
    { value, next }: Read<number | null>,
  ): Read<number | null> {
    const afterLink = this.skipLink(tokens, next);
    const isArticle = this.words.articles.includes(tokens.at(afterLink)?.text ?? '');
    const after = isArticle ? afterLink + 1 : afterLink;
    const multiplier = find(this.words.multipliers, tokens.at(after)?.text);
    return multiplier !== undefined && value !== null
      ? { value: value * multiplier, next: after + 1 }
      : { value, next: after };
  }

  /** Reads a number without a fraction, such as "200", "1.5", "2 dozen" and "a hundred and fifty". */
  private readWhole(tokens: readonly Token[], start: number): Read<number | null> | null {
    const { multipliers, numbers, separators } = this.words;
    const first = tokens.at(start);
    if (first?.kind === 'number') {
      const after = tokens.at(start + 1);
      if (
        /^[1-9]\d{0,2}$/.test(first.text) &&
        after?.kind === 'number' &&
        /^\d{3}$/.test(after.text)
      ) {
        // "2 500 g" can be 2500 g.
        return { value: null, next: start + 2 };
      }
      const value = readDigits(first.text);
      const multiplier = find(multipliers, after?.text);
      return multiplier !== undefined && value !== null
        ? { value: value * multiplier, next: start + 2 }
        : { value, next: start + 1 };
    }
    let [thousands, rest, next] = [0, 0, start];
    for (;;) {
      const text = tokens.at(next)?.text ?? '';
      const multiplier = find(multipliers, text);
      if (multiplier !== undefined) {
        const value = (next === start ? 1 : rest) * multiplier;
        [thousands, rest] = multiplier > 100 ? [thousands + value, 0] : [thousands, value];
        next++;
        continue;
      }
      // "twenty-five" and "a hundred and fifty".
      const isJoined = next > start && (text === '-' || separators.includes(text));
      const at = isJoined ? next + 1 : next;
      const number = find(numbers, tokens.at(at)?.text);
      if (number === undefined || (next > start && !canAdd(thousands + rest, number))) {
        break;
      }
      rest += number;
      next = at + 1;
    }
    return next === start ? null : { value: thousands + rest, next };
  }

  private isSeparator(tokens: readonly Token[], at: number): boolean {
    const { text } = tokens[at];
    if (this.words.fillings.includes(text)) {
      // Not in "с.л." and "мляко с 2% масленост", but in "кафе с 2% мляко".
      const after = tokens.at(at + 3);
      const isPercentage =
        tokens.at(at + 2)?.text === '%' &&
        (after?.kind === 'number' ||
          this.isEndOfFood(tokens, at + 3) ||
          isOneOf(after, this.words.percentWords));
      return !this.findUnit(tokens, at) && !isPercentage;
    }
    if (text === '&') {
      // Not in "M&M's".
      return !(isGlued(tokens.at(at - 1), tokens[at]) && isGlued(tokens[at], tokens.at(at + 1)));
    }
    if (text === '.') {
      const [before, after] = [tokens.at(at - 1), tokens.at(at + 1)];
      // The end of a sentence, and not of "tbsp." or "St.".
      const isUnit = !!before && !!find(this.words.units, before.text);
      const isShort =
        !before ||
        before.text.length < 3 ||
        (isUnit && !this.words.fullUnits.includes(before.text));
      const isWord = before?.kind === 'word' && !this.words.fillers.includes(before.text);
      return isWord && !isShort && isContent(after) && !isGlued(tokens[at], after);
    }
    return text === ',' || this.words.separators.includes(text);
  }

  private skipEachEnd(tokens: readonly Token[], at: number): number {
    return isOneOf(tokens.at(at), this.words.eachEnds) ? at + 1 : at;
  }

  private skipLink(tokens: readonly Token[], at: number): number {
    return this.words.links.includes(tokens.at(at)?.text ?? '') ? at + 1 : at;
  }

  private skipFillers(tokens: readonly Token[], start: number): number {
    let at = start;
    while (
      at < tokens.length &&
      (tokens[at].kind === 'mark' ||
        (this.words.fillers.includes(tokens[at].text) &&
          // "Малко ориз", but not "малко парче".
          !(this.findUnit(tokens, at) && this.findUnit(tokens, at + 1))))
    ) {
      at++;
    }
    return at;
  }

  /** Writes a name, without the marks around it. */
  private readName(tokens: readonly Token[]): string {
    if (tokens.length === 0) {
      return '';
    }
    const text = this.source.slice(tokens[0].start, tokens[tokens.length - 1].end);
    const isCyrillic = isCyrillicWord(text);
    const and = this.words.ands.find((word) => isCyrillicWord(word) === isCyrillic);
    return text
      .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
      .replace(/\s+&\s+/g, ` ${and} `)
      .replace(/\s+/g, ' ');
  }
}

function readTokens(source: string): Token[] {
  const pattern =
    /(?<line>[\r\n])|(?<number>\d+(?:[.,]\d+)*(?: ?\/ ?\d+)?|(?<![\p{L}\p{N}])\.\d+|[½⅓⅔¼¾⅛⅜⅝⅞])|(?<mark>[x×х](?=\d))|(?<word>\p{L}[\p{L}\p{M}\p{N}]*(?:['’]\p{L}+)*)|\S/giu;
  return [...source.matchAll(pattern)].map(
    ({ 0: text, index, groups: { line, number, word } = {} }) => ({
      kind: line ? 'line' : number ? 'number' : word ? 'word' : 'mark',
      text: text.toLowerCase(),
      start: index,
      end: index + text.length,
    }),
  );
}

/** Leaves out the numbers of a list, as in "1. Eggs" and "2) Toast" on two lines. */
function leaveOutListNumbers(tokens: readonly Token[]): readonly Token[] {
  const isListNumber = (at: number) => {
    const [before, number, mark, after] = [tokens[at - 1], ...tokens.slice(at, at + 3)];
    return (
      (at === 0 || before?.kind === 'line') &&
      /^\d{1,2}$/.test(number?.text ?? '') &&
      ['.', ')'].includes(mark?.text ?? '') &&
      isGlued(number, mark) &&
      isContent(after) &&
      !isGlued(mark, after)
    );
  };
  return tokens.filter((_, at) => !isListNumber(at) && !(at > 0 && isListNumber(at - 1)));
}

/**
 * Reads digits or a fraction.
 *
 * @param text - A number or a sign such as "½".
 * @returns The number. In "1,500" the comma can be a decimal one or not, so it is `null`.
 */
export function readDigits(text: string): number | null {
  const sign = find(FRACTION_SIGNS, text);
  if (sign !== undefined) {
    return sign;
  }
  const [, top, bottom] = /^(\d+) ?\/ ?(\d+)$/.exec(text) ?? [];
  if (bottom !== undefined) {
    return Number(bottom) === 0 ? null : Math.min(Number(top), MAX_VALUE) / Number(bottom);
  }
  const [, whole, decimals = ''] = /^(\d*)(?:[.,](\d+))?$/.exec(text) ?? [];
  if (!`${whole ?? ''}${decimals}` || (decimals.length === 3 && Number(whole) > 0)) {
    return null;
  }
  return Math.min(Number(`${whole}.${decimals}`), MAX_VALUE);
}

/** Checks that a number goes on, as in "twenty five" but not in "five twenty". */
function canAdd(total: number, number: number): boolean {
  return total > 0 && number > 0 && total % 10 ** String(number).length === 0;
}

/** Finds a word in a table, but not what every object has, such as "constructor". */
function find<T>(table: Readonly<Record<string, T>>, word: string | undefined): T | undefined {
  return word !== undefined && Object.hasOwn(table, word) ? table[word] : undefined;
}

function isContent(token: Token | undefined): boolean {
  return token?.kind === 'word' || token?.kind === 'number';
}

function isOneOf(token: Token | undefined, words: readonly string[]): boolean {
  return token !== undefined && words.includes(token.text);
}

function isMeasure(unit: DescribedUnit): boolean {
  return unit === 'g' || unit === 'ml';
}

/** Adds a part of the unit. It is not clear in "200 g rice and a half". */
function addHalf({ value: { amount, unit }, factor }: ReadAmount, half: number): DescribedAmount {
  const isClear = amount !== null && !(isMeasure(unit) && factor === 1);
  return { amount: isClear ? Math.min(amount + half * factor, MAX_VALUE) : null, unit };
}

function multiply(times: DescribedAmount, { amount, unit }: DescribedAmount): DescribedAmount {
  const isClear = times.amount !== null && amount !== null;
  return { amount: isClear ? Math.min(times.amount * amount, MAX_VALUE) : null, unit };
}

function isTimes(token: Token | undefined): boolean {
  // The last one is Cyrillic.
  return ['x', '×', 'х'].includes(token?.text ?? '');
}

function isGlued(before: Token | undefined, after: Token | undefined): boolean {
  return !!before && !!after && before.end === after.start;
}
