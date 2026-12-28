# 19: Scan a barcode

**What to build:** A user scans a product and logs it, or adds it from the label if nobody has yet.

**Blocked by:** 18 Share a food

**Status:** ready-for-agent

- [ ] Scan barcode is in the "+" drawer
- [ ] The camera reads EAN-13, EAN-8, UPC-A and UPC-E barcodes on Android and iPhone
- [ ] A known barcode opens the product, ready to log
- [ ] An unknown barcode opens the add form with the barcode filled in and "Share with everyone" ticked
- [ ] The barcode can be typed when the camera is missing or access is denied, with an explanation
- [ ] A barcode with a wrong check digit is rejected
- [ ] There is at most one shared product per barcode, also when two users add it at once
- [ ] A user's own copy of a product wins over the shared one
- [ ] Camera access sits behind an interface, and tests feed in a barcode without a camera
- [ ] Checked by hand on a real Android phone and iPhone

## Comments

Left for the user:

- [ ] Scan barcodes on a real Android phone and iPhone.
