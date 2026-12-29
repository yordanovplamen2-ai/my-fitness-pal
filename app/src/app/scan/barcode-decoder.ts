import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm' with { loader: 'file' };

/** Finds the digits of a barcode in a picture, or `undefined`. */
export type Decode = (picture: ImageData) => Promise<string | undefined>;

/**
 * Loads the decoder from our own site. By default, it would come from a CDN.
 *
 * @returns The decoder for EAN-13, EAN-8, UPC-A and UPC-E, in any direction.
 * @throws Error when it can't be loaded. It can be tried again.
 */
export async function loadDecoder(): Promise<Decode> {
  const response = await fetch(new URL(wasmUrl, document.baseURI));
  if (!response.ok) {
    throw new Error(`The decoder answered ${response.status}`);
  }
  const wasmBinary = await response.arrayBuffer();
  await prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true });
  return async (picture) => {
    const [found] = await readBarcodes(picture, {
      formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'],
      maxNumberOfSymbols: 1,
      tryInvert: false,
    });
    // The decoder returns 13 digits for UPC-E, so this is an EAN-8, which can't be told apart later.
    return found?.text.replace(/^0\d{7}$/, '00000$&');
  };
}
