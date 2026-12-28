# Decisions

The decisions in force, each with why it was made and what it replaced. This is the current picture. What changed along the way is in `design-history.md`. An earlier, longer history was cut down because the repository is public. All dates are 28 Dec 2026, the day the design was worked through.

**Status** is one of: **Sam** (he said it or signed it off), **Sam, shape proposed** (he stated the need; the way it is met is Claude's proposal, not yet reviewed), or **Proposed** (Claude's default, never explicitly confirmed).

A new decision is added here before it is built (development rule 17.6). A decision that reverses one of these needs Sam.

## Product

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D1 | Build from scratch, not on an existing recipe app. | Sam's choice; the planning, live data and feedback loop are not what existing apps do. | Sam | |
| D10 | (Replaced by D57.) A website first; a thin native iPhone and iPad shell later. | Speed, and HomeView can only open a web page. | Sam | |
| D5, A2 | Store only the recipe extracted from its source, rewritten in our own words with a link, plus amendments from cooking it. Originals are not stored. | Sam's choice. Own words and a link also keep a public repo clear of copied text. | Sam (own-words part Proposed, never objected to) | |
| D6, D39 | Menu, course, dish, part. Dishes and parts are both recipes, the one reusable unit, referred to and never copied. | Christmas had a starter, a main and several puddings. Sam: even how long to steam the carrots is worth perfecting and reusing, and the whole meal matters too. | Sam, shape proposed | A flat list of dishes under a menu |
| D7, D33 | Feedback is stored and feeds the next time. It is mainly a conversation with the assistant, which proposes recipe changes shown as before and after. The screen keeps a heart, a one-line note and food photos. | This is how Sam and Laura already work: they talked a test run over with an assistant and had it update the method. Getting that back into the data had to be clear. | Sam | A feedback form |
| D32 | A heart per person, and feedback. No ratings. Browse by type of meal and time of year. | Sam: "it just needs a heart and feedback". Cuisine and appliance were dropped as categories; ingredients and time are found by search. | Sam (one heart each is Claude's reading) | Five categories and ratings |
| D37, D42 | A meal runs choose, adjust, plan, shop, cook, debrief. Adjust and shop are optional; any step can be reached at any time. | Sam asked for an adjust step before the plan, then asked what happens if he doesn't want to adjust or shop. | Sam (the general "any order" rule is Claude's reading of two comments) | A fixed sequence |
| D30 | Each occasion has its own plan. The assistant adapts recipes for that meal; the app does the arithmetic, flags clashes and holds food-safety limits; the user confirms. Masters change only if a change is folded back. | Sam: adapting a recipe and method for a specific meal needs an LLM. Keeping the master untouched means one odd Christmas doesn't rewrite the recipe. | Sam | |
| D38, D44 | Home is separate from Recipes and never lists everything. It shows one thing in progress, what is waiting, and "Up next": planned meals first, then ideas for the time of year. | Sam: the Recipes screen "will rapidly fail once the number of menus increases", and "Right for now" should be combined with what is planned. | Sam, shape proposed | One Recipes screen |
| D40 | People and groups hold preferences; recipes hold named options with times; a plan counts who wants what and splits quantities and timers. Allergies and diets are hard rules. | Sam: different people at one table like the same thing cooked differently, and this should be captured and collected. | Sam, shape proposed | |
| D43 | The cook is one screen showing everything going on. On a phone each timer opens its steps in place. | Sam: the cook should show everything; a separate one-dish stepper "implies it's a separate step". He then chose steps opening inside the timer. | Sam | Separate "cook mode" and "live" screens |
| D45 | iPhone and iPad have the same functionality. The iPad lays it out for a bigger screen and is the kitchen display during a cook. | Sam corrected an earlier split that made some things phone-only: "They should both have the same functionality." He expects to choose and talk on the phone and to watch the whole plan on the iPad, which he called critical for complex meals. | Sam, layouts proposed | Device-specific roles |
| D46 | HomeView shows the current step and the next step. | Sam's instruction. | Sam (probe readings and a Done button on it are Claude's additions) | A full recipe page |
| D11, D33 | Shopping goes to the Reminders list named "Shopping". | Sam's instruction. | Sam | |
| D13 | Photos of food can be stored. Not people. | Sam corrected himself: "This is just photos of the food." | Sam | A private photo store |
| D16, D17 | Timers are built in, each says what it means, and all are tied to the eat-at time. | Sam finds setting timers by voice through Siri and Alexa irritating. | Sam | |
| D29 | Away mode: a generic kitchen, typed temperatures, phone alerts only, nothing sent to the house. A home cook that loses house data behaves the same and says so. | Sam: the app must be usable when the house's infrastructure isn't present. | Sam | |

## Assistants

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D41 | The app has its own assistant for text jobs (adjust a meal, add a recipe, debrief into proposals, preferences, a question about a step), called through the Worker with a key only the Worker holds and a spending cap. | Sam asked whether the app could query the LLM directly, after trying a prototype where each job meant leaving the app. Earlier he had said hand-offs must be seamless "or we're expecting users to know too much". | Sam | D20 and D24's "no AI in the app" |
| D24, A9 | Voice while cooking stays with Sam's and Laura's own Claude or ChatGPT app, connected to one MCP server on the Worker that lets it read and act on the live cook. | They already pay for both and use voice mode today. Building voice into the page would be a separate, larger piece of work: when checked, Claude's API pricing listed no voice interface, and OpenAI's has one. | Sam | A built-in voice assistant |
| D24 | Unconfirmed steps are chased: the app asks, and the assistant is told about them first. | Sam: "It should check in if it hasn't been told of a milestone being missed." | Sam | |
| D36 | Every route to the voice assistant uses one hand-off card: where you are going, what it already has, what you come back to. | Sam: "The handoffs need to be very clear for the user." | Sam | |
| — | Nothing from either assistant is saved without a person confirming it. Arithmetic and food-safety limits come from the app. | Misread quantities at capture and wrong numbers while cooking are the main risks of using an AI here. | Proposed, repeated in every walkthrough without objection | |

## Architecture and operations

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D25 | (Hosting of the site changed by D60.) Static site on GitHub Pages plus a Cloudflare Worker, built so the live part could move to a machine in the house later. | Same shape as Sam's other app; no server to run; the site needs no sign-in, which is what lets HomeView open it. | Sam | |
| D2, D26 | The repo is public. The kitchen equipment list is kept behind the Worker and never committed. The child's name stays out of anything public. | Sam is content for recipes and feedback to be public, but chose to keep the kitchen list private. | Sam | D22's "everything public" |
| D40 | People's preferences and needs are private, behind the Worker. Public cook records carry counts only. | These are named people's tastes and possibly their health, in a public repo. | Proposed, not confirmed | |
| D23 | Confirmed recipes and other data are committed straight to `main` by the Worker, after schema validation. | Data, not code; fast; matches how Sam's other app handles bot-written data. | Sam | Data through pull requests |
| A8, D27 | Probes and ovens report to Home Assistant, which pushes readings one way to the Worker. The app never controls an oven. | The probes have no open interface and a web page has no Bluetooth; Home Assistant can read the probes locally. One-way push means nothing outside the house can call in and no house token leaves. | Sam | |
| D28 | If no device reports speaking an alert within about 10 seconds, Home Assistant says it once on the kitchen speaker. The Worker triggers this with an empty webhook call; Home Assistant fetches the words. | Sam's idea, for when the phone can't talk, with his warning that it must be tuned "so it doesn't become irritating". Hence kitchen only, action timers only, merged within 30 seconds, repeats at 2 and 5 minutes then stops, an off switch, and a log for tuning. | Sam ("we can change it later") | Phone alerts only |
| D35 | Code is split into modules by job; nothing in one file; maximum reuse; nothing hard coded or one-off. | Sam's rule for the build. | Sam | |
| D4 | Development follows Sam's standing rules (`docs/development-rules.md`). | Same rules as his other apps. | Sam | |
| D34 | (Replaced by D51, D52 and D57; see `stories/slice-1.md`.) Build order: a first slice that proves the risky parts on real devices, then recipes and browsing, plans, cook, the in-app assistant, shopping, the house, debrief, the voice server, the native shell. | Sam pointed out that none of the open questions can be validated without a build, so the first build exists to let them be tested. | Proposed (Sam saw an earlier order and did not object) | "Tests first, then build" |
| D12 | Design came first: design system, user journey, prototype, using Christmas dinner. | Sam's instruction. | Sam | |

## Decisions not yet made

See `docs/spec.md` section 14: the model provider, key and cap; confirmation that preferences are private; one heart each or shared; the starting category lists. And section 13 for everything that depends on an untested device behaviour.

## Added 28 Dec 2026, after the independent review

| # | Decision | Why | Status |
|---|---|---|---|
| D47 | Plans and live cooks are private, held by the Worker. Only recipes, menus, photos of food and finished cook records are public. | A plan in a public repository announces a future date and whether the household is away. Sam: "plans and live cooks should remain private." He also said they are not sensitive, so this can be relaxed if it ever makes something hard; it does not. | Decided by Sam |
| D48 | The HomeView signs in like any other device and may hold the household's sign-in. | Sam: "it may." It lets the HomeView's Done button work. | Decided by Sam |
| D49 | An agent writes every workflow, including the deploy workflow. Sam still merges workflow changes. The deploy secret sits in an environment only `main` can use. | Sam: "Yes. It must. It should be based on the rules from the Cartref app." This sets aside rule 3.5 for the Cloudflare deploy token in this repository; rule 3.3 is unchanged. | Decided by Sam |
| D50 | Checks run on GitHub's free hosted runners. | Sam's instruction. His stated reason was that the repository is private; it is public, and the runners are free for that reason instead. Rule 15.3 forbids a self-hosted runner on a public repository. | Decided by Sam, reason corrected |
| D51 | Build the whole design in one go, then show Laura. No reduced first version. | Sam: "We should just build it in one go and show it to Laura for feedback." | Decided by Sam |
| D52 | Inside that one go, build the parts that might not work on real devices first. | A failed device test should change the design before much depends on it. Costs no extra time. | Proposed by Claude, put to Sam 28 Dec 2026 |
| D53 | Toolchain: TypeScript, Vite and Preact, Cloudflare Workers with Durable Objects and WebSockets, Vitest, Playwright, npm workspaces. Detail in `stories/pipeline.md`. | Sam asked for a recommendation. | Proposed by Claude, put to Sam 28 Dec 2026 |
| D54 | Devices sign in once with the household code and then hold their own revocable token; the live connection uses a one-use ticket; the house's secret is limited to four requests. | The first design contradicted itself (a stream that could not carry the sign-in; a HomeView with a Done button and no sign-in). | Proposed by Claude; needs independent review |
| D55 | What the cook asks for aloud during a live cook applies at once, marked as made by the assistant, with one-tap undo. Everything else from an AI is a proposal. | "Start a ten minute timer" cannot wait for a tap with hands in a roasting tin. | Proposed by Claude |
| D56 | The design history is kept only as a short record of what changed and why. | Sam: "Scrub the design history file to protect the information and only maintain the relevant information." | Decided by Sam |
| D57 | On iPhone and iPad the app is a native Swift app from the start, built as a thin frame around the web screens, released through TestFlight. Replaces "web first, native shell later". | Sam asked why not build in Swift, then whether it could start as a thin client for rapid iteration; told it needs signing and TestFlight: "This is easy. We already release via TestFlight several apps." The web's weak points (alerts on a locked phone, background speech, Reminders) are this app's core job; a thin frame fixes them while screens still ship by merging. | Decided by Sam; the bridge design is Proposed |
| D59 | Free-text notes and feedback are private unless ticked on a "this will be public" screen when a cook is finished. | A machine cannot tell whether a sentence names a person or a diet. Found by the second review. | Proposed by Claude |
| D60 | The Worker serves the site's files, so the app has one origin of its own. No GitHub Pages. | Pages sites on one account share an origin, which would expose sign-in to Sam's other sites. Sam: he will sort a domain another day and wants the build to start; this needs no domain. | Proposed by Claude |
| D61 | Recipes, menus, finished cook records and photos live in a separate public data repository. Replaces D23's "straight to `main`". | Sam: "recipes should sit in a data repo. yes." The Worker's token then cannot touch code. | Decided by Sam |
| D62 | An independent review is recorded as `9.1 PASS <commit>` by an account with write access, with the findings linked. | Sam had no preference on reviewer accounts. With one account this records the review; it cannot prove who did it. | Proposed by Claude |
| D63 | The Christmas record may say a dish was gluten-free. | Sam: "this is fine." | Decided by Sam |
| D58 | No Web Push and no Reminders Shortcut. Notifications are local and Apple push; Reminders is written directly. In a plain browser those features say they are not available. | The frame does both properly, and two routes for each would double the testing. | Proposed by Claude |
| D64 | The scaffold, the checks and the workflows arrive in one pull request, not two. | Sam wants the build as fast as possible, and until the pipeline is live each of his merges holds everything up. | Proposed by Claude |
| D65 | The pipeline merges pull requests itself, one at a time, with merge commits, and tests `main` in full after each. GitHub's automatic merge is not used. | GitHub starts no push workflows after a merge made with the built-in token, so an automatic merge would never deploy. Testing between merges replaces bringing every branch up to date first, which would need a new review each time. Merge commits, because squashing a branch makes the ones stacked on it conflict. | Proposed by Claude |
| D66 | Every code change is independently reviewed before it merges. `docs/review-paths.json` lists what is exempt instead of what is covered. | Sam: "Get an independent agent to review all the code." Listing the exemptions means a new folder is covered from its first file. | Decided by Sam; the list's form is Proposed |
| D67 | The site uses Vite's own JSX support, without Preact's Vite preset. | The preset pulled in packages with known vulnerabilities on 28 Dec 2026. It is only needed for hot reloading. | Proposed by Claude |
| D70 | Data is validated with `@cfworker/json-schema`, which interprets the schemas, instead of validators compiled at build time. Types are generated from the schemas. | Workers refuse to run generated code. Interpreting needs no build step, and each shape is still defined once. | Proposed by Claude |
| D71 | A plan lists its dishes by course, each with a serve time, and holds `headCount`. Replaces a flat `included` list and `people`. | One list says what is made and when. `people` is reserved for the private list by the privacy check. | Proposed by Claude |
| D72 | A cook record leaves out the plan's id and the reasons for adaptations. | It is public. A reason is free text and could name a person or a diet, and the plan is private. | Proposed by Claude |
| D73 | An adaptation cannot lower or remove a safe minimum. A probe with a target must have a safe minimum, name its food, or both. | Food safety comes from the data, never from an AI (spec section 2, rule 6). | Proposed by Claude, from the independent review |
| D74 | The method in `timeline.md` was completed while coding it: see "Settled while building" there. | The written method left cases open that the code has to decide. | Proposed by Claude |
<<<<<<< .merge_file_DSXlhk
| D80 | Only one cook can be active at a time. | The house, the kitchen speaker and "the current step" all need to know which cook is meant without asking. | Proposed by Claude |
| D81 | A voice assistant identifies itself by a page on its own domain. Anyone registering a new client with the connector is refused. | Open registration would let a stranger write to the store. Claude's and ChatGPT's documentation say both support this way; neither has been tried. | Proposed by Claude |
| D82 | There is no `MCP_SIGNING_KEY`. The sign-in library stores tokens as hashes instead of signing them. | One less secret to create and change. | Proposed by Claude |
| D83 | The household code has one limit on wrong guesses, shared by the app and the voice connector. Someone guessing can therefore keep the household from signing in a new device for a while; devices already signed in are not affected. | Separate limits would double the guesses. | Proposed by Claude |
| D84 | A timer that nothing hands over to is announced when it starts, once and without being chased. | Otherwise nobody is told to start it. There is nothing to confirm until it ends. | Proposed by Claude |
=======
| D100 | Who is coming to a meal is stored beside its plan, by id, and never in it. Saying who is coming sets the plan's head count and its split choices. | A plan turns into a public cook record, so it must never hold a name (D47, spec section 2 rule 2). | Proposed by Claude |
| D101 | A recipe that does not say what it contains is flagged for anyone with a need, as "doesn't say". It is never treated as safe. | Silence is not evidence. The cost is more flags until recipes record `contains` and `diet`. | Proposed by Claude |
| D102 | Private documents carry a revision, and a save from an old copy is refused. | Two people plan the same meal on two phones; the last to save must not wipe out the other's change unseen. | Proposed by Claude |
>>>>>>> .merge_file_6rDOuN
