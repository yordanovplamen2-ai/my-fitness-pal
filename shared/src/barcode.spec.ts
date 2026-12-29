import { describe, expect, it } from 'vitest';
import { isShopBarcode, parseBarcode } from './index';

describe('parseBarcode', () => {
  it.each([
    ['EAN-13', '3800123456787', '3800123456787'],
    ['EAN-13 with spaces', ' 3 800123 456787 ', '3800123456787'],
    ['EAN-13 with hyphens', '3-800123-456787', '3800123456787'],
    ['EAN-8', '96385074', '96385074'],
    ['UPC-A', '036000291452', '0036000291452'],
    ['UPC-A as EAN-13', '0036000291452', '0036000291452'],
    ['UPC-E that ends in 0', '01234505', '0012000003455'],
    ['UPC-E that ends in 1', '04252614', '0042100005264'],
    ['UPC-E that ends in 2', '01234523', '0012200003453'],
    ['UPC-E that ends in 3', '01234531', '0012300000451'],
    ['UPC-E that ends in 4', '01234543', '0012340000053'],
    ['UPC-E that ends in 6', '01234565', '0012345000065'],
    ['EAN-8 of a shop that starts with 0', '01234503', '0000001234503'],
    ['EAN-8 of a shop as it was scanned', '0000001234572', '0000001234572'],
    ['EAN-8 with zeros before it', '0000096385074', '96385074'],
  ])('should read %s', (_, text, barcode) => {
    expect(parseBarcode(text)).toEqual({ barcode, problem: null });
  });

  it('should store UPC-E, UPC-A and EAN-13 of a product in one form', () => {
    const forms = ['04252614', '042100005264', '0042100005264'];

    expect(new Set(forms.map((form) => parseBarcode(form).barcode))).toEqual(
      new Set(['0042100005264']),
    );
  });

  it('should read what it returned in the same way', () => {
    for (const text of ['96385074', '01234503', '01234572', '036000291452', '3800123456787']) {
      const { barcode } = parseBarcode(text);
      expect(parseBarcode(barcode ?? '').barcode).toBe(barcode);
    }
  });

  it('should refuse every other last digit', () => {
    for (const valid of ['3800123456787', '96385074', '036000291452']) {
      const others = [...'0123456789'].filter((digit) => digit !== valid.at(-1));
      for (const digit of others) {
        expect(parseBarcode(valid.slice(0, -1) + digit).problem).toBe('checkDigit');
      }
    }
  });

  it.each(['', '380012345678', '3800123456788'])('should refuse %j', (text) => {
    expect(parseBarcode(text).barcode).toBeNull();
  });

  it.each([
    '1234567',
    '123456789',
    '38001234567870',
    '38001234567a7',
    '３８００１２３４５６７８７',
    '0000000000000',
    '00000000',
  ])('should say that %j is not as long as a barcode', (text) => {
    expect(parseBarcode(text).problem).toBe('length');
  });
});

describe('isShopBarcode', () => {
  it.each([
    '0212345678909',
    '0412345678907',
    '2000000000015',
    '2912345678900',
    '20123451',
    '0000001234503',
  ])('should be true for %s', (barcode) => expect(isShopBarcode(barcode)).toBe(true));

  it.each(['3800123456787', '0036000291452', '0312345678906', '96385074', '5000000000005'])(
    'should be false for %s',
    (barcode) => expect(isShopBarcode(barcode)).toBe(false),
  );
});
