# Story: the recipe box

Spec section 4.0, feature F24. Laura's requirement, through Sam, 29 Dec 2026: take a picture of a recipe or give a link to one, get a card that looks the same as every other card, file it, and search for it. Sam chose one app with the recipe box as its base, not a switch between a simple and a full app (D200).

Status: partly built. This page is what was found in the built app on 29 Dec 2026 and what is left. No real model had been connected when it was checked, so reading a real photo or a real page had never been tried.

## Changing it before it is saved

Features F56 and F62, decisions D730 to D735. Under every draft, above Save, there is a conversation: ask about the recipe or say what to change, as often as it takes. The ingredients and the method are changed in the draft, with what changed last listed and a button to put it back. Tested against a scripted stand-in for the model, not the real one. Each message starts from the draft as it then is, and the assistant is given the newest 20 messages before it.

## Done when

Points 2, 5 and 10's search by source, and the suggesting and adding in point 7, are Proposed (spec section 4.0). The rest is what Sam said or chose.

1. Adding a recipe is one tap from Home and, in the bar, from Recipes and is the marked entry in the navigation.
2. The Add screen offers a photo and a link as two plain actions, with two smaller ones below: talking over what to cook (`new-recipes.md`) and typing a recipe in.
3. A recipe that runs over several photos is sent as one recipe.
4. A link can be shared to the app from the browser's share sheet, without copying and pasting.
5. A draft reads as the finished card, with what the assistant was unsure of marked, and one button saves it.
6. A recipe saves with only a name, ingredients and a method.
7. The assistant suggests the type of meal and the time of year; the person can change them, and can add a new entry to either list while filing.
8. A saved recipe can be filed again, and given a heart, from its card.
9. A saved recipe is in Recipes and in search on the device that saved it as soon as Save answers, and on any other device the next time Recipes is opened.
10. Search finds a recipe by name, ingredient, where it came from and how it is filed.
11. Recipes opens on every recipe, newest first, not on menus.
12. None of this needs a plan, a timer, a person or the kitchen list.
13. Whichever way a recipe is added, the person can give notes of their own, which are worked into the recipe and marked on the draft (D205, D206).
14. The same photo, link or words sent twice makes one draft, not two: a repeat leads to the draft that waits, or says the recipe is still being read. If no answer comes back, the app says the recipe may still arrive and where to look.
15. Nobody has to wait on a page while a recipe is read or written. It is made in the background, and is in Waiting for you when it is ready (D208, D209).

## What was found

| # | State on 29 Dec 2026 | Evidence |
|---|---|---|
| 1 | Met. It was a secondary button, sixth on Home below the cook, the plan and "Waiting for you", and nowhere else. It is now straight after the search on Home, and it is the marked entry in the navigation, which is on Recipes too (D450). | `packages/site/src/screens/home/home.tsx`, `components/page.tsx` |
| 2 | Met since. It was one text box for a link or a description, with the photo button below it. It now opens on two equal buttons, "Take or choose photos" and "Paste a link", with "Type it in" smaller below. | `screens/add/add.tsx` |
| 3 | Met since. It was one photo only. Up to six are now shown in order, can be removed, and are sent as one recipe (D111). No real model has read several pages yet. | `add/use-recipe-photos.ts`; `capture` takes `images` |
| 4 | Built, not yet tried on a phone. A link, some text or one photo shared from another app fills in Add a recipe. The person opens the app after sharing (D89), and the share sheet takes one photo at a time, so more pages of the same recipe are added on the Add screen. It needs the next TestFlight build. | `app/`, `tests/browser/share.spec.ts` |
| 5 | Met. A new draft opens by itself and is drawn by the same parts as a saved recipe's card, under its name, with a short list of only what is doubtful and why. Where it will be filed and "not cooked yet" are shown as one line each, and one button saves it. "Edit the recipe" opens the rows to change a line, the filing, the allergens or whether it has been cooked, and a draft that is turned down opens them itself. The photos it was read from are beside it and open full size. Not yet tried with a real photo or link. | `screens/drafts/draft-card.tsx`, `screens/drafts/draft-editor.tsx`, `add/use-add-page.ts` |
| 6 | Met by the format: a recipe needs `name`, `source`, `serves`, `ingredients` and `steps`, and a step needs no timing. Not yet proven with a real captured recipe. The capture instructions now say to keep a simple recipe simple: timings and equipment only where the source states them, and parts only where the source sets one apart. | `schemas/recipe.schema.json`, `packages/worker/assistant/prompts/capture.json` |
| 7 | Met in code, not yet with a real model. The model is given the two lists and may suggest only names on them; the draft arrives with them ticked. "Something else" under either list adds a name, on a draft or on a saved card. | `components/filing-choices.tsx`, `packages/worker/assistant/jobs/capture.ts` |
| 8 | Met. The card has everyone's heart and where it is filed, with Change, on its own page and beside the list. Only on a signed-in device. | `components/recipe-actions.tsx`, `PUT /recipes/:id/filing` in `docs/interfaces.md` |
| 9 | Met on a signed-in device. The screens lay what the Worker holds now (`GET /library`) over the catalogue the build wrote, so a recipe is listed and found as soon as Save answers, and on any other signed-in device the next time a screen loads. Until the next deploy it opens inside Recipes, because it has no page of its own; after that it has one. A recipe changed since the build is treated the same way, because its own page is out of date. A device that is not signed in sees it after the next deploy. | `packages/site/src/catalogue/stored-now.ts`, `packages/worker/api/data.ts` |
| 10 | Met. Search finds a recipe by its name, its ingredients and those of its parts, its source's title and publisher, the website it is from, its type of meal and its time of year. A source's note and the rest of its address are not searched. | `packages/core/src/library/browse.ts`, `tests/browser/recipes.spec.ts` |
| 11 | Met. "All recipes" is the first view, with parts included. The order is the day each was read in (`source.captured`), then name, because a recipe holds no time of day. So two added on one day are in order of name, and a draft saved days after it was read is placed by the day it was read. | `packages/site/src/library/filters.ts`, `packages/core/src/library/browse.ts` |
| 12 | Met. Add, drafts, Recipes and the card ask for none of them. | The screens above |
| 13 | Built, not yet tried with a real recipe. "Add your own notes" is below the source on Add, the same for photos, a link, typing and something shared. The notes go to the assistant with the source, each line they changed is listed under "Check these", and the notes are shown on the draft. | `components/own-notes.tsx`, `packages/worker/assistant/jobs/capture.ts`, `packages/worker/assistant/prompts/capture.json` |
| 14 | Met. Reading may go on at the server after the app stops waiting, or may be stopped, so the server remembers what is being read and what has a draft waiting, by a fingerprint of what was sent (D207). A fresh reading comes from throwing the draft away or changing the notes. | `packages/worker/store/readings.ts`, `packages/worker/assistant/jobs/capture.ts`, `add/use-add-page.ts` |
| 15 | Built, not yet seen on the live app. The Worker answers at once and does the reading, writing or changing from a Durable Object alarm. Waiting for you lists what is being made and what failed, Home counts it, and Ideas comes back to a recipe it was waiting for. | `packages/worker/assistant/work-object.ts`, `packages/worker/store/work.ts`, `packages/site/src/api/work.ts`, `assistant/use-work.ts`, `new-recipe/use-resumed.ts` |

One card for every recipe is met: `components/recipe-details.tsx` draws every recipe on Recipes and on its own page.

## Walked end to end, 29 Dec 2026

The built preview was walked at phone size with invented recipes once every point was on `main`.

- Seen working: Add first on Home and, at the time, on Recipes; words become a draft; Recipes lists every recipe; search finds by an ingredient; the card opens; a heart and filing again from the card.
- The preview cannot show: a link becoming a draft (it has no network), or saving a draft (its drafts are examples). Those rest on the browser tests in F24's row.
- Never tried: a real photo or a real link read by the real model, a real phone, and the share sheet.

## Order of work

Each is one small pull request with its own tests, and adds its tests to F24, in `tests/features/F24.md`.

1. Home and Recipes offer it first (point 1). Done with this story.
2. The Add screen (point 2). Done.
3. The navigation: Home, Recipes, Add, Week, Cook; Kitchen, People and settings at the foot of Home (point 1). Done.
4. Recipes opens on every recipe (point 11). Done.
5. A saved recipe shows at once (point 9). The Worker answers what has been saved since the catalogue was built, and the screens add it to the catalogue.
6. Several photos (point 3). Done, with the Add screen.
7. Suggested filing, a new entry while filing, filing again and a heart from the card (points 7 and 8). Done, but for trying the suggestions with a real model.
8. Search by source and filing (point 10). Done.
9. The draft as a card (point 5), and capture instructions that keep a simple recipe simple (point 6). The order, the count of what is marked and the instructions are done. Laying the draft out with the card's own parts waits until a real model has read real photos and pages.
10. Sharing a link from the browser (point 4). Done, but for trying it on a phone.

## The two parts (D202)

Sam, 29 Dec 2026, chose a bar of five entries in two groups: Recipes, Add, Ideas, then Week and Cook. Built so far: the two groups and the line between them, with the entries that have screens. Still to do, in this order:

1. Ideas and Week, each with its screen. Done.
2. Home stays in the bar as a sixth entry and the app opens on it (Sam, 30 Dec 2026, D203). Nothing to build.
3. Every recipe has one "Cook this" action: cook it now, or put it on a day. Proposed.
4. A cook that is running shows on every screen but its own, one tap away. Proposed.

## Not in this story

- A photo of the finished dish on the card.
- Importing a collection of recipes in one go.
- Renaming or removing a name on either list, or giving a new time of year its dates. For now that is an edit to `config/categories.json` in the data repository.

## Needs Sam

- A TestFlight build with the share extension, when item 10 (sharing a link from the browser) is written.
- Laura trying it with a real cookbook page and a real link once the model is connected, because nothing here has been tried on one.
