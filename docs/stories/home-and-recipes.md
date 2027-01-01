# Story: Home and Recipes

Item 11 of [the build](slice-1.md). Status: built, not reviewed, not deployed.

## Done when

- Home shows, in this order: search, adding a recipe from a photo or a link (spec section 4.0), the one thing in progress, meals planned, what is waiting for a person, ideas for the time of year, favourites, cooked recently, ways into Recipes, and links to Kitchen and People (F19).
- The bar on a phone is in two groups with a line between (D202): Home, Recipes, Add (the main action) and Ideas, then Week and Cook. An iPad's sidebar has the same under the names Recipes and Cooking, then Kitchen and People. Home stays in the bar (Sam, D203).
- Home stays the same length however many recipes there are.
- A device that is not signed in sees only what is public, and a card above it with a Sign in button. Signed in or not, the top right has a round picture (Sam, 29 Dec 2026, in place of the words "Signed in as"): the person's face from the icon, their initial until they choose one, or a plain outline on a shared device or before signing in. It opens the person's own page, or Sign in.
- If one request fails, the rest of Home still shows and it says something may be missing.
- Recipes shows a menu as the parent of its courses and dishes, never beside them in a list (F2). All dishes and all parts are lists of their own.
- Recipes opens on every recipe, newest first (D240).
- Search finds a recipe by name or ingredient, including an ingredient in one of its parts, by where it came from, and by how it is filed. A menu is found by its name and how it is filed.
- What is searched and filtered is in the address, so a link or a reload returns to it.
- On an iPad a recipe opens beside the list. On a phone the same tap opens its page (F20).
- Whatever Recipes is showing can be a list or cards, with a switch between them behind Filter (F29, D360, D450). As cards, each recipe is its whole card, one at a time, in the order of the list; a swipe, Previous and Next, or the arrow keys move between them; the next card's edge shows; and it says "2 of 6". On an iPad the cards are beside the choices, on a phone under them.
- On a phone the first recipe starts in the top third of the screen. Only the search, a Filter button and the type of meal are above it; every other choice is behind Filter (D450).
- A choice made behind Filter is named above the recipes while the choices are put away, with a cross to take it off (D452).
- Choosing Cards brings them to the top of the screen, with one line saying to swipe. Opening Recipes on cards does not move the page.
- On Recipes a recipe's heart and where it is filed come after the recipe, on a card and beside the list alike, so that a card starts with what there is to cook. A recipe's own page still has them first (pending Sam).
- Where the top of the screen is covered, as under an iPhone's clock, the cards arrive and move clear of it.
- A card filed out of what is being shown stays where it was, saying where it is now filed, until somebody moves to another card or changes what is shown. Using the filing form never cuts off the top of the card.
- The card being looked at is in the address. The device remembers list or cards. The same choice is on the person's own page, and the two agree (D372), except after a link that names one: that comes first until somebody chooses in Recipes. Nothing in the app makes such a link.
- Part of the way down one card, moving to the next starts it at its top.
- A finger held still in the middle of a swipe has not finished it: nothing moves until the finger is up and the cards are at rest.
- As cards, another search, filter or view starts at its first card. Next and Previous keep the keyboard's place when they reach an end.

## Not in this story

- Giving a heart, adding a recipe, checking drafts: Home links to those screens.
- Photos on the tiles (item 18).

## Choices made here, pending Sam

- Since 1 Jan 2027 a meal that has ended is only under "Cooked recently", which also lists the household's own saved meals (D731, D736). What follows is how it was before. A finished meal was offered under "Carry on" for two days (`debriefWithinDays`), whether or not it has a public record. One without a record also stays under "Waiting for you" until it has one. The app cannot tell from the public record whether it was talked over, because feedback is private unless it was ticked for publishing. After that it is under "Cooked recently".
- Planned meals sit beside what is in progress, as on the iPad board, and ideas have a shelf of their own. Together they are the "Up next" of the design.
- Home shows two planned meals and six of anything else.
- A card is the whole recipe, not a short version of it, and only the card looked at and the one each side are drawn in full (`cardsDrawnEachSide` in `packages/site/src/config/recipes.json`).

## Not tested

- The cards have been run only in Chromium, at the three sizes. WebKit was not installed where they were written, so Safari and a finger on a real iPhone or iPad are untried. When this is live it needs a line in `docs/physical-tests.md`: choose a type of meal, choose Cards, swipe through five recipes, scroll down a long one and swipe again.

The numbers are in `packages/site/src/config/home.json`.

## Trying it on a computer

`npm run try` builds the site and runs it with the real Worker, invented recipes and no account or secret. It prints the address and the code to sign in with. Saving a recipe answers "unavailable", because there is no data repository to save to, and the assistant gives example replies, because no model is connected.
