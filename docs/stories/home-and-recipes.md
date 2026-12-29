# Story: Home and Recipes

Item 11 of [the build](slice-1.md). Status: built, not reviewed, not deployed.

## Done when

- Home shows, in this order: search, adding a recipe from a photo or a link (spec section 4.0), the one thing in progress, meals planned, what is waiting for a person, ideas for the time of year, favourites, cooked recently, ways into Recipes, and links to Kitchen and People (F19).
- The bar on a phone is in two groups with a line between (D202): Home, Recipes and Add (the main action), then Cook. An iPad's sidebar has the same under the names Recipes and Cooking, then Kitchen and People. Ideas joins the first group and Week the second with their screens. Home leaves the bar once Recipes shows what Home shows (proposed).
- Home stays the same length however many recipes there are.
- A device that is not signed in sees only what is public, and a card above it with a Sign in button. Signed in or not, the top right has a round picture (Sam, 29 Dec 2026, in place of the words "Signed in as"): the person's face from the icon, their initial until they choose one, or a plain outline on a shared device or before signing in. It opens the person's own page, or Sign in.
- If one request fails, the rest of Home still shows and it says something may be missing.
- Recipes shows a menu as the parent of its courses and dishes, never beside them in a list (F2). All dishes and all parts are lists of their own.
- Recipes opens on every recipe, newest first (D240).
- Search finds a recipe by name or ingredient, including an ingredient in one of its parts, by where it came from, and by how it is filed. A menu is found by its name and how it is filed.
- What is searched and filtered is in the address, so a link or a reload returns to it.
- On an iPad a recipe opens beside the list. On a phone the same tap opens its page (F20).

## Not in this story

- Giving a heart, adding a recipe, checking drafts: Home links to those screens.
- Photos on the tiles (item 18).

## Choices made here, pending Sam

- A finished meal is offered under "Carry on" for two days (`debriefWithinDays`), whether or not it has a public record. One without a record also stays under "Waiting for you" until it has one. The app cannot tell from the public record whether it was talked over, because feedback is private unless it was ticked for publishing. After that it is under "Cooked recently".
- Planned meals sit beside what is in progress, as on the iPad board, and ideas have a shelf of their own. Together they are the "Up next" of the design.
- Home shows two planned meals and six of anything else.

The numbers are in `packages/site/src/config/home.json`.

## Trying it on a computer

`npm run try` builds the site and runs it with the real Worker, invented recipes and no account or secret. It prints the address and the code to sign in with. Saving a recipe answers "unavailable", because there is no data repository to save to, and the assistant gives example replies, because no model is connected.
