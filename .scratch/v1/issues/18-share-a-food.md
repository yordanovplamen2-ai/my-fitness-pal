# 18: Share a food

**What to build:** A user shares a food they added, and others can find and log it.

**Blocked by:** 17 My foods

**Status:** done

- [x] The food form has a "Share with everyone" checkbox, unticked for foods without a barcode
- [x] A shared food appears in everyone's search, labelled as added by a user, without naming them
- [x] Only the owner can edit, unshare or delete it
- [x] Another user can save a corrected copy, which only they see and which replaces the original in their search
- [x] Editing, unsharing or deleting doesn't change anyone's past entries
- [x] When the owner deletes their account, the shared food stays without a link to them

## Comments

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px:

- Sharing "Баница" with HTML in its name, and another user finding, logging and correcting it, in light and dark. The HTML is shown as text.
- Unsharing it while the other user had it open: logging says that it is no longer available. A correction is kept as a food of their own, and the search says so.
- With the keyboard: the checkbox, correcting, Escape, and where the focus goes. The checkbox and its group have names, and the group has the hint as description.
- With the database stopped, saving and deleting the account say that it did not work, and work once the database is back. The shared food then has no owner.
- No real phone or screen reader was used.

Decisions:

- Everything that the user did not add can be corrected: shared foods, our own and saved ones from USDA. A food in "Search more foods" has to be logged first.
- A corrected copy stays as it is when the original is edited or unshared, and still replaces it when it is shared again. When the original is deleted, the copy becomes a private food like any other, which can be shared. When the copy is deleted, the original is found again.
- A corrected copy can't be shared while it has an original.
- When the original is gone before the copy is saved, the copy is saved without a link, so that nothing typed is lost.
- A user can have several copies of one food. All replace it. The search offers only the copy, so this takes two devices.
- A corrected copy starts with values that `checkFood` allows: at most 900 kcal and 2 decimals.
- Search shows up to 25 of our own and the user's foods as before, and up to 10 that other users shared. These come after ours that match as well, and before ours that match less.
- When only foods of other users match, the search also looks for typos in ours, and still offers "Search more foods" and adding a food.
- Shared foods can have the same name. Nobody checks what users share, and nobody can remove a food without an owner in the app.
- Marks that change the direction of text are removed from names.
- When an earlier version of the app saves a food, it stays as shared as it was.
- Putting back the API from before this ticket is safe, but deleting an account there also deletes the shared foods.

For later tickets:

- `foods.is_shared`, `owner_id` and `copy_of` say whose a food is. `isForEveryone`, `foods_for_everyone_index` and a test hold the same condition. A shared food without an owner has `owner_id` null.
- Ticket 19: `FoodForm` ticks "Share with everyone" only for a food that is shared. It needs an input for products. A unique index on the barcode where `is_shared` allows one shared product. A corrected copy has to take over the barcode of its original.
- Ticket 20: `addedBy` of a found food is null for everything that no user added.
- Ticket 21: search still reads every food. With 5,000 shared foods it took 0.1 s locally, 0.5 s with typos and 1.5 s with eight words. With 15,000 it took 0.3 s, 1.4 s and 5 s. The limit of 10 is for foods with `is_shared`.
- Ticket 34: the export has to include whether a food is shared, and `copy_of`.
- PrimeNG's menu stays closed when it is opened within its closing animation. This made the browser test "Preselect the meal" fail in about 1 of 10 runs, also before this ticket. The test steps now wait until the menu has closed.
- The first load is 429 kB.
