# 19: Scan a barcode

**What to build:** A user scans a product and logs it, or adds it from the label if nobody has yet.

**Blocked by:** 18 Share a food

**Status:** ready-for-human

- [x] Scan barcode is in the "+" drawer
- [x] The camera reads EAN-13, EAN-8, UPC-A and UPC-E barcodes on Android and iPhone
- [x] A known barcode opens the product, ready to log
- [x] An unknown barcode opens the add form with the barcode filled in and "Share with everyone" ticked
- [x] The barcode can be typed when the camera is missing or access is denied, with an explanation
- [x] A barcode with a wrong check digit is rejected
- [x] There is at most one shared product per barcode, also when two users add it at once
- [x] A user's own copy of a product wins over the shared one
- [x] Camera access sits behind an interface, and tests feed in a barcode without a camera
- [ ] Checked by hand on a real Android phone and iPhone

## Comments

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px, in light and dark:

- Images of EAN-13, EAN-8, UPC-A and UPC-E in the real decoder, and a fake camera with a slightly turned, blurred and moving video of each. Each opened one product after one look-up, about 2 s after opening the scanner, of which 1.5 s had no barcode in the picture.
- The camera goes off after a scan, with its button, with Escape, on leaving the page, while the page is hidden, and when it is closed while the permission question is open.
- A refused, missing, busy and failing camera, one that stops, and a decoder that does not load. Trying again and typing work.
- Adding a product on another day, logging it and Undo. Another user finds, logs and corrects it, and the copy then wins.
- A product that another user shares while the form is open: what was typed stays, and can be saved only for the user.
- With the keyboard: where the focus goes. The barcode that was read is in a status for screen readers.
- With the database stopped, and after the session has ended.
- The API tests of the previous version pass on the new schema.
- No real phone, real camera or screen reader was used.

The decoder is zxing-wasm 3.1.9, a WebAssembly build of ZXing-C++:

- Safari has no usable `BarcodeDetector`. All browsers use the same decoder, so that they read the same.
- MIT and Apache 2.0, last released on 2026-12-11. It reads all four types in any direction, in under 10 ms per picture on a laptop.
- 0.96 MB, 0.42 MB compressed, and 13 kB of JavaScript, loaded from our own site when the scanner opens. The first load is still 429 kB.
- Not chosen: `@zxing/library` (larger, slower in JavaScript), `zbar-wasm` (LGPL, last released in 2024), `html5-qrcode` (one release since 2023) and `quagga2` (JavaScript only).

Decisions:

- A barcode is stored with 13 digits, or with 8 for EAN-8. UPC-A gets a leading 0 and UPC-E becomes its UPC-A.
- Shop barcodes start with 02, 04 or 20 to 29, or are an EAN-8 that starts with 0 or 2. Another shop can use them for something else, and they can contain the weight. A product with one is only for its user, and the form does not offer to share it. This includes the own products of chains such as Lidl.
- An EAN-8 that starts with 0 is stored with five more zeros. When only its 8 digits are typed, it can be taken for a UPC-E.
- A scan counts when two pictures in a row have the same barcode with a valid check digit. The camera then goes off, and the user turns it on again for the next product.
- Sharing a product whose barcode is already shared is refused. The user can save theirs only for themselves, or use the shared one. A shared product without an owner counts as well, so it stays the only one, and others can only correct it for themselves.
- Of a user's own products, a corrected copy comes first. A user can have several with one barcode.
- The barcode of a food can't be changed. Foods that were added without one can't get one.
- The site has no Content-Security-Policy, so nothing was loosened, and none was added.
- A food named "{{ name }}" froze the page of everyone who saw it. Texts are now filled in only once.

For later tickets:

- `POST /api/foods/find-barcode` finds a product. `findByBarcode` in `api/src/foods/foods.ts` is the place for the look-up of ticket 20, before `null`. The page then opens the product or the form.
- Tickets 20 and 21: `foods_barcode_for_everyone_index` allows one product per barcode that is shared or has no owner, so also one from Open Food Facts. Add these to `isForEveryone`, its index and the checks. `parseBarcode` in `shared/src/barcode.ts` gives the form to store. Decide there about shop barcodes, because Open Food Facts has those of chains.
- Ticket 20: `FoodForm` takes a barcode, but no nutrients to start with yet.
- Ticket 34: the export has to include `barcode` in `foods`.
- Ticket 36: the decoder is in `media/`, with a hash in its name. Without it, the scanner offers typing.
- A Content-Security-Policy needs `'wasm-unsafe-eval'` in `script-src` for the decoder, and not `'unsafe-eval'`.
- `app/public/_headers` sets the headers of the pages. The API's answers don't have them.

Left for the user, on https://calorie-tracker-test.pyordanov.workers.dev, once in Chrome on Android and once in Safari on an iPhone:

- [ ] Sign in, tap "+" and "Scan barcode", and allow the camera. The back camera opens inside the page, not full screen.
- [ ] Hold a product with 13 digits in front of it, then one with 8. "Add a product" opens with the digits that are below the bars, and "Share with everyone" is ticked. Tap Cancel if you don't want to add it.
- [ ] If you have an American product, scan its 12 or 8 digits too. The form shows 13 digits.
- [ ] Add one product from its label and log it. Tap "Scan with the camera" and scan it again: it opens, ready to log.
- [ ] Open the scanner, then tap "Close the camera". The camera light or symbol of the phone goes off. Try the same by switching to another app and by tapping Today. When you come back from the other app, the camera is on again.
- [ ] Refuse the camera. Android: tap the symbol left of the address, then Permissions, and turn Camera off. iPhone: Settings > Apps > Safari > Camera > Deny. Open the scanner again: it says why it does not work, and typing the digits finds your product. Then allow the camera again.
- [ ] On an iPhone Pro, check that a small barcode gets sharp enough to be read from about 15 cm.
