# Cooking assistant: build spec

Version 1, 28 Dec 2026. Status: design complete enough to start building; nothing is built.

**This is the document to build from.** It states the current design only. `docs/design-history.md` is the history of how each decision was reached, with Sam's words; where the two differ, this file wins. Decision numbers in brackets (D41) point into that history.

Every statement here is one of three kinds:

- **Decided**: Sam said it or signed it off.
- **Proposed**: written by Claude to make the design buildable, not yet reviewed by Sam. Build to it, but treat it as changeable and say so in the pull request.
- **Unverified**: depends on a device or service behaving a certain way that nobody has tested. Section 13 lists the tests.

Unless marked, a statement is Decided.

## 1. What it is

A recipe app for Sam and Laura. First of all it is a recipe box: a photo or a link becomes a card like every other card, filed and searchable (section 4.0). On top of that it plans a meal of several dishes as one timeline worked back from the time they want to eat, runs the cook with timers and live probe temperatures, and feeds what was learned into the next time.

It runs on iPhone, iPad and an Apple HomeView in the kitchen. On iPhone and iPad it is a native Swift app that is a thin frame around web screens (D57). On the HomeView, and anywhere else, it is the same screens in a browser.

The first real content is Christmas dinner 2026 (`docs/christmas-dinner-2026.md`), which is also the test case for every feature.

## 2. Rules that cannot be broken

1. **The repo is public.** Never commit: any make or model of kitchen equipment, any person's preferences or dietary needs, the name of any child, photos of people, a plan for a future meal, a cook in progress, or any secret (D26, D40, D47). The kitchen equipment list itself is in the repo (Sam, 31 Dec 2026, D506).
2. **Public cook records carry counts, not names**: "soft for five, crunchy for four" (Proposed).
3. **The app sets an oven only when a person presses the button that says what will be sent** (Sam, 1 Jan 2027, D720). It never does so by itself, when a step begins, or for an AI. It controls no other appliance.
4. **Nothing outside the house calls into Home Assistant with content.** The only inbound path is one webhook that carries nothing (section 8). No Home Assistant token ever leaves the house.
5. **Nothing from an AI is saved without a person confirming it.** Every AI result that would change a stored recipe, menu, plan, preference or record is a proposal with accept and reject (D41, D33). There are three exceptions. Telling a voice assistant whose picture is whose is itself the yes, so the pictures go in at once; it only fills in missing ones, and each can be changed in the app (D424). The second is what the cook asks for aloud during a live cook: starting or changing a timer, marking a step, moving the schedule. Those apply at once, are shown as made by the assistant, and can be undone with one tap (Proposed). The third is closing a cook: a person who tells an assistant to add their own photo of the food, or to end the cook, has said yes to exactly that, so it is done at once and nothing is made public (D850, D851).
6. **Food-safety temperatures and all arithmetic come from the app and the recipe data, never from an AI** (D30).
7. **Recipes are stored rewritten in our own words with a link to the source.** The original text is not stored (D5).
8. **Photos are of food only.** The add-photo step says so.
9. **Code structure** (D35): split into modules by job; nothing in one large file; no logic in screens; nothing hard coded. Recipe names, equipment names, categories, alert timings and list names are data. Core logic is written once and shared by the app, the Worker and the assistant's tools. The pipeline enforces a file-size limit and fails on recipe or equipment names in code.
10. **Development rules** are in `docs/development-rules.md`.

## 3. People and devices

- **Sam and Laura.** Either can do everything.
- **iPhone and iPad have the same functionality** (D45). Nothing is phone-only or iPad-only. Layout follows screen width: one column on a phone; on an iPad a sidebar for navigation, then a list on the left and the detail on the right.
- **Expected use** (not a restriction): choosing and voice on the phone; the iPad on a stand as the kitchen display. The iPad matters most for complex meals.
- **On iPhone and iPad the app is a native Swift app that is a thin frame around the web screens** (D57). The frame adds what a web page cannot do reliably: notifications on a locked phone, speech in the background, writing to Reminders, keeping the screen awake. It is released through TestFlight. Screens change by merging to the repo, with no new app build.
- **HomeView** shows only the current step and the next step (D46). It opens the site in Safari; there is no way to install an app on it. Unverified: its screen size, and whether its Safari keeps a page updating.

## 4. What it does

### 4.0 The recipe box comes first (D200)

Laura, through Sam, 29 Dec 2026: she wants to take a picture of a recipe, or give a link to one, and get a card that looks the same as every other card in the app, file it, and search for it. Sam: this is "her kind of core basic requirement", the rest is his extension of it, and both must work, with hers "really obvious and easy to use". Decided.

So the app has a base, **the recipe box**, and everything else in section 4 is built on it and never required by it:

1. **Photo or link in.** Adding a recipe is the most prominent action in the app, reachable in one tap from Home and from Recipes. It takes a photo (taken now or chosen, one or several pages) and a link (pasted, or shared from the browser). Those two are the only actions offered first. Below them, smaller, are talking over what to cook when there is no recipe yet (Sam, 29 Dec 2026: "under add", "conversational at start", D346) and typing a recipe in. Whichever of these is used, the person can add notes of their own, such as a quantity they change, and the assistant works them into the recipe and marks each line they changed for checking (Sam, 30 Dec 2026; D205).
2. **One card.** Every recipe, however it arrived, is shown by the same card: name, a sentence, ingredients, method, where it came from. A captured recipe needs only those. Timings, equipment, parts, probes and choices are optional detail; a recipe without them is complete as a card and can still be cooked from. The planner uses them when they are there and says what is missing when they are not.
3. **Filing.** While checking a draft, and at any time afterwards, a person files the recipe under type of meal and time of year (D32) and gives it a heart. Proposed: a new entry can be added to either list there and then, and the assistant suggests where to file it for the person to decide.
4. **Search.** A saved recipe can be found at once, from Home and from Recipes, by its name or an ingredient, and by how it is filed using the filters. Proposed: also by where it came from, and by its filing typed as words. "At once" means on the device that saved it as soon as Save answers, and on every other device the next time it opens Recipes.

Checking the draft stays (rule 5), but it must be quick for a simple recipe. The draft opens by itself as soon as it is ready, drawn as the recipe it will be: its name, a short list of only what the assistant was unsure of, the card as every saved recipe shows it, where it will be filed, and one button that saves it. Filing arrives as a suggestion and a new recipe is saved as not cooked yet, so neither has to be answered. One button, "Edit the recipe", opens every line to change. Saving is still the person's confirmation (Sam, 30 Dec 2026, "Build them", to a review that recommended this; D204).

There is no switch between a simple and a full app (Sam, 29 Dec 2026, choosing "One app, recipes first" over "Simple and full switch"). Sam and Laura see the same app. Planning a meal and cooking it live open from a recipe or a menu and from their own entries in the navigation, and nothing in the recipe box asks for them.

Navigation (D202, Sam, 29 Dec 2026): the one app has two parts, and the phone's bar shows them as two groups with a line between. The first group is Home, Recipes, Add and Ideas (Home stays, D203): looking at recipes, adding them and getting ideas. The second is Week and Cook: buying the food and cooking it, with shopping, the freezer and the cupboard reached from Week. Add is marked as the main action. Everyone's app is the same. On an iPad the sidebar holds the same entries under the two names, Recipes and Cooking. The app opens on Home, which leads with search and then the photo and link actions, and has Kitchen, People and devices as links at its foot. Proposed: every recipe has one "Cook this" action that leads into the second group; a cook that is running shows on every screen, one tap away.

What is built and what is missing against these four points: `docs/stories/recipe-box.md`.

### 4.1 Structure: menu, course, dish, part (D39)

A menu has ordered courses. A course has ordered dishes. A dish can be made of parts. Dishes and parts are the same thing underneath: a **recipe**, the one reusable unit. A part is simply a recipe that another recipe lists. Everything above a recipe refers to it by id and never copies it.

The interface always shows a menu as the parent of its courses and dishes, never as a peer in a flat list.

**Making and changing a menu** (F46). Sam asked on 28 Dec 2026 for menus made of courses and dishes, and until 31 Dec no screen could make one. A menu is made from Home, Recipes ("By menu") or Week, and changed from its own screen. Each course is filled from the recipes there are. Proposed: how the screen works (D510 to D513, `docs/stories/make-a-menu.md`).

### 4.2 The flow for a meal (D37, D42)

Choose, adjust, plan, shop, cook, debrief (shown as "After"). These show as a row on every screen of a meal, the live cook and the debrief included. It says which stage is being looked at and how far the meal has got, and any stage can be tapped in any order. Above the row is the meal's day and name, and below it a sentence says the same in words. One not reached yet shows what will be there and starts nothing. Adjust and shop are optional and can be skipped. Returning to adjust rebuilds the plan and the shopping list.

| Step | What happens |
|---|---|
| **Choose** | Open a menu. See last time's feedback first. Choose: at home or somewhere else, who is coming, which dishes in which courses, the eat-at time. |
| **Adjust** | Type a change for this occasion to the assistant card. It returns proposals as before and after, each with a reason, to accept or reject. Master recipes are not changed. |
| **Plan** | One merged timeline for every dish, worked back from the eat-at time. Each row has a time, the appliance, and a status: not started, due now, under way, done, time passed and not confirmed, skipped. A row opens to show what is needed and the method, and can be marked done or skipped. Rows changed by an adjustment are marked. "Running late" moves every later row. |
| **Shop** | One merged list from the plan, the same list as in Week but only for this meal. Tick what is in the house (D192). Send the rest to the Reminders list named "Shopping", one reminder per item with its quantity (D33). The app writes them directly; there is no Shortcut to install. |
| **Cook** | One screen for everything going on (D43): every timer for every dish in time order, both ovens, all probes with a plot and a forecast. Things with no probe (vegetables) appear as timers. Each timer opens its steps in place. |
| **Debrief** | A heart each, a one-line note, food photos. Then talk it over with the assistant, typed or by voice. It saves what was said against the cook and proposes recipe changes as before and after. Accepted changes are saved to the master recipe with the reason (D33). |

### 4.2a Week: meals on days, and one shopping list (D190 to D194)

Sam, 29 Dec 2026: "We need a planning function as well. i.e. we're cooking x on saturday and y on sunday which should then link back to food being bought." The behaviour below was proposed by Claude and drawn in the prototype, and Sam said on 29 Dec 2026 that the designs are fine. What the Worker stores and answers for it is in section 6.3 and `docs/interfaces.md`.

**Week** is a screen of its own, called that because "Plan" is already a stage of one meal (D190). It has two views.

- **Days.** Seven days from today, empty days included, then anything planned later. A day can hold several meals, in the order they are eaten. From a day a meal is added: a menu or a single dish, found by search, from favourites or from ideas for the time of year. Adding puts it on the day and nothing more; who is coming and when it is eaten are set in Choose. A meal can be moved to another day, which keeps its plan and what was bought for it, or removed.
- **Each meal on a day** shows its name, whether it is a menu or a dish, when it is eaten and for how many, the row of six stages with how far each has got, and how much of its food is in the house. Every stage opens from there, reached or not (D191). A meal that no longer works, because a recipe changed after it was planned, says so and its shopping still shows.
- **Shopping.** One list for every planned meal up to a chosen day (D192). The same food is one line with the total, and under it each meal's share. Amounts in different units are shown side by side and never added. A line is in one of three states: to buy, on the Reminders list, in the house. Sending adds only what is new. Where a later meal needs more of something already sent, the line says how much is on the list and how much is still to add, and only the difference is sent.
- **Check the cupboard** (D540 to D543). What was last seen in the cupboard is a group of its own, above what to buy. A person looks and says "We have it" or "Buy it". Until then it is neither in the house nor sent to Reminders. Food nobody has checked for somebody who is eating takes a second tap.
- **In the house is said by a person** (D193): a tick on a line, or one button for a whole shop that moves everything on the Reminders list. The app cannot see a reminder being ticked off.
- **Spare food.** When a meal is removed, what was ticked as in the house for it is kept in a group of its own. A line that needs the same food in the same unit offers it, and it is never used up without a person saying so. Where somebody eating cannot have something, it is held to the same check as frozen food (D187).

A meal's own Shop stage is the same list narrowed to that meal, with the same ticks.

### 4.2b The freezer (D400 to D405, D430 to D432)

Sam, 29 Dec 2026: "We also need a what's in the freezer section of the app, because we have a lot of stuff in the freezer that I'd like to do an inventory of and that can be stored, and then the app can help us actually use it so we don't have stuff sitting and getting thrown away." Sam agreed the drawings (`Freezer.dc.html`, `FreezerAdd.dc.html`, `PadFreezer.dc.html`) and the keeping times on 29 Dec 2026.

- **Making the list.** One drawer at a time: say or type what is in it, or take a photo, then check the list and save it. Speaking comes first (D405).
- **What is kept.** For each thing: its name, how much, the drawer or shelf it is in, what kind of food it is, when it was frozen and any date on the packet. Everything but the name and the place can be unknown, and is shown as unknown.
- **What to use first.** Things are ordered by when they stop being at their best, counted from the earliest day they can have been frozen. What cannot be judged is in a group of its own.
- **Quality, not safety.** Food kept frozen at -18 C stays safe. The app says "past its best, still safe" and never tells anyone to throw something away because of its age.
- **Using it for meals.** The shopping list offers what is frozen for what a meal still has to buy. Once a person says to use it, the freezer keeps it for that meal and the list asks only for the rest (D430, D431). Where somebody eating cannot have something, food whose name says it has it is never offered, and anything nobody has checked says so and takes a second tap (D432).
- **Private.** The list is in the private store and never in a public repository.

What is built, and what is still to come, is in `docs/stories/freezer.md`.

### 4.2c The cupboard (D900 to D905)

What is dry, tinned or bottled, at `/cupboard/`, reached from Week and from "Check the cupboard".

- **Where it comes from.** It starts as `config/cupboard.json` in the data repository, which is public. What is changed in the app is kept in the private store and put over it. The public list is never written to.
- **Keeping it up to date.** A thing is added with only its name, runs out in one tap and waits under "Ran out" to be bought again. Each step can be undone.
- **Sorting it out.** What nobody was sure of, and what has a date that is past, can each be shown by itself.
- **Who uses it.** The shopping list, every assistant job that says what to cook with, and the connector for Claude and ChatGPT, all at once.

What is built, and its limits, is in `docs/stories/cupboard.md`.

### 4.3 Home and Recipes (D38, D44)

**Home** stays the same length however many recipes exist: search; add a recipe from a photo or a link (section 4.0); one "carry on" card for the single thing in progress; "waiting for you" (drafts to check, proposed changes, gaps in a cook record); "Up next" (the next meals from Week, soonest first, with how much there still is to buy for all of them, then ideas for the time of year chosen from the date and tags, favourites first); favourites; cooked recently.

**Recipes** opens on every recipe, newest first by the day it was added (D240). It can also show menus with courses and dishes nested, all dishes, or all parts. Search by name, ingredient, where a recipe came from or how it is filed; filter by type of meal, time of year and allergen.

**Cook this.** Sam, 30 Dec 2026. Every recipe has a way straight to cooking it: now, or on one of the next seven days. "Cook it now" puts it on today with its first step a few minutes away and shows the steps; it never starts the cook, which takes "Start the cook" on that screen. Proposed: where the button sits and the rest of how it works (D460 to D463, `docs/stories/cook-this.md`).

**Cooked or not cooked yet.** Laura, through Sam, 29 Dec 2026: "a really clear distinction between recipes that she's found but hasn't actually created yet, or rather hasn't cooked". So every recipe says one or the other, in words and with a mark of its own, wherever it is listed or opened, and a switch under Filter on Recipes shows all, cooked, or not cooked yet, with how many of each. Decided: that every recipe says it, and how it looks (Sam, on the drawing); that it is private, so only somebody signed in is told, and that no public save says who made it (Sam: "Keep both private", D415, D417). Proposed: cooked means anybody here has made it (D410); one tap on the recipe says so, and can be undone (D411); ending a cook marks each dish somebody ticked a step of, and the debrief asks about the rest (D416); a new recipe starts as not cooked yet, unless the person checking the draft says they already cook it (D413).

**Recipes come first** (D450, Sam, 30 Dec 2026). Above the recipes there is only the search, a Filter button beside it, and one row for the type of meal. Everything else to choose is behind Filter: cooked or not, time of year, allergens, what to show (every recipe, by menu, dishes, parts), and a list or cards. While those are put away, each one that is narrowing the recipes is still named above them, with a cross to take it off. Adding a recipe is in the bar, not on this screen.

**A picture on every recipe.** Sam, 30 Dec 2026, agreed to "a picture on every card". Everywhere a recipe is listed in Recipes or on Home, and across the top of the recipe itself, is the household's own photo of the dish or, until there is one, a freely licensed picture somebody else took, or failing that a plain tile in a colour for its type of meal. A photo is added from the recipe in one tap, or after a meal; the newest is the picture. Photos stay in the private store and are never in the recipe, which is public, so only somebody signed in sees them in the app; one becomes public only if it is chosen when a meal's record is published (D141). The photo a recipe was read from, such as a page of a book, is never its picture, and nor is one from the website it came from. A picture somebody else took is public, may be a near match, and says on the recipe that it is not the household's, who took it and its licence. A person sees each before it is published; the app never finds one by itself. That recipes have such pictures until the household takes its own is Decided (Sam, 30 Dec 2026, D444). How it works is Proposed (D440 to D443, D445, D446).

**Allergens in a list** (D451). A row says "Gluten-free" or "Contains gluten" when that is known, and nothing when nobody has checked. One line under the list says what the silence means. The recipe itself, its card and the filter always say "Not checked".

**A list or cards** (D360). A switch behind Filter, "Show as", turns whatever Recipes is showing into cards to go through one at a time: choose a type of meal, choose Cards, and swipe from one recipe to the next. Each card is the whole recipe, drawn by the same component as its own page. The edge of the next card shows at the side, "2 of 6" says where you are, and Previous, Next and the arrow keys do what a swipe does. The card being looked at is in the address, so a link or a reload returns to it. Choosing Cards brings them to the top of the screen. A card ends with the recipe's heart and where it is filed. The device remembers which of the two was chosen last; an address that names one comes first. That a switch exists is Sam's (29 Dec 2026); where it sits, that a card is the whole recipe and that the choice is remembered are Proposed.

Organising (D32): a heart per person on a menu or recipe, each on that person's face from the icon (D420). Somebody who does not sign in can have one too (D421). Wherever favourites are listed, each shows the faces of those who love it. No ratings. Two category lists, type of meal and time of year, both editable data.

### 4.4 Adding a recipe (D31, D41)

Section 4.0 says what adding must be for the person doing it; this section says how it works. From Home or the bar: add a photo, paste a link, or describe it. The app sends it to the in-app assistant, which returns a draft in the recipe format, with a proposed split into parts. The draft appears under "Drafts to check". The user checks it against the source and confirms; uncertain values are flagged. Nothing is saved until confirmed. Order of build: web page, then photo, then voice note.

A recipe that does not exist yet can be asked for too: "a chicken traybake for four, under an hour" (Sam, 29 Dec 2026). It comes back as the same kind of draft. It says Claude made it up, it suits what the people eating cannot have, and it is marked as not cooked yet until somebody has cooked it. How each works is Proposed (D340 to D345).

It can also start as a conversation (D346 to D349). The person says what they have or what they fancy, gets up to three ideas and perhaps a question, and answers back until one is right. Only then is the recipe written. An idea can be a recipe there is already, which opens instead. None of the conversation is stored.

### 4.5 People and how they like things (D40)

People and groups hold **preferences** per kind of food or per recipe ("vegetables: soft"). A recipe holds choices, each with options; a choice such as doneness can be split across people, and each option has its own steps and timers ("crunchy 10 min", "soft 17 min"). When nobody is picked, only the people who live here are taken to be eating (Sam, D530): whoever signs in, and whoever has a heart unless People says otherwise. A visitor, and what they cannot have, counts once picked, and the screen names whoever is left out. A plan lists who is coming; the app counts each option, splits quantities and puts a timer per option on the plan. Ideas and new recipes are told how the people eating like their food, what was said about past meals and what has a heart, and never whose any of it is (F45).

**Needs** (allergies, diets) are hard rules: flagged on every plan, and the assistant cannot trade them away.

**Allergen tags** (D350 to D353, feature F28). Every recipe says it is free of an allergen, has it, or has not been checked, starting with gluten. Only a person can say it is free. The list of allergens is data. One that contains gluten and could be made without it also says "Can be made gluten-free", with a footnote that says how, and still counts as containing it (D357 to D359, feature F41). See `docs/stories/allergens.md`.

Proposed: all of this is private, stored behind the Worker, never in the repo.

### 4.6 The kitchen (D21, D26)

A list of equipment: each piece with its model, settings, the short name used on timelines, and notes on how it behaves. The planner uses it to spot two things needing one oven. The assistant reads it to adapt a recipe written for other equipment, and to write every new recipe for this one: which piece to use, how to set it, and times that allow for how fast it cooks (Sam, 31 Dec 2026, D500). A recipe says what to do and never what the list says. The list is `packages/worker/config/home-kitchen.json`. Once somebody changes it on the Kitchen screen, the changed list is kept behind the Worker and used instead (D506).

### 4.7 Timers and alerts (D16, D17, D19, D28)

Every timed action is a timer that says what to do and where when it ends ("Take the rare joint out of the small oven"). Each shows the clock time it ends. Three kinds: fixed duration, probe target (forecast, moves as readings arrive), rest or hold. All are tied to the eat-at time.

When a timer ends:

1. Each phone and iPad shows a notification with the instruction in its text. Timers with a known end are scheduled on the device itself, so they fire without signal; anything unpredictable, such as a probe reaching target, is pushed by the Worker.
2. Any device with a cook active makes a short sound, locked or not. Where the person has turned on "Read instructions out loud" it speaks the instruction instead, and reports to the Worker that it spoke. Each device has its own switch, off to begin with, on the cook's screen and in "You and this device" (Sam, 31 Dec 2026, D580).
3. At home only: if no device reports having spoken within 10 seconds, the kitchen speaker says it once, over the music (section 8).
4. A timer nobody confirms is chased: the app asks, the speaker repeats at 2 and 5 minutes then stops, and the assistant is told about unconfirmed steps first in every answer (D24).

A cook of one dish is different (D800 to D807, proposed, pending Sam): nothing in it is tied to a time of day. A timer starts when the cook presses Start on it and is announced once when its time is up; nothing done by hand is announced or chased.

Speaker rules: kitchen speaker only; action timers only; timers within 30 seconds of each other are merged into one announcement; a per-cook off switch; every announcement logged so the timings can be tuned. All of these numbers are configuration data.

### 4.8 Live data (D14, D15, D27)

Four numbered wireless probes and both ovens report to Home Assistant, which pushes readings to the Worker during a cook. Each probe is plotted under the name of what it is in, with its target as a line, last time's curve behind it, and a forecast of when it reaches target. The app compares each oven with what the current step calls for and says when they differ. At home a person can set either oven, or stop it, from the Cook screen: a mode and a temperature, filled in from the step, and one button that says what will be sent (D720 to D726). Readings and the real time of each step are saved into the cook record automatically.

### 4.9 Away mode (D29)

Starting a cook asks "Home" or "Somewhere else". Somewhere else: a generic kitchen (one ordinary oven, no steam); probe timers become "check the temperature" prompts where the reading is typed in; no oven checks; phone alerts only; nothing is sent to the house; a loaded cook keeps working on patchy signal; the cook record is marked away. A home cook that loses house data for two minutes drops to the same behaviour and says so.

### 4.10 The two assistants (D41, D24)

- **In the app, for text.** Adjusting a meal, adding a recipe, changing a saved recipe, turning a debrief into proposals, capturing a preference, asking about a step. Shown as one card pattern on the screen the user is on.
- **By voice, while cooking.** Sam's or Laura's own Claude or ChatGPT app in voice mode, connected to the Worker's MCP server (section 7). Reached through one hand-off card that always says: where you are going, what the assistant already has, what you come back to (D36). Anything it changed stays marked until confirmed.
- **Talking a recipe over in a chat.** The same connector, typed or spoken, with nothing cooking: Claude or ChatGPT finds a saved recipe, sees what is in the cupboard and freezer, and sends its changes back as one set. They wait on that recipe's "Change this recipe" page for one yes (D780).

Every step can be completed without either assistant. With no assistant, the app builds a mechanical timeline and flags clashes.

### 4.11 Not in version 1

Camera use while cooking, an AI changing anything without confirmation, a built-in voice assistant, controlling appliances, native SwiftUI screens (the frame is native; the screens are web until one needs to be otherwise).

## 5. Architecture

| Part | What | Where |
|---|---|---|
| **Site** | Static pages, built with Vite and Preact. No sign-in to read recipes. All the screens. | Served by the Worker as static files, so screens and API share one origin (D60). Deployed from `main` |
| **App** | A Swift frame around the site for iPhone and iPad, with a small versioned bridge for notifications, speech, Reminders and keep-awake (`interfaces.md` section 13). No screens or recipe logic of its own. | `app/` in this repo; TestFlight |
| **Worker** | Everything live or private: the cook state, timers, notifications, the private store (kitchen, people), the in-app assistant, the MCP server, plans, and commits of confirmed data. | Cloudflare Worker, with a Durable Object per cook holding WebSocket connections (Proposed) and D1 for the private store (Proposed) |
| **Data** | Recipes, menus and finished cook records as JSON files. Plans and live cooks are private, in the Worker's store (D47). | A separate public data repository, committed by the Worker (D61). This repo holds code, schemas and docs only |
| **Home Assistant** | Pushes probe and oven readings out; speaks on the kitchen speaker when nudged. | Sam's house. Its automations live in the Home Assistant repos under their own rules, not here. |
| **Model API** | Called only by the Worker, with a key only the Worker holds and a monthly spending cap. | Claude Opus 5.6, at most $30 a month (D110) |

Built so the Worker's job could move to a machine in the house later (D25): keep Cloudflare-specific code behind a thin adapter (Proposed).

Built so a screen can become native later (Proposed): every calculation in the core library is also offered by the Worker as a request (`GET /plans/:id/timeline` and the like), so a SwiftUI screen need not reimplement it. The site must remain for the HomeView, which runs no third-party apps.

Each recipe also gets a generated plain HTML page with schema.org Recipe markup, and a plain-text copy, so HomeView's cooking mode and any assistant can read it from a link.

### Who can do what (Proposed, needs security review under rule 9.1)

The full design is in `docs/interfaces.md` section 2.

| Action | Who |
|---|---|
| Read recipes, menus, finished cook records | Anyone |
| Anything that writes, spends the model key, or reads private data, plans or a live cook | A signed-in device. A person types the household code into the device once; the Worker swaps it for a token for that device alone, which can be revoked from the app. Phones, iPads and the HomeView all sign in this way (Sam, 28 Dec 2026: the HomeView may hold the code). Sam or Laura can add a passkey, and then sign in another device with Face ID or Touch ID instead of the code (Sam, 29 Dec 2026). The code stays, as the first way in and the way back in. |
| The voice connector | Its own sign-in, one per person, approved with the household code. It can read and change the live cook and save drafts and proposals. It cannot confirm a draft, delete anything, read a secret, or reach Home Assistant. |
| Home Assistant | A separate secret held in Home Assistant, valid for exactly six requests: push readings, ask whether a cook is active, fetch the sentence to speak, report it spoken, fetch the next oven order, report what became of it. |

## 6. Data

### 6.1 Files in the data repository (D61)

| Path | What |
|---|---|
| `recipes/<id>.json` | One recipe. Schema: `schemas/recipe.schema.json`. Real example: `recipes/trifle.json`. Invented examples that use every field (a probe roast, a part, a dish of parts with a split choice, a batch bake; between them they use the fields the planner depends on, not every optional field): `tests/fixtures/recipes/`. |
| `menus/<id>.json` | A menu: `id`, `name`, `typeOfMeal[]`, `timeOfYear[]`, `courses[]`, each `{ id, name, dishes: [recipeId] }`, in the order they are served. A dish appears once in a menu. |
| A plan (private store, not a file in the repo; D47) | One occasion: `menu`, `date`, `kitchen` (`home` or `away`), `headCount`, `cooks`, `amounts` (how much a person said to make of a dish), `courses[]`, each `{ id, name, serveAt, dishes: [recipeId] }` with only the dishes being made, `choices` (by recipe, then choice: the option chosen, or head counts per option for a split choice; numbers only, never names), `adaptations[]` (each an override: `recipe`, `path`, `value`, `reason`), `extraRows[]`, `pins` (recipe id to commit). How a plan becomes a timeline is in `docs/timeline.md`. |
| `cooks/<id>.json` | What happened: `menu`, `date`, `away`, `headCount`, `courses[]` with planned and real serve times, `choices`, `adaptations[]` without their reasons, `pins`, `steps[]` with planned and real times and status, `probes[]` with full curves, `gaps[]` (planned but never recorded), `photos[]`, `feedback[]` (each with `by`, `target` level and id, `text`), `hearts[]`. It does not name the private plan. |
| `pictures/pictures.json` | Who took each picture that is not the household's own, one for a recipe at most: `recipe`, `title`, `author`, `licence`, `source`. The picture is `pictures/<recipe>.jpg`, 1080 by 720, with a small copy, 480 by 320, at `pictures/<recipe>-small.jpg`. The build refuses a picture with no credit, a credit with no picture, and a licence that forbids changes or commercial use (D445). |
| `config/categories.json` | The two editable lists. Until it exists, they are the names the recipes and menus use. Filing something under a new name adds it (D321). |
| `config/cupboard.json` | What was seen in the cupboard, and on which day. Schema: `schemas/cupboard.schema.json`. `alsoCalled` lists what recipes call the same thing. The shopping list says to look for it (D540). What is changed in the app since is in the private store (D900). |
| `config/alerts.json` | Every alert timing in section 4.7. |
| `config/food-safety.json` | Lives in the data repository with the other `config/` files; a change to it is a person's own edit, shown with its before and after. The minimum safe core temperature for each kind of food, keyed by a short name (`poultry`, `pork`), with its source. A probe says which food it is in with `food`. A probe target below it is refused, and no AI proposal can lower it (rule 6). A minimum can have `holdMinutes`, how long the food has to stay there: the step is not finished until it has. A food can have `sear: true` in place of a minimum, for a whole cut that is safe once its outside is cooked. A probe in it can then have any target, but only after a step of the same recipe that lists the food in `sears`. No adaptation or proposal can remove that step, and a captured recipe that uses such a food is always flagged, because the app cannot tell a whole joint from a rolled one. It can also hold `hotHolding`, the lowest temperature for food kept hot. Sam confirms the values before first use; until then the file ships with none and every probe step must carry its own `safeMinimum`. |

Every shape has a schema in `schemas/`, and the shapes are Proposed. A plan and a kitchen have schemas even though they are not stored in the repo. They hold `headCount`, not `people`, because `people` is the private list and the privacy check refuses that word in public data.

### 6.2 Rules that make reuse work

- **References, never copies.** Improving the carrots changes one file; every dish and menu using them gets it.
- **"Used in" is computed** from an index built at publish time, never stored.
- **Adaptations are overrides.** A plan records "in this meal, recipe X, step 3 target is 45, not 48". The master is untouched unless the change is folded back after the debrief.
- **A cook pins versions.** It names the commit of each recipe it used, so an old record still describes the recipe as it was.
- **Feedback has a target**: the menu, a course, a recipe, or one step.
- **A part exists only where it has its own timing or would be reused.** Carrots, yes. Salt, no.
- **The app refuses a recipe that contains itself**, directly or through another.
- **A course is not reusable by itself.** Reusing one means copying its list of references.

### 6.3 Private store (behind the Worker, never committed)

- `kitchen`: equipment list (`schemas/kitchen.schema.json`).
- `household`: `people`, `groups`, `preferences` (person or group, kind of choice or recipe id, option, where it came from), `needs` (`schemas/household.schema.json`).
- `drafts` and `proposals` awaiting confirmation.
- `plans`: every plan, before and after its meal (D47), with who is coming beside it (`schemas/coming.schema.json`), which shopping lines are already in the house, how much of each has been sent to the shopping list, what each took of spare food, what each is keeping in the freezer, and what somebody looked for in the cupboard and has to buy.
- `spare_food`: food in the house that no meal needs, by item and amount.
- `freezer_things`: what is in the freezer, one row for each thing (section 4.2b).
- `cupboard_things`: what has changed in the cupboard since the public list was made, one row for each thing (section 4.2c).
- Live cook state, and every cook that has ended and was kept (D731). A kept cook becomes a public cook record, with counts and no names, only if somebody publishes it. A deleted one is hidden (D734).
- `devices`: signed-in devices, for revoking.

## 7. Interfaces (all Proposed)

The full contracts, with payloads, for every internal and external boundary are in `docs/interfaces.md`. In outline:

- **Core library** (`packages/core/`): pure functions shared by the site, the Worker and the assistant's tools. No network, clock or storage.
- **Site to Worker**: HTTP under `/api/v1`, plus a WebSocket for the live cook.
- **Voice assistant to Worker**: a remote MCP server with tools to read and change the live cook and to save drafts and proposals. No tool confirms, deletes or reaches the house.
- **Home Assistant to Worker**: readings pushed in, with their own secret.
- **Worker to Home Assistant**: one empty webhook call; Home Assistant then fetches the sentence to say.
- **Worker to the model API, to GitHub, and to phones through Apple's push service.**
- **Web screens to the Swift frame**: a small versioned bridge for notifications, speech, Reminders and keep-awake.
- **Recipe pages** with schema.org markup, and plain text.
- **Data files**, each with a JSON Schema.

## 8. Home Assistant (outside this repo)

- **Out:** during a cook, an automation posts each probe and oven reading to `POST /ingest/readings`, and at least once a minute while a cook is active so the Worker can tell silence from a fault.
- **In:** the Worker calls one Home Assistant Cloud webhook with an empty body, when a home cook starts or ends and when there is something to say. The automation then asks the Worker what is going on (`GET /ingest/status`, `GET /speak/next`) and says the returned sentence on the kitchen speaker using its announce feature. Unverified: that Sam's subscription provides this webhook.
- **Ovens:** while a cook is active, an automation asks `POST /ovens/next` every few seconds, does what it is given, and reports to `POST /ovens/:orderId/result`. It checks the oven, mode and temperature again for itself.
- Not yet in place when this was written: a local integration that reads the probes into Home Assistant. It must be installed first.

## 9. Screens

The prototype is the reference for layout and wording: `docs/prototype/` (source) and the live version linked from its README. None of its code is reused.

| Screen | Prototype file | Notes |
|---|---|---|
| Home | `Home.dc.html`, iPad `PadHome.dc.html` | |
| Week, days | `Week.dc.html`, iPad `PadWeek.dc.html` | On iPad, days and shopping are one screen. |
| Week, shopping | `Buy.dc.html`, iPad `PadWeek.dc.html` | |
| Where you are in a meal | `MealNav.dc.html` | On every screen of a meal. |
| The bar on a phone | `TabBar.dc.html` | Two groups with a line between: Home, Recipes, Add, Ideas, then Week, Cook, with Add marked as the main action (D202). |
| Recipes | `Library.dc.html`, iPad `PadHome.dc.html` (Recipes tab) | |
| Menu, choose | `Main.dc.html` | |
| Adjust | `Adjust.dc.html` | |
| Plan | `Timeline.dc.html` | |
| Shop | `Shop.dc.html` | |
| Cook | `Live.dc.html`, iPad `Pad.dc.html`, HomeView `HomeView.dc.html` | On iPad, plan and cook are one screen. |
| Debrief | `After.dc.html` | |
| Dish | `Dish.dc.html`, `Trifle.dc.html` | |
| Dish made of parts | `Part.dc.html` | |
| Kitchen, People | Not in the repo | Private. Live prototype only. |

Not designed: iPad layouts for People, Kitchen, Menu, Adjust, Plan (before a cook), Shopping, Debrief and Add a recipe. Apply the list-and-detail rule. Portrait iPad is not designed.

## 10. Look

Tokens: `docs/design-system/tokens.json` (colour for light and dark, type, spacing, radii). Generate CSS variables from this file; do not copy values into components. The prototype uses the light values directly.

The look is "Recipe tin" (Sam, 30 Dec 2026, D480): index cards with coloured tabs, kept in a tin. `docs/stories/recipe-tin-look.md` says what of it is built.

Principles: a soft green ground so a kitchen screen never glares, with cards that sit on it by their shadow; one accent colour, raspberry, for the primary action and the "now" marker; one rounded typeface that travels with the app, and a handwriting face for the household's own notes only; touch targets at least 44px, and at least 64px on cook screens for wet or floury hands; status is never shown by colour alone.

Patterns to build as shared components: step row with status, timer row with steps, probe tile, temperature plot, assistant card, hand-off card, proposal (before and after, with reason, accept and reject), carry-on card, menu with nested courses and dishes, appliance tag, "not recorded" flag.

## 11. Repo layout and toolchain (Proposed)

```
packages/core/      pure logic, shared; imports nothing from the other two
packages/site/      src/components/ (shared pieces), src/screens/ (one folder each, layout only), src/styles/ (generated from the tokens)
packages/worker/    api/, live/, mcp/, store/, assistant/, adapters/
app/                the Swift frame: one web view, the bridge, permissions; no screens
schemas/            JSON Schemas
tests/              fixtures are invented; tests never read the data folders
docs/               spec.md, design-history.md, timeline.md, stories/, prototype/, design-system/
```

TypeScript for the site, Worker and core; Swift for the frame; Vite and Preact for the site; Cloudflare Workers with Wrangler; Vitest and Playwright for tests; npm workspaces. The full list, the reasons, the workflows and what merging to `main` deploys are in `docs/stories/pipeline.md`.

Offline (Proposed): the site registers a service worker that keeps the app's own files and the recipes of the cook in progress. It never answers for the API. A loaded cook keeps counting its timers and showing its steps without signal; marks made offline are shown at once, queued and sent on reconnect, and the Worker's order wins if two devices disagree. Everything else that changes a cook (moving it, adding a timer, typing a temperature, finishing) needs the network, because doing it twice is not harmless (D130). Notifications and the speaker need the network.

## 12. Build order

Sam, 28 Dec 2026: build the whole design in one go, then show Laura. The order, with device risks first, is in `docs/stories/slice-1.md`:

- **A.** The pipeline.
- **B.** The parts that might not work on real devices, each as small as lets its device test run: a recipe page, the live connection and sign-in, the current-and-next page, the Swift frame and its bridge, one timer notified and spoken, the Reminders hand-over, the voice connector, the house endpoints.
- **C.** Everything else: schemas, the timeline, the screens, the assistant, shopping, house integration, people, debrief, voice tools, the Christmas data.

The order inside one go is Proposed by Claude and was put to Sam on 28 Dec 2026.

## 13. Unverified, and the test for each

| # | Question | If the answer is no |
|---|---|---|
| T1 | Does HomeView's Safari keep a page updating, and what is its screen size? Does recipe markup trigger its cooking mode? | HomeView shows a page that reloads on a timer, or falls back to the built-in cooking mode. |
| T2 | Does the app speak a timer with the phone locked, throughout a cook of several hours? | The notification, with its sound, and the kitchen speaker carry it; speech only while the app is open. |
| T3 | Do local and pushed notifications arrive on time on a locked phone and iPad? | Expected to work. If pushed ones lag, lean on local scheduling and the speaker. |
| T4 | Does the app add a 39-line list to Reminders, in order, with quantities? | Expected to work. Otherwise the list is copied as text. |
| T5 | Do Claude and ChatGPT call the MCP server in voice mode, how fast, and will each start a timer by voice? | Fallback: the plain-text state page the assistant is asked to re-read. |
| T6 | Do the probes reach Home Assistant, and is Bluetooth range from the kitchen enough? | A Bluetooth proxy near the kitchen. |
| T7 | Is the Home Assistant Cloud webhook available on Sam's subscription? | No speaker fallback until another content-free route is found. |
| T8 | How long does a committed recipe take to appear on the site? | Built whatever the answer (D201): a signed-in device shows what the Worker holds now over what the site was built with. |
| T9 | Can the app open Claude or ChatGPT with a request already written, for starting a voice conversation about the cook? | The app shows the sentence to say or paste. |
| T10 | Does one announcement on the kitchen speaker work over music at a set volume, and is the delay tolerable? | Tune `config/alerts.json`, or drop the speaker fallback. |

## 14. Open items

Needed from Sam before the part that uses them:

- An API key for the in-app assistant. The provider and cap are chosen (D110). Until there is a key it returns a fixed example reply behind the same interface.
- Confirmation that preferences and needs are private (built that way meanwhile).
- Sam's view on the proposed toolchain and on building device risks first.
- Kitchen details the planner needs: shelf and tray capacity per oven, hob burner count, tin sizes.

Not recorded, and marked as gaps in the data rather than guessed:

- Christmas 2026: the starter, the puddings other than the trifle, and five details of the trifle (listed in `recipes/trifle.json`). Laura will supply these. Do not ask Sam again.
- Christmas 2026: the gaps listed in `docs/christmas-dinner-2026.md`.

Small choices left open: the starting contents of the two category lists.
