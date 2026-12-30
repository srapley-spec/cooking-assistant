# Story: a picture on every recipe

Sam asked for photos of the food in his first brief. A review on 30 Dec 2026 found that no recipe, row or card had one, and Sam said to build it. Feature F37, decisions D440 to D443.

Status: built. Tested with invented recipes and pictures only, not on a real phone and not with a real camera.

## Done when

1. Every recipe has a picture in the list, on a card, on Home's shelves and across the top of the recipe: the household's photo, or a tile in a colour for its type of meal.
2. Somebody signed in adds a photo from the recipe in one tap, and it is the picture at once, with nothing else to fill in.
3. A photo of a dish added after a meal is its picture too.
4. The photo can be replaced by a newer one, or deleted after a second tap. Deleting brings back the one before.
5. No photo is in a recipe, in the public data repository, or shown to anyone not signed in. Where it was taken is removed.
6. A list fetches small copies, and only those near the screen.
7. A photo that cannot be fetched leaves the tile, and nothing else changes.
8. The page a recipe was read from is never used as its picture.

## Known limits

- Rows elsewhere, such as choosing a dish for a day in Week, have no picture yet.
- A photo cannot be cropped or turned. It is shown cut to fit, from its middle.
- With no connection the tiles show, because photos are not kept for reading offline.
- A photo saved before this has no small copy, so a list fetches the whole one.
- A photo a device has fetched can stay in that device's own cache after signing out.
