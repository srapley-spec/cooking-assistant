# Design system: Cartref Recipes

The look is "Recipe tin": index cards with coloured tabs, kept in a tin (Sam, 30 Dec 2026, D480). This is the look and the reusable pieces. `tokens.json` in this folder is the source of every value; generate CSS variables from it and never copy a value into a component. The prototype in `docs/prototype/` shows every pattern in use (it uses the light values directly).

Status: the first tokens were made on 28 Dec 2026. On 30 Dec 2026 Sam chose Recipe tin from four looks drawn on the key screens, and the tokens changed to it. The component list below was written from the prototype by Claude and has not been reviewed as a list. The prototype still shows the first look. `../stories/recipe-tin-look.md` says what of the new look is built.

## Principles

1. **A kitchen screen, read at arm's length with busy hands.** Large type on cook screens, big targets, nothing that needs precision.
2. **Cards in a tin, one accent.** The ground is a soft green so the screen never glares. A card is white and sits on it by its shadow, with no outline. `ember`, which holds raspberry (D482), is the only accent: the primary action on a screen and the "now" marker.

   A card can carry a **tab**: a word or two standing above it, in one of four tab colours, or, on a recipe, the colour of its type of meal (D487). The word tells cards apart; the colour only helps.
3. **Colour is never the only signal.** Every status has words or a mark with it: "✓ Done", "planned", "! Time passed, not confirmed".
4. **Honest about what is known.** Anything planned but not confirmed, or not recorded, says so. Nothing is guessed.
5. **Food safety has its own colour**, used for nothing else.
6. **Light and dark** both ship. Every token has both values.

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `paper` | #E6EDE0 | #171A16 | Page ground: the inside of the tin |
| `surface` | #FFFDF8 | #232721 | Cards, sheets, the current step |
| `surface-sunken` | #D9E3D2 | #101310 | Tags, wells, done steps |
| `ink` | #2B2A33 | #F1EFE8 | All primary text |
| `ink-muted` | #55535F | #B4B6AC | Secondary text, units, captions |
| `line` | #D4DEE6 | #343A33 | Hairline dividers only, like the ruled lines of a card; never a control's edge |
| `line-strong` | #72707F | #858B7F | Control borders and the focus ring |
| `ember` / `on-ember` | #B8235A / #FFFFFF | #F27BA3 / #2A0A16 | The accent, raspberry, and text on it |
| `ember-tint` | #FBE3EC | #40202C | The "now" card, the running timer |
| `herb` / `herb-tint` | #256B45 / #DDF0E2 | #7FC29B / #1C3327 | Confirmed and done, always with a word or tick |
| `saffron` / `saffron-tint` | #7A5200 / #FBEBB5 | #E3B341 / #3A2E10 | Planned but never confirmed, always with "planned" or a tilde |
| `safety` / `safety-tint` | #A3121B / #F9DEDD | #F08A80 / #3D1A17 | Food safety only |
| `tab-butter` | #F7D774 | #5E4B14 | A card's tab and top edge, with ink text |
| `tab-sage` | #A9CFA4 | #2F5230 | The same |
| `tab-blush` | #F4B8C1 | #6A2E3A | The same |
| `tab-sky` | #A9D3EE | #254E6B | The same |
| `icon-ground` / `icon-pot` / `icon-ink` | #FAF6EF / #B4411C / #1F1A14 | #171411 / #E8754A / #F4EEE5 | The app icon and the faces, and nothing else (D483) |
| `plot-1` to `plot-4` | #B4411C, #2B6CB0, #45A15D, #BE76CF | #E8754A, #5B9BE6, #A8D468, #A347D1 | Temperature plot lines, one per probe, always with a legend and the probe's number at the end of its line. Each is at least 3 to 1 on `surface` (D486) |
| `dish-1` to `dish-6` | #F6DCC4, #D6E4E8, #E3DCEE, #EFE3B8, #D9E5D0, #F1D9DC | #4A3222, #24383F, #362F45, #443A1B, #2C3B27, #45292E | The tile for a dish with no photo, one for each type of meal. Decoration only: the type is always in words too |

Text contrast must be at least 4.5 to 1, and control borders 3 to 1, in both themes. `packages/site/build/token-contrast.test.ts` tests every pair the components use, from the tokens. A new pair is added there.

Shadows: `shadow-card` under a card, `shadow-bar` above the phone's bar. They are the same in both themes; on a dark ground they are simply not seen, and the card's lighter colour does the work.

## Type

Nunito, a rounded sans, for everything. Caveat, a handwriting face, for the household's own notes and nothing else: never for anything the app says. Both travel with the app (D481): `packages/site/src/styles/fonts.css` takes their Latin files from the packages named under `type.fonts` in the tokens, and the build keeps them on the device with everything else. Where a face has not arrived yet, the system's rounded face stands in.

| Style | Size / line | Weight | Use |
|---|---|---|---|
| `display` | 34 / 38 | 800 | Screen title |
| `title` | 24 / 30 | 800 | Section and card titles |
| `body`, `body-strong` | 17 / 26 | 500, 800 | Reading text |
| `caption` | 13 / 18 | 600 | Secondary lines |
| `label` | 12 / 16 | 800 | Small capitals labels, letter-spaced |
| `step` | 28 / 36 | 600 | A method step on a cook screen |
| `step-large` | 40 / 50 | 600 | The current step on HomeView and iPad |
| `clock` | 22 / 26 | 800 | Times on a timeline, tabular figures |
| `readout` | 48 / 52 | 800 | A probe temperature, tabular figures |
| `note` | 22 / 24 | 600 | The household's own note, in the handwriting face |

## Space, radius, targets

Spacing steps: 4, 8, 12, 16, 24, 32, 48. Screen edge is 16 on a phone and 24 on iPad and HomeView. Radius: pill for buttons, one-line inputs, chips, flags and toggles; 14 for inputs with several lines and pictures; 16 for cards; 9 for the top of a tab, and 4 for the corner of a card that its tab stands on. Smallest target 44px anywhere, 64px on cook screens.

## Layout

- **Phone**: one column, maximum width 430, the step row (Choose, Adjust, Plan, Shop, Cook, After) on every screen of a meal, staying in reach while the page scrolls, and the bar at the bottom.
- **The bar and the header** (29 Dec 2026, D191, D194): the phone's bar is two groups with a hairline between them (D202, D203): Home, Recipes, Add, Ideas, then Week, Cook, with Add marked as the main action, on every screen and in reach while the page scrolls. Every screen of a meal starts with the meal header: back to Week, the day and the meal's name, the six stages, and one sentence saying which stage is being looked at and how far the meal has got.
- **iPad** (landscape 1194 by 834 drawn; portrait not designed): a sidebar for navigation, then list on the left and detail on the right. During a cook: three columns, the whole meal, the selected step, live data.
- **HomeView** (size assumed 1024 by 640): two cards, the current step and the next step.
- One set of components. Layout changes with width; function does not.

## Icon

Three cartoon heads together above a pot with its lid on and a heart cut out of it. The pot stands clear of the heads (Sam, 29 Dec 2026, D300). One drawing, `packages/site/build/app-icon.ts`, with the heads in `icon-heads.ts`. The ground is `icon-ground` and the pot `icon-pot`, which keep the colours Sam approved whatever the screens look like (D483), in the light theme for light and the dark theme for dark; tinted is the dark one in greys, which the system colours. On the dark ground each head has a thin light edge, so dark hair does not fade into it. Skin, hair and cloth are the icon's own colours, listed in `icon-heads.ts`, and are the only colours in the product that are not tokens. The site's tab icon is drawn on every build. The pictures that must be files (the app's three, and the site's home-screen picture) are drawn by `npm run generate:icon`; run it after changing the drawing or a colour it uses.

## Components

Each is built once in `packages/site/src/components/` and used everywhere. "See" names the prototype file that shows it.

| Component | What it is | States | See |
|---|---|---|---|
| Step row | Time, text, appliance tag, status flag; opens to what is needed and the method; Mark as done, Skip | not started, due now, under way, done, time passed and not confirmed, skipped; changed-for-this-meal mark | `Timeline.dc.html`, `Pad.dc.html` |
| Card | White, on the ground by its shadow. May carry a tab: a word or two above it, in a tab colour or the accent (D484) | plain, now, planned, safety, sunken, dark; with or without a tab | Built in `packages/site/src/components/card.tsx`, with the tab in `tab.tsx`; not in a prototype file |
| Recipe row (in a list) | Rows together in one card. A recipe filed under a type of meal has that type on a small tab in its row, in the colour of its tile; on the recipe itself the tab is full size above the picture (D487). The name stops at three lines, and the tab, cooked mark and details are on one line; what it contains is on its own line beneath, never cut short (D489) | filed under a type, or not (no tab) | Built in `rows.tsx` and `tab.tsx` (`RowTab`); `Library.dc.html` shows rows without tabs |
| Shelf of cards | Cards side by side that share their lines: picture, kind, name (three lines at most), cooked mark, details, hearts, each at the same height on every card (D489) | with or without each line | Built in `shelf.tsx`; `Home.dc.html` |
| Removable row | Words, then a short button ("Remove", "Sign out", "Disconnect") whose spoken name says what of. The words keep a least width, and the buttons go below if they do not fit | asking, sure | Built in `removable-rows.tsx`; not in a prototype file |
| Note | Words the app knows somebody in the household typed, in the handwriting face and the accent colour (D488). Never what the app or an assistant wrote | | Built in `text.tsx` (`Note`); not in a prototype file |
| Timer row | A card of its own: how long away on its tab, clock time, the instruction, its source (clock or probe); opens its steps in place | next (the accent on its tab, and the tint), later, forecast (tilde before the time) | `Live.dc.html`, which shows rows in one card |
| Probe tile | Label, readout, one line of what it means | in the oven with forecast, out and resting, stale, below the safe line | `Live.dc.html` |
| Temperature plot | One line per probe, target lines, "now" marker, dashed forecast, last time's curve behind | | `Live.dc.html` |
| Oven line | Name, reported setting, whether it matches the step | matches, differs, not reporting | `Pad.dc.html` |
| Assistant card | Label "Assistant · in this app", a text box, Send, the reply as proposals, "Ask something else" | idle, waiting, reply, error, cap reached | `Adjust.dc.html`, `Home.dc.html` |
| Hand-off card | Dark card: where you are going, what the assistant already has, what you come back to, the buttons | idle, away, back | `Live.dc.html`, `Dish.dc.html` |
| Proposal | Before and after, the reason, where it came from, Accept and Reject | waiting, accepted, rejected, "nothing received yet" | `Adjust.dc.html`, `After.dc.html` |
| Carry-on card | The one thing in progress, with one action | plan being built, cook under way, debrief not finished, absent | `Home.dc.html` |
| Menu card | A menu with its courses and dishes nested | | `Library.dc.html`, `Main.dc.html` |
| Recipe tile | Picture of the dish, kind, title, one line | | `Home.dc.html` |
| Picture of a dish | The household's photo, or a plate on a tile in one of the `dish` colours, by type of meal. A square at the start of a row, across a tile, or across the top of a recipe, where it is low until there is a photo | tile, photo, choosing what to change | Not drawn in the prototype; built in `packages/site/src/components/dish-picture.tsx` |
| Ingredient row | Quantity, unit, item, note, status flag | confirmed, planned, not recorded | `Dish.dc.html`, `Trifle.dc.html` |
| Status flag | Short word with a tint | done, planned, not recorded, safety, and footnote: `tab-butter` with an asterisk, leading to more at the end of the recipe | everywhere |
| Cook this | A button under a recipe's name that opens in place: "Cook it now", a line saying nothing starts yet, and a chip for each of the next seven days | closed, open, just put on a day with Undo, could not be saved | not drawn in the prototype; built in `packages/site/src/components/cook-this.tsx` |
| Cooked mark | "Cooked" with a solid tick on `herb-tint`, or "Not cooked yet" with an open dashed ring and a dashed edge. The shape and the words say it, not the colour alone | cooked, not cooked yet; small in lists, a full line with its button at the top of a recipe | drawn for F32, not in a prototype file |
| Counted switch | One joined switch for the main choice on a screen, with how many each choice shows | one chosen | drawn for F32, not in a prototype file |
| Appliance tag | Short equipment name on a sunken ground | | `Timeline.dc.html` |
| Step row (meal) | Choose, Adjust, Plan, Shop, Cook, After as tappable steps, on the phone and the iPad, staying in reach while the page scrolls | the one being looked at; and for each, done, under way or its number | `Main.dc.html` |
| Segmented choice, toggle, chip | Standard controls, pill shaped | | `Main.dc.html`, `Library.dc.html` |
| Carousel | Things to go through one at a time: Previous, where you are ("2 of 6"), Next, then a track that is swiped, with the next slide's edge showing. As tall as the slide looked at | first, middle, last | Not drawn in the prototype; built in `packages/site/src/components/carousel.tsx` |
| Heart | One per person, on their face from the icon or their initial. The face is always in colour (D423). Off is an empty heart; on is a ring and a filled heart (D420). In a list of favourites, only the faces of those who love it, after one filled heart, and not to be tapped | on, off, saving | `After.dc.html`, which still has names |
| Meal header | Back to Week, day and meal, the stage row, and where you are in words | the stage looked at; and for each stage: done, where the meal has got to, skipped, needs a look, not reached | `MealNav.dc.html` |
| Bar (phone) | Home, Recipes, Add, Week, Cook | the part of the app you are in; Add always marked | `TabBar.dc.html` |
| Day | A date, its meals, and Add a meal | today, empty, adding | `Week.dc.html` |
| Meal card | When and for how many, name, the stage row, how much is in the house, Move and Remove | needs a look, moving, removing | `Week.dc.html` |
| Shopping line | A tick for "in the house", the food, the total, each meal's share | to buy, on the Reminders list, needs more, in the house, spare offered | `Buy.dc.html` |

## Wording

Plain instructions in the imperative ("Take the rare joint out of the small oven"). Sentence case. Times as clock times, with a tilde for a forecast. Temperatures with the degree sign and C. No jargon, no abbreviations a tired cook would have to decode.
