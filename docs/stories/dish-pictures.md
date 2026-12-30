# Story: a picture on every recipe

Sam asked for photos of the food in his first brief. A review on 30 Dec 2026 found that no recipe, row or card had one, and Sam said to build it. Feature F37, decisions D440 to D446.

Status: built. Tested with invented recipes and pictures only, not on a real phone and not with a real camera.

## Done when

1. Every recipe has a picture in the list, on a card, on Home's shelves and across the top of the recipe: the household's photo, a picture somebody else took, or a tile in a colour for its type of meal. A draft has the tile, because nobody has cooked it yet.
2. Somebody signed in adds a photo from the recipe in one tap, and it is the picture at once, with nothing else to fill in.
3. A photo of a dish added after a meal is its picture too.
4. The photo can be replaced by a newer one, or deleted after a second tap. Deleting brings back the one before.
5. No photo added from a recipe is in the public data repository, no photo is in a recipe, and none is shown in the app to anyone not signed in. One added after a meal is public only if somebody chooses that when publishing the meal (D141). Where it was taken is removed.
6. A list fetches small copies, and only those near the screen.
7. A photo that cannot be fetched leaves the tile, and nothing else changes.
8. The page a recipe was read from is never used as its picture.

## Pictures somebody else took

Sam, 30 Dec 2026, asked for a picture on the recipes now, with the household's own photos later. Decisions D444 to D446. Done when:

1. A recipe with no photo of the household's, and with a picture in the data repository, shows that picture everywhere it is shown, to anyone.
2. The recipe says that it is not the household's photo, who took it and on what licence, with links.
3. A photo the household adds takes its place at once, credit and all. Deleting that photo brings it back.
4. The site does not build with a picture that nobody is credited for, or on a licence that forbids changes or commercial use.
5. With no picture, or one that cannot be fetched, the tile shows, with no credit.

A new recipe has the tile until somebody finds a picture for it and adds it to the data repository.

## Known limits

- Rows elsewhere, such as choosing a dish for a day in Week, have no picture yet.
- The recipe does not say whether its picture was made public with a meal. Deleting the photo leaves that public copy where it is, and the words before deleting say so.
- A photo cannot be cropped or turned. It is shown cut to fit, from its middle.
- With no connection the tiles show, because photos are not kept for reading offline.
- A photo saved before this has no small copy, so a list fetches the whole one.
- A photo a device has fetched can stay in that device's own cache after signing out.
