# Open Food Facts products stay separate and open

Products from Open Food Facts are under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/) (ODbL). It allows any use on two conditions: credit them, and keep a public database that is based on theirs open under the same licence.

We store their products in the same table as other foods, but mark each one and never mix two sources in one product. A database that only sits next to theirs does not have to be open (section 4.5), so their licence covers the marked products and not the rest.

- **Marked:** products that we imported or looked up there, and products that a user completed or corrected from there. The mark stays when all values are changed.
- **Credit:** where these products are shown, with links to them and to the licence.
- **Open:** signed-in users can download all marked products that everyone can find (section 4.6). The form says that sharing such a product puts it under the ODbL.
- **Not covered:** private foods, because only their owner sees them, diaries, foods from USDA, and products that users typed from the label.

Their [FAQ](https://world.openfoodfacts.org/faq) is stricter: it says that a database which combines theirs with others has to be open as a whole. If that is right, the products that users typed and shared have to be in the download too, and users have to be told before they share. This is not legal advice.

They ask for a contact in the `User-Agent`, but don't require one. We send only the app's name and version until there is a public contact address in `shared/src/contact.ts`. A Worker's `fetch` adds the site's address, which contains the developer's name, so the lookup uses a socket instead.
