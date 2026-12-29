/** What is wrong with a barcode that was typed. */
export type BarcodeProblem =
  /** Not a number with as many digits as a barcode on food has. */
  | 'length'
  /** The last digit does not fit the others. */
  | 'checkDigit';

/** The result of {@link parseBarcode}. */
export type ParsedBarcode =
  | { readonly barcode: string; readonly problem: null }
  | { readonly barcode: null; readonly problem: BarcodeProblem };

/**
 * Reads the digits of a barcode, in the one form in which we store it.
 *
 * EAN-13 and EAN-8 stay as they are. UPC-A gets a leading 0, which makes it an EAN-13. UPC-E is a
 * short way to print some UPC-A, and becomes that one. It has 8 digits, as EAN-8 does, but starts
 * with 0.
 *
 * Only shops use an EAN-8 that starts with 0. It gets five more, so that it can't be taken for a
 * UPC-E. Someone who types only its 8 digits can still get the UPC-E.
 *
 * @param text - What was typed or scanned. Spaces and hyphens are ignored.
 * @returns The barcode with 8 or 13 digits, or what is wrong with it.
 */
export function parseBarcode(text: string): ParsedBarcode {
  const digits = text.replace(/[\s-]/g, '');
  // An empty label or field reads as zeros, whose check digit fits.
  if (!/^(\d{8}|\d{12,13})$/.test(digits) || /^0+$/.test(digits)) {
    return { barcode: null, problem: 'length' };
  }
  const long = digits.padStart(13, '0');
  const forms = digits.length === 8 && digits.startsWith('0') ? [expandUpcE(digits), long] : [long];
  const barcode = forms.find(hasValidCheckDigit);
  return barcode
    ? // An EAN-8 is the same number with five zeros before it.
      { barcode: barcode.replace(/^00000(?=[1-9])/, ''), problem: null }
    : { barcode: null, problem: 'checkDigit' };
}

/**
 * Checks whether shops give out a barcode themselves, for their own products or for what they weigh.
 * Another shop can use the same one for something else, and it can contain the weight or the price.
 *
 * @param barcode - The barcode, as {@link parseBarcode} returns it.
 * @returns Whether it starts with 02, 04, 20 to 29 or 00000, or with 2 when it has 8 digits.
 */
export function isShopBarcode(barcode: string): boolean {
  return /^(2|0[24]|00000)/.test(barcode);
}

/** Writes a UPC-E as the EAN-13 of the same product. Its last digit says where the zeros were. */
function expandUpcE(digits: string): string {
  const [system, one, two, three, four, five, last, check] = digits;
  const middle =
    last <= '2'
      ? `${one}${two}${last}0000${three}${four}${five}`
      : last === '3'
        ? `${one}${two}${three}00000${four}${five}`
        : last === '4'
          ? `${one}${two}${three}${four}00000${five}`
          : `${one}${two}${three}${four}${five}0000${last}`;
  return `0${system}${middle}${check}`;
}

/** Weighs the digits 1 and 3 in turn, from the last one. The sum has to end in 0. */
function hasValidCheckDigit(digits: string): boolean {
  const sum = [...digits]
    .reverse()
    .reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return sum % 10 === 0;
}
