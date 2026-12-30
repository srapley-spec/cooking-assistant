# The Recipe tin look

Sam, 30 Dec 2026: the first look was "a very standard Claude look. Which is fine for initial testing". Four looks were drawn on Recipes, a recipe and the live cook; Sam chose "Recipe tin" (D480).

## What it is

Index cards with coloured tabs, kept in a tin. `docs/design-system/` has every value and piece.

## Acceptance

| # | What | Status |
|---|---|---|
| 1 | The colours, in light and dark, come from the tokens, and every pair of text and ground that the components use is tested for contrast | Built |
| 2 | The typefaces travel with the app and are kept on the device | Built. Not tried on a real phone |
| 3 | Cards sit on the ground by a shadow; buttons, one-line fields and flags are rounded; the bar has rounded top corners | Built |
| 4 | A card can carry a tab, and each timer of a live cook is a card with one | Built |
| 5 | A recipe's card and its row in Recipes carry a tab for its type of meal | Not built: waits for the pictures on recipes (D485) |
| 6 | The household's own notes are written in the handwriting face | Not built: the face and its type style are in the tokens, nothing uses them yet |
| 7 | The app icon is unchanged | Built (D483) |
| 8 | iPad, HomeView and the kitchen display are looked at in the new look | Not done |

## Not in this work

The prototype in `docs/prototype/` still shows the first look. Its layouts and wording stand; its colours and type do not.
