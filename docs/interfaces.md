# Interfaces

Every boundary in the system, internal and external. All of it is **Proposed** (written by Claude on 28 Dec 2026 to make the design buildable; not reviewed by Sam, and the security-sensitive parts need independent review under rule 9.1 before they merge).

Rules for every contract here (development rule 11.6):

- A JSON payload carries `"v": 1`, except where the address already gives the version (`/api/v1`): most request bodies there leave it out, and a missing `v` means 1. A reader ignores fields it does not understand.
- Within a version, changes are additive only. Anything else is a new version served alongside the old.
- Each contract has fixtures in `tests/contracts/<id>/` and a contract test on both sides of the boundary.
- Times are ISO 8601 with offset. Temperatures are degrees Celsius. Durations are minutes unless named otherwise.

## Map

| Id | Boundary | Kind | Section |
|---|---|---|---|
| I1 | Screens and components to core library | Internal, function calls | 1 |
| I2 | Site to Worker | Internal, HTTP and a WebSocket | 2 |
| I3 | Voice assistant to Worker | External, MCP over HTTP | 3 |
| I4 | Home Assistant to Worker (readings) | External, HTTP in | 4 |
| I5 | Worker to Home Assistant (speaker nudge) | External, HTTP out, then in | 5 |
| I6 | Worker to model API | External, HTTP out | 6 |
| I7 | Worker to GitHub | External, HTTP out | 7 |
| I8 | Worker to phones (notifications) | External, Apple push and local notifications | 8 |
| I9 | App to Reminders | External, EventKit through the bridge | 9 |
| I13 | Web screens to the Swift frame | Internal, versioned bridge | 13 |
| I10 | Site to browser speech | External, System speech through the bridge; browser speech elsewhere | 10 |
| I11 | Recipe pages to HomeView and any reader | External, HTML with schema.org markup, and plain text | 11 |
| I12 | Data files | Internal, JSON Schema | 12 |

## 1. I1: core library

`packages/core/` is pure: no network, no clock, no storage, no DOM. Time and data are passed in. The site, the Worker and the MCP tools all call the same functions, so a rule is written once.

| Function | In | Out |
|---|---|---|
| `hasFixedAmounts(recipe, parts?)` | a recipe, and every recipe it is made of | Whether its amounts stay as written however many are eating: its own `fixedAmounts`, or, when it does not say, whether a step of it or of a part names a tin that shapes the food (`packages/core/src/data/whole-words.json`). `planIngredients`, `shoppingList` and `buildTimeline` all follow it |
| `howMuchToAsk(plan, recipes)` | a plan, and every recipe | One `{ recipe, keys[], likely, answer }` for each dish with an amount that can change: the ingredients it can be sized by, each with as much as this meal uses if nobody says, the answer to offer first, and what was said (`amounts` in the plan), or `undefined` if somebody has still to be asked, which includes an answer in a unit the recipe no longer uses. Empty when there is nothing to ask |
| `howMuchProblems(recipe, wanted)` | a new recipe, and `{ by: "people", people }` or `{ by: "ingredient", item, quantity, unit? }` | What in it does not fit how much the person asked for, to send back to whoever wrote it. Empty when it fits. For every way of writing a new recipe |
| `validateRecipe(json, context?)` | any; `context` is `{ recipes, foodSafety }`: a map of the other recipes, and the contents of `config/food-safety.json` | `{ ok, errors: [{ path, message }] }`. Checks `schemas/recipe.schema.json`, then what a schema cannot express: ids are unique; every `after`, `uses`, `stage`, `when` and `repeat.with` names something that exists; a timer is longer than 0; a range is the right way round; a hold's `maxMinutes` is no less than its `minutes`; no probe `target` is below its `safeMinimum`; a recipe has at most one repeated run, of neighbouring steps. With `recipes`: every part and `part-id/step-id` exists, and no recipe contains itself. With `foodSafety`: a probe that names its `food` is not below that food's minimum, or comes after a step that `sears` it if the food's rule is to be seared, and an unknown food is refused. **Without `foodSafety`, a probe that names a food and has no `safeMinimum` is refused**, so a caller that forgets the table cannot pass an unchecked target. Every rule has a broken recipe in `tests/fixtures/core/invalid-recipes.json` |
| `validateMenu`, `validatePlan`, `validateKitchen`, `validateCook`, `validateCategories`, `validateAlerts`, `validateFoodSafety` | any, and the same `context` | the same shape. With `recipes`: the dishes, choices and options a menu or plan names exist, and each adapted recipe is still valid and no less safe |
| `valueAt(document, path)`, `withValueAt(document, path, value)` | a recipe or plan, and an adaptation's path | the value there, or `undefined`; and a new document with it changed, or `undefined` if the path leads nowhere. `null` removes; an object with a new id adds |
| `resolveRecipe(id, recipes)` | id, map | `{ ok: true, resolved: { recipe, path, parts[] } }`, with parts filled in, in order; or `{ ok: false, errors }` for a missing part or a circle |
| `buildTimeline(plan, recipes, kitchen, options?)` | plan, map, the home kitchen or `genericKitchen`; `options` is `{ foodSafety }` | `{ ok: true, timeline: { steps[], prep[], canGetAhead?, notices[] } }` or `{ ok: false, errors }`. `steps` have times, worked back from each course's serve time, with adaptations applied. `prep` is the unscheduled day-before and morning list. `notices` say what the plan assumed. Row shape: `TimelineStep` in `packages/core/src/timeline/types.ts`. Method: `docs/timeline.md` |
| `prepBlocks(prep)`, `startPrep(block, { at, kitchen, others? })` | `prep` from `buildTimeline`; a block, when it was started, and the steps already on the clock | `[{ id, when, steps[] }]`, the prep that is started together; and that block's steps with times, in the same shape as `steps` from `buildTimeline`. `others` keep their equipment, probes and times |
| `planIngredients(plan, recipes, options?)` | plan, map | `{ ok: true, ingredients[], notices[] }`: every ingredient of every dish, scaled, with each option's share, and the plan's notices. Replaces `splitByPreference` |
| `previewIngredients(plan, recipes)` | plan, map | The same as `planIngredients` without checking that the meal is safe or can be saved. Only for showing amounts on a screen, which has no food-safety table |
| `findClashes(steps, kitchen, options?)` | steps, kitchen; `options` is `{ cooks, now }` | `clashes[]`, each `{ kind, severity, stepIds, equipment?, minutes?, message }`. `severity` is `clash` or `warning`; `message` is ready to show. Kinds are listed in `docs/timeline.md` |
| `shift(steps, minutes, options?)` | steps; `options` is `{ fromStepId, marks, underWay }` | new steps. Every step starting at or after `fromStepId` moves, with when it is due. A marked step never moves. A hold under way lasts until what follows it. Call `findClashes` on the result |
| `cookTimes(cook, readings, now)` | `{ steps, marks, planned, kitchen }`; what each probe has read since a time; the time | `{ steps, estimated, unprompted, behindMinutes, problems }`: when everything in a running cook will really happen. Worked out afresh from the plan each time and never stored. Worked examples: `tests/fixtures/core/live-cook-times.json` |
| `isBeingHeld(stepId, cook, now)`, `neededBy(step, steps)` | | whether what a step cooked is now resting or kept warm; when the plan needs a step to end |
| `jobsOf(steps, { timeOf, isListed }?)`, `inTimeOrder(steps)` | steps of a plan or a cook; the time to list each by, and which to list | `[{ recipeId, topic?, steps[] }]`: the steps that are done as one job, soonest job first (`docs/timeline.md`, "Jobs"); and the steps by when they start, with those that start together in the order of their jobs. No time changes |
| `startsAlone(step, steps)` | a step and all of them | whether a timer starts with nothing before it to announce it, so its own `text` has to be announced |
| `forecast(readings, target)` | `[{ at, value }]`, number | `{ eta, ratePerMinute, confidence }`, with `confidence` `low` or `high`, or `null` with too few readings, too early in the climb, or not climbing. Method and evidence: `docs/forecast.md` |
| `hasArrived(readings, aim)`, `forecastArrival(readings, aim)` | `aim` is `{ target, hold?: { minimum, minutes } }`, as on a step's probe | Whether food is ready, and when it will be, as `forecast` gives it. With a `hold` it has to reach its target and also stay at the minimum, or above it, for that long without dropping. Only readings count, never the time since the last one |
| `scheduleDrift(forecast, step)` | a forecast and the timeline step it is for | minutes behind, or negative when ahead |
| `endStepAt(steps, kitchen, { stepId, at, marks })` | steps, and when one of them really ended or is forecast to end | new steps, re-timed around it. A marked step never moves. Holds give up spare time first, and nothing is moved to hide a problem: call `findClashes` on the result |
| `shoppingList(plan, recipes, options?)` | plan, map; `options` is `{ foodSafety }` | `{ ok: true, lines[] }`, each `{ id, text, item, quantity?, unit?, amounts[], pack?, optional, recipeIds[], dishIds[] }`. The same item and unit is one line; different units stay apart. `id` does not change when the plan is rebuilt. `text` is what goes to Reminders |
| `cupboardFor(line, cupboard, { today, meals? })` | a shopping line; `config/cupboard.json`; the day, and who eats at the meals that still need it | what to go and look for, `{ seenOn, things: [{ text, dateOnLid?, isDatePast, note?, seenOn? }], checks? }`, or `null`. Matched by name as for `frozenFor`, or by `alsoCalled`; `packages/core/src/data/cupboard-words.json` has the words that mean fresh. Nothing `unconfirmed` is matched. `checks` is as from `checksFor` |
| `cupboardList(cupboard, { today, meals? })` | `config/cupboard.json`; the day, and who is eating | all of it, `{ seenOn, things: [{ name, alsoCalled?, brand?, pack?, count?, dateOnLid?, isDatePast, note?, seenOn? }] }`. Nothing `unconfirmed`, and nothing whose names or note say that somebody eating cannot have it. What is left has not been checked for anybody |
| `keptCupboard(list, changes)`, `cupboardNow(list, changes)`, `listedAs(list, id)` | `config/cupboard.json` or `null`; what was changed since, `[{ id, revision, item, gone }]` | `{ checkedOn, things, ranOut, gaps }` for the screen, each thing with an `id` and a `revision`; the two put together in the shape of the list, or `null` when nothing was ever listed; and whether an id is an `item` or a `gap` of the list. A thing on the list has an id made from its name, make and size, and revision 0 until it is changed. A thing with `seenOn` was seen on that day and not on `checkedOn` |
| `shoppingAcross(meals, { spare?, eating?, frozenFor?, inCupboard? })`, `buyingProgress(lines)` | `[{ plan, lines[] }]`, each line one of `shoppingList` with `have`, and `sent`, `held` (taken from spare food) and `frozen` (kept in the freezer), each `{ quantity } \| null` | `[{ id, text, item, quantity?, unit?, amounts[], pack?, optional, state, onList, toSend, spare, meals[] }]`, and `{ total, sent, have }` for one meal. `state` is `to-buy`, `sent` or `have`. The amount is what is not in the house yet. `onList` is what was sent for the meals still waiting for it, and `toSend` only what has not been sent; either can be `null`. `spare` is spare food that would do for some of it. `eating(plans)` says who eats at the meals that still need it: spare food whose name breaks a need is not offered, and `spareChecks`, `[{ term, message }]` as from `checksFor`, is what a person has to look at first. `meals[]` is `{ plan, text, quantity, needed, fromSpare, state, grownFrom, dishIds[] }`; `needed` is the quantity less what came from spare food; `grownFrom` is what was sent, when the meal needs more now. `cupboard` is what `inCupboard(line, plans)` found, left out when there is nothing, when some of the line has been sent, or when a meal's line has `notInCupboard` |
| `shareSpare(spare, claims)`, `leftOfSpare(spare, taken)`, `leftBy(lines)` | a quantity and the lines that want some; a quantity and what was taken; one meal's lines | what each meal takes, in order, until it is gone; what is still spare, or `null`; what a meal leaves in the house if it is not cooked |
| `useFirst(things, today)`, `keepingOf(thing, today)`, `roughlyFrozen(answer, today)` | what is in the freezer; a date; `this-month`, `few-months` or `over-six-months` | `[{ thing, keeping: { state, bestBy } }]`, what to use first at the top. `state` is `past-best`, `soon`, `later` or `not-known`, and is about how good food is, never whether it is safe. `roughlyFrozen` turns a guess into the days it may have been frozen between. How long each kind keeps, and who says so, is `FREEZER_KINDS` |
| `frozenFor(line, things, { kept, today, meals? })`, `freeFor(line, thing, kept)`, `keptFor(line, kept)` | a shopping line; what is in the freezer; what meals keep of it, `[{ plan, line, thing, quantity, unit }]` | the one thing to use first that would do, `{ thing, text, isMeasured, checks? }`, or `null`; how much of a thing no meal keeps, in the line's unit, `all` where the two cannot be compared; what a meal keeps for a line. A `quantity` of `null` means all of the thing. A thing would do only if its name says all that the line asks for, apart from the words in `plain-words.json`. Kilos and grams, and litres and millilitres, are compared; nothing else is. `meals` is who eats at each meal that still needs it, `[{ household, coming }]`: a thing whose name breaks a need is passed over, and `checks`, `[{ term, message }]`, is what a person has to look at first |
| `checksFor(thing, meals)`, `needsBrokenByFrozen(thing, eating)` | something in the freezer; who is eating | the `checks` above, empty when there are none, or `null` when its name says it will not do; and `needsBrokenBy` for a recipe with only that in it. A name never makes anything safe. The messages name people, so they stay on the private screens |
| `recipesUsing(thing, recipes)` | something in the freezer, map | `[{ recipe, ingredient }]` in order of name. Empty for a cooked meal and for something nobody is sure of |
| `countComing(plan, { recipes, household, coming })` | plan, map, and the private lists | `{ plan, undecided[] }`: the plan with `headCount` and every split choice counted from who is coming. `undecided` is `{ recipeId, choiceId, headCount, reason }`, for people counted under the first option because they have no preference or theirs disagree. Someone's own preference counts before their group's, and one about a recipe before one about a kind. `countMissing` takes the same and fills only what the plan leaves open |
| `brokenNeeds({ plan, recipes, household, coming? })` | the same | `[{ needId, who, recipeId, kind, term, message }]`, for every recipe of the meal as adapted, parts included. `kind` is `contains`, `mentions` (an ingredient names it), `unsuitable` (a diet the recipe does not list) or `not-recorded` (the recipe does not say, so it cannot be called safe). Without `coming`, everyone's needs count, so the server and the screens always pass it: `whoCounts(household, picked)` (D530). `message` names the person: never send it to a model or put it in a public record |
| `whoCounts(household, picked)` | the household; who was picked, if anybody | `coming`: whoever was picked. With no `ids`, whoever usually eats here, and `others` makes up the number that was said |
| `usualTable(household)`, `usuallyEats(person)`, `notCounted(household, coming)` | the household; who is eating | `coming` for whoever eats here when nobody is picked: `eatsHere` on a person says so, and without it a heart does; and `[{ name, needs[] }]` for everybody whose needs do not count |
| `validateHousehold`, `validateComing`, `comingProblems(coming, household)` | any | what is wrong with the private lists, as above. Each `avoid` and `diet` entry of a need is one thing: "nuts, celery" and "nuts and celery" are refused |
| `allergenInRecipe(recipe, allergen)`, `allergenInDish(recipe, recipes, allergen)` | one of `ALLERGENS`, which is `packages/core/src/data/allergens.json` | `{ status, foods, isClaimed }`, and `parts` for a dish. `status` is `free` (a person said so and nothing in it says otherwise), `contains` or `unchecked`; `foods` is what it is in, or whose packet to read; `isClaimed` that the recipe says it is free and nobody has checked. For a need about one of these allergens, `brokenNeeds` gives `contains` or `not-recorded` from this, and never `mentions` or `unsuitable` |
| `wayIn(recipe, allergen)`, `wayInDish(recipe, recipes, allergen)`, `wayProblems(recipe)`, `sayWay(way)` | a recipe with `canBeMadeFree`: `[{ allergen, swaps: [{ ingredient, use? }], notes? }]`, where no `use` means leave it out | how it could be made without the allergen: `{ swaps, notes, gaps, check, listed }`. `gaps` are foods that would still have it, `check` the packets to read, `listed` what the recipe's own `contains` names. `wayInDish` gives `{ ways, check, parts }`, and nothing unless every part that has the allergen has a way with no gaps. `sayDishWay(recipe, way)` is every line to show or read aloud. `wayProblems` is what is wrong with one an assistant wrote. None of this changes what `allergenInRecipe` says |
| `stepStatus(step, now, marks)` | | `not-started`, `due`, `under-way`, `done`, `overdue-unconfirmed`, `skipped` |
| `nextAlerts(steps, now, config)` | | alerts due, with timers within `config.mergeWindowSeconds` merged into one sentence |
| `holdSafety(readings, rule)` | readings, and `hotHolding` from `config/food-safety.json` | `{ state, since?, message?, note? }`, with `state` `hot`, `dropped` or `never-hot`, or `null` with no readings |
| `losesSafety(before, after)` | a recipe, and the same recipe changed by an adaptation or a proposal | `errors[]`: each temperature check the change removes, lowers or goes round |
| `usedIn(library)` | `{ recipes, menus }`, each by id | by recipe id, `{ menus[], recipes[] }`: the ids of what uses it |
| `browse(library, filter?)` | library; `filter` is `{ text, typeOfMeal, timeOfYear, cooked? }` | `{ menus, looseDishes, dishes, parts }`. Text matches names and ingredients, parts' included, ignoring case and accents, every word needed. A menu that matches keeps all its dishes; otherwise only those that match. With `cooked`, a menu keeps only its cooked or not cooked dishes, and is left out when it has none |
| `upNext({ plans, library, categories, today, hearts })` | `today` is a date; `hearts` are `{ by, target: { level, id } }` | `{ planned, ideas }`: planned meals soonest first, none past; then menus and dishes for the time of year, most hearts first. A dish on a suggested menu is not suggested again |

Contract tests: table-driven fixtures in `tests/fixtures/core/`, including the Christmas 2026 timeline and probe curves as a worked example with invented names.

## 2. I2: site to Worker

Base `/api/v1`. JSON. Errors: `{ "v": 1, "error": { "code": "…", "message": "…" } }` with a matching HTTP status. Codes: `unauthorised`, `not-found`, `invalid`, `conflict`, `cap-reached`, `rate-limited`, `unavailable`.

### Signing in (Proposed; independent review required)

- Reads of public data (recipes, menus, finished cook records) need nothing and are served by the static site, not the Worker.
- **A device signs in once.** `POST /devices` with `{ code, name }` where `code` is the household code and `name` is what the person calls the device ("Kitchen iPad"). The Worker answers `{ id, token, people }`: `people` are the names to offer in the next step, and `token` is 32 random bytes, shown once, stored by the Worker only as a hash. The site keeps it in `localStorage`. Every other request sends `Authorization: Bearer <token>`.
- Phones, iPads and the HomeView all sign in this way. T1 checks that the HomeView keeps the token between visits; if it does not, the fallback is a pairing step approved from a phone.
- The household code is at least 20 random characters, made by Sam, not chosen. Wrong codes: five attempts per address per 15 minutes, and 20 in total per hour from anywhere, then `429 rate-limited`. Comparison is constant-time.
- **One limit for the code.** `POST /devices` and the voice connector's page check the code in the same place and share these limits, and so do invites. An attempt is counted before it is judged, so guesses sent together are all counted.
- **Invites** (D215 to D217). A signed-in device that is one person's lets in one more device, as the person named, with nobody typing the code there. `POST /invites` `{ person, kind }` gives `{ secret, expiresAt }`, and `POST /invites/accept` `{ secret, name }` on the new device gives `{ id, token, person }`, as a passkey does. It works once. A second invite of the same kind for the same person takes the place of the first, and signing out the device that made one takes it back.
  - `kind` is `link`, a long secret the site puts after the `#` of an address, so that it reaches no server log; good for a day. Or `number`, 8 digits to type on a screen that cannot open a link; good for 10 minutes. The figures are in `packages/worker/config/invites.json`.
  - Making one needs the same recent sign-in, passkey or code as adding a passkey. Wrong secrets count towards the one limit on wrong codes, and are answered with `401`.
- **Passkeys** (D210 to D214). A passkey signs in a new device with Face ID, Touch ID or the device's passcode instead of the code. `POST /passkeys/sign-in/options` gives `{ options }` to hand to the browser, and `POST /passkeys/sign-in` with the browser's `response` and a `name` for the device gives `{ id, token, person }`: the same kind of token as the code does, for a device that counts as that person's from the start. `401` here means that the passkey was not accepted.
  - **Adding one** takes a signed-in device that is one person's, not a shared one: `POST /passkeys/options`, then `POST /passkeys`. The passkey belongs to whoever the device does. If the device signed in more than 10 minutes ago the first of these also needs the household `code`, or as `proof` an answer from that person's passkey to the question for signing in. Without either the answer is `409`, and a wrong one is `422`, not `401`, which would sign the device out. `needsProof` in `GET /passkeys` says which. These tries count towards the one limit on wrong codes.
  - Each question is good for one answer within 5 minutes, from the device and the person it was put to. At most 20 are open per address and 500 in total, then `429`. The numbers are in `packages/worker/config/passkeys.json`.
  - The Worker keeps only the public half of a passkey. Removing one (`DELETE /passkeys/:id`) signs no device out, and removing a device removes no passkey, so the screen that does either shows both.
  - A passkey belongs to the host in `PUBLIC_ORIGIN` for good. On another domain every passkey has to be made again, and the code is the way in.
  - `/.well-known/apple-app-site-association` names the iPhone and iPad app to Apple, from `APNS_TEAM_ID` and `APNS_TOPIC`; it is `404` until both are set. Passkeys do not work inside the app without it. It also has addresses under `/join/` open in the app, for invites.
- **Who is using it.** After sign-in the person picks who mainly uses the device and the site sends `PUT /devices/me` `{ person }`. Until then the device counts as `shared`. The person fills `by` on marks, hearts and feedback. Shared devices such as the kitchen iPad and the HomeView pick "shared", and ask who when a heart or feedback is given.
- **A person's picture** (D370) is one of the faces in the app's icon. The person chooses it, and which face is whose is kept only in the private store: never in this repository, a public record or anything the app sends to a model. A person can tell their own voice assistant who is who, and it fills in whoever has no picture (`suggest_faces`, D424).
- **Where the site lives** (D60, Proposed). The Worker serves the site's static files itself, so the screens and the API share one origin that belongs to this app alone. This avoids GitHub Pages, where a project site shares its origin, and so its stored sign-in, with every other Pages site on the same account. It also removes the cross-origin rules below. Sam may add his own domain later; nothing else changes when he does.
- `GET /devices` lists names and last-used times; `DELETE /devices/:id` revokes one. Changing the household code revokes none; revoking is per device.
- **The live connection.** A browser cannot attach a header to a WebSocket, so the site first calls `POST /cooks/:id/ticket` (with its token) and gets `{ ticket }`, valid once and for 30 seconds, then opens `wss://…/api/v1/cooks/:id/live?ticket=…`. The token itself never appears in an address.
- **When a connection is refused or ended.** The socket opens and closes at once with a code: `4401` the ticket is wrong, used or late (get a new one); `4403` this device was signed out; `4410` the cook has ended, after a last state with `finished: true`; `4429` too many screens are watching. Signing a device out also cancels tickets it has not used.
- **`401` means one thing**: the token is missing, wrong or revoked. The exceptions are `POST /devices`, where it means a wrong code, `POST /passkeys/sign-in` and `POST /invites/accept`.
- **Cross-origin.** None is needed while the Worker serves the site. The Worker sends no cross-origin allowance at all.
- The household code is never stored on a device and never sent after sign-in.

### Cook state (the main payload; also what I3 returns)

`GET /cooks/:id/state`

```json
{
  "v": 1,
  "id": "example-2027-01-03",
  "mode": "home",
  "degraded": false,
  "now": "2027-01-03T14:37:00+00:00",
  "courses": [ { "name": "Main", "serveAt": "2027-01-03T15:50:00+00:00" } ],
  "shiftMinutes": 0,
  "behindMinutes": 0,
  "problems": [],
  "unconfirmed": ["step-19"],
  "steps": [
    { "id": "step-19", "recipeId": "roast-parsnips", "text": "Parsnips and onions into the oven",
      "start": "2027-01-03T14:47:00+00:00", "status": "due", "equipment": "main-oven",
      "kind": "fixed", "estimated": false, "changed": false, "method": ["…"] }
  ],
  "probes": [
    { "number": 4, "label": "Rare joint, centre", "value": 42.1, "at": "2027-01-03T14:36:40+00:00",
      "target": 48.1, "stepId": "step-12", "behindMinutes": 2, "holdSafety": null, "stale": false,
      "forecast": { "eta": "2027-01-03T14:49:00+00:00", "ratePerMinute": 0.5, "confidence": "high" } }
  ],
  "ovens": [
    { "id": "small-oven", "reported": { "setting": "fan", "temperature": 130 },
      "expected": { "setting": "fan", "temperature": 130 }, "matches": true }
  ],
  "alerts": [ { "id": "a-12", "text": "Take the rare joint out of the small oven", "due": "…", "spokenBy": null } ]
}
```

`/cooks/:id/live` is a WebSocket (see signing in). The Worker sends `{ "type": "state", … }` with the full payload above on every change and at least every 15 seconds. A client that connects gets the current state first. A client that has heard nothing for 30 seconds reconnects with a new ticket. Clients send nothing on it except pings; every change goes through the endpoints below, so there is one write path.

The example is shortened. The full type is `CookState` in `packages/core/src/live/types.ts`, and full examples are in `tests/contracts/i2/states/`. Beyond what is shown, a step has `topic` (the part of its dish it is about, such as "Rice", where the dish has several), `ingredients` (below), `end`, `setting`, `endText`, `reachedAt` and `marked: { mark, at, by, was? }`, and the state has `finished`, `prepOnly`, `speaker: { on }`, `changes[]` (what the assistant did and nobody has confirmed) and `rules` (for a device carrying on without signal: when a step is overdue, the lowest temperature for food kept hot, and the title and merge window of alerts). An alert's `stepIds` are the steps it is for that nobody has marked. A device that has marks the Worker does not have yet works its alerts out again with `carryOn` in core, which gives the same ids. `probes[].value` and `.forecast`, and everything in `ovens[]` but its id, can be `null`. A probe keeps showing its last step until another step takes it, so a resting joint can be watched. `rules.pace` is `own` for a cook of one dish and `clock` for any other (D800); a state kept by a device from before 1 Jan 2027 has none, which means `clock`. At its own pace a step done by hand is always `not-started` until it is marked, a step that takes its own time is `not-started` until it has a `startedAt` (the route below), `steps[]` is in the order the recipe is written in, which never changes, `behindMinutes` is 0, and `problems`, `unconfirmed` and `soonerMinutes` are empty or missing. An example is `own-pace.json`. `marked.was`, `{ at, begun, from, until }`, is the time that mattered for the step just before it was marked, whether it had begun, and when it was to start and end, so that a list can keep it where it was (D552) and with its job (D560). `placeOf` in core reads it. A mark made before 31 Dec 2026 has none.

**What a step uses** (D570 to D573, Proposed). `ingredients` on a step, in the cook state and in `GET /plans/:id/timeline`, is a list of `{ id, item, quantity, unit, amount, batches, shared, again }`. Only `id` and `item` are always there. `quantity` is already scaled to the people having it and includes any change made for this meal; `amount` is words such as "to taste". `batches` says the quantity is for that many batches together, and `shared: true` that it is for every step that uses the thing together: neither is one step's amount. `again: true` means an earlier step of the same dish took the same amount. A step that uses nothing has no `ingredients`, and nor does any step of a cook that began before this was added. Where the recipe's step says how much of an ingredient it takes itself (`takes`, a fraction of the whole, D880, Proposed), the entry carries that share as its `quantity`, cut so that the shares are measurable and come to the whole, with `part: true`, `of` (all there is of it at the meal) and neither `shared` nor `batches`.

**Forecasts and re-timing** (D160 to D164, Proposed).

- A step's `start` and `end` are when it really happened or is now expected to. `estimated` marks a step with a time that rests on a probe short of its target: show it as approximate. That includes a hold straight after a probe step, whose start does.
- `probes[].forecast` is `null` for "check by hand": too early in the climb, not climbing, or a home probe that has gone quiet. It is also `null` once the probe has reached its target or someone has marked the step. Away, a forecast from typed temperatures stands until its time passes. `probes[].behindMinutes` is against when the plan needs that step to end; negative is ahead.
- `hold` on a step's probe, and on `probes[]`, is `{ minimum, minutes }`: its food is safe only after staying that hot for that long (`holdMinutes` in `config/food-safety.json`). Until it has, the step has not reached its target, whatever the probe reads.
- `behindMinutes` is how late the meal will be if nobody moves it. A step already marked does not count. After "running late" it counts from the new time.
- `problems[]` is what no longer works because of how the cook has gone, as `findClashes` gives it, with `message` ready to show. Clashes the plan already had, warnings and lateness are left out. A `not-seared` clash says that a step which `sears` a food was skipped while a later step still relies on it. It stays until that mark is taken back.
- `spareProbes[]` is `{ number, value }`, the probes that are in nothing, and `foodKinds[]` is `{ id, label, minimum?, hold?, sear? }`, what a probe can be said to be in. A step's `places[]` is everywhere it is to be measured, `{ label, target, hold?, added?, emptied? }`, with or without a probe there. `emptied` is a place of the recipe a person took the probe out of: where the step has `allProbes`, the other probes then never end it, `restReadyAt` is when they were all ready, and that part is to be checked by hand. A probe a person moved has `since`, and `settling` until it stops falling. What it sends until then never counts (D703). It is in `probes[].settling.value`, and `value` is `null` unless somebody typed one in. Once settled it has `countsFrom` (`measuredFrom` in core).
- `soonerMinutes` is how much sooner the meal could be eaten, tried by the Worker and found to work. It is left out when there is nothing worth offering.
- `probes[].holdSafety` is for food resting or kept warm, until someone says that is over. `dropped` is the warning, and its `note` says when the probe may only be out of the food. `never-hot` is not one. It is `null` when `rules.hotHolding` is `null`, which means nobody has set the lowest temperature: the screen has to say so.
- Examples: `late.json` and `food-cooling.json` in `tests/contracts/i2/states/`.

Every request that changes a cook answers with the full state. Step ids contain `/`, so encode them in an address. Only one cook can be active: starting a second answers `409`. A finished cook can be read but not changed.

**A cook that is only prep** (D88, Proposed) has `prepOnly: true` and no courses. Marking its last step ends it, so the answer to that mark can have `finished: true`. While the assistant has a change nobody has confirmed or undone, it stays open, and settling the last one ends it. It is never listed for a debrief or for publishing. Starting the meal while it runs turns it into the meal's cook, with the same id and `prepOnly: false`. A mark on a prep step in any cook is copied to the plan.

Each course has its own serve time (`docs/timeline.md`). Anything changed by the voice assistant carries `"changedBy": "assistant"` until a person confirms or undoes it.

### Other endpoints

| Method and path | Body | Result |
|---|---|---|
| `POST /cooks` | `{ plan, mode }` | `{ id }`. `plan` is a stored plan's id, or the name of an invented example. `mode` may differ from the kitchen the plan was made for; `away` uses the generic one. If this plan's prep is being cooked, the meal joins that cook, and `id` is the id of that cook |
| `POST /cooks/:id/steps/:stepId` | `{ mark: "done" \| "skipped" \| "undo", by?, at? }` | state. `at` is for a mark made without signal and sent later; it is refused if it is in the future or before the cook. Marking a step again keeps the first time |
| `POST /cooks/:id/steps/:stepId/start` | `{ start: true \| false }` | state. Only in a cook at its own pace (`rules.pace` is `own`), and only for a step that takes its own time and is not marked. `true` begins it now, for as long as the recipe says, and sets its `startedAt`; again begins it again. `false` takes that back. `409` in a cook that keeps to the clock or for a marked step, `422` for a step done by hand. It sends nothing to the house |
| `GET /cooks/:id/curves` | | `{ curves: [{ number, label, target, readings: [{ at, value }] }] }`, about one point a minute |
| `POST /cooks/:id/shift` | `{ minutes }` | state |
| `POST /cooks/:id/readings` | `{ probe, value }` (away mode) | state |
| `PUT /cooks/:id/probes/:number` | `{ place: { stepId, label, target?, food? } \| null }` | state. Says what a probe is in (D700 to D705). `label` is one of the step's `places`, or a new part, which needs a `target` and, where the step has `foods`, a `food`: an id from the state's `foodKinds`, or `null` for food with no rule. `422` for a target below that food's minimum. `409` if somebody has finished the step, or for a target on a part it already has. `null` takes the probe out |
| `POST /cooks/:id/ovens/:oven` | `{ do: "set", mode, temperature }` or `{ do: "stop" }` | state. Asks an oven to heat or to stop (section 4, "Setting an oven"). `409` if the house is not asking for orders, or the oven cannot take one |
| `POST /cooks/:id/spoken` | `{ alertId, device }` | 204 |
| `POST /cooks/:id/speaker` | `{ on }` | state |
| `GET /cooks/unpublished` | | `{ cooks: [{ id, name?, finishedAt }] }`, newest first: cooks that have ended and have no public record yet. An invented example, a cook whose plan was deleted, or a deleted cook, is left out |
| `GET /cooks/saved` | | `{ cooks: [{ id, name?, date, finishedAt }] }`, newest first: every meal cooked from a plan and kept, with or without a public record (D731). Private: it is the household's own list of what it has cooked. The invented example and prep alone are left out |
| `DELETE /cooks/:id` | | 204. Takes a cook out of everything (D733 to D735). One still going is ended first, and nothing is marked as cooked. Its plan is as if it had not been cooked. `409` if it has a public record. Sending it again is harmless. A deleted cook answers `404` to its debrief, record preview, publishing and `finish`, and its feedback and photos are left out of every list |
| `POST /cooks/:id/restore` | | 204. Puts a deleted cook back, as one that has ended, and marks what was cooked in it as `finish` does. `409` if it was not deleted |
| `GET /cooks/:id/debrief` | | `{ cook, feedback, photos, gaps }`: what the debrief screen shows. `cook.dishes` is in the order of the meal. A meal that was never cooked in the app but has a public record (`cooks/<id>.json` in the data repository) opens from that record, as finished and published; feedback, notes, photos and proposals about it are taken the same way (D406). `404` for a deleted cook |
| `GET /cooks/:id/record-preview?notes=&feedback=&photos=` | the same ticks as publishing, in the address | `{ record, fingerprint }`: the public record exactly as it would be committed, and what to send back to publish it, or `422` with what must not be public |
| `POST /cooks/:id/publish` | `{ notes: bool, feedback: bool, photos: [id], fingerprint }`, from the preview | 201 `{ id, commit }`. `409` until the cook is finished, if it has no plan, or if the record is no longer what was previewed: look again first. Can be sent again: the record is replaced |
| `POST /cooks/:id/finish` | `{ publish? }`, the same as publishing | `{ cook }`. Ends the cook, and marks as cooked, privately, every recipe with a step marked done; if that fails the cook has still ended. Ending prep alone marks nothing. With `publish` it also publishes; if that fails the cook has still ended, and can be published later. The screen shows the preview under "This will be public" first. Notes and feedback are private unless ticked; text saved by the voice assistant is never published without a tick. Times, temperatures and counts are always published |
| `POST /assistant` | `{ job, context, text, image?, images? }` | `{ proposals[]?, draft?, answer?, ideas[]?, usage, example? }`; `429 cap-reached` when the monthly cap is spent. `answer` can come with `proposals`, to say why there are none. `example` is true while no model is connected. Sent with the header `Prefer: respond-async`, a job that takes minutes (`capture`, `invent`, `change-recipe`, `change-draft`) answers `202 { work: { id } }` at once and is done in the background (D208, D209) |
| `GET /assistant/work/:id` | | `{ id, job, asked, at, state }`, where `state` is `working`, `done` with `reply` (what `POST /assistant` would have answered), or `failed` with `problem: { code, message, details? }` (what it would have refused with). `asked` is a few words of what was asked. Work that has said nothing for twenty minutes is `failed`. Kept three days |
| `GET /assistant/work` | | `{ work[] }`: what is being done and what failed, oldest first. What was done is not listed: it waits as a draft or as proposals |
| `DELETE /assistant/work/:id` | | 204. Forgets a piece of work, such as one that failed. It does not stop one that is being done |
| `GET /drafts`, `GET /drafts/:id` | | `{ drafts: [{ id, kind, summary, flags[], at }] }`; one with its `recipe`, `parts` and the `source` it was read from. `said[]?` is what was said about it, oldest first, `changed?` the last change made to it, and `eating?` who it was made for, when somebody said |
| `POST /drafts/:id/confirm` | `{ recipe, parts, cooked?, revision? }`, as corrected by the person | 201 `{ id, commit }` after validation and commit, all in one commit. The recipe and its new parts are kept, privately, as not cooked yet unless `cooked` is `true`, which a made-up recipe ignores; `422 invalid` with errors otherwise; `409` if the id is taken, if the draft's `revision` is no longer the one sent, or the draft is a made-up example |
| `POST /drafts/:id/put-back` | `{ revision? }` | 204. Takes back the last change the assistant made to the draft, and with it anything corrected by hand since. `409` if there is none, or if the draft's `revision` is no longer the one sent |
| `POST /drafts/:id/reject` | | 204. What the draft was read from is deleted with it, as it is on confirming |
| `GET /proposals` | | `{ proposals: [{ id, status, kind, title, target, before, after, reason, by?, from, at }] }`: those still waiting. `by` is on feedback only: whose opinion it is, which the screen must show. `?plan=` or `?cook=` gives every one about that meal or cook, settled or not. `?recipe=` gives the changes still waiting that were asked for on that recipe, or suggested for it. `cautions[]?` is what to look at first, and the screen must show it |
| `POST /proposals/:id/accept` or `/reject` | | 204. Accepting checks the change again: `409` if what it would change has moved on, `422` if it is no longer safe |
| `POST /proposals/accept` | `{ ids[] }` | 204. Saves several changes to recipes in one commit, all or none, each checked again after the ones before it: `409` if one has moved on or been answered, `422` if one is not safe or does not fit |
| `POST /proposals/accept-as-new` | `{ ids[], recipe, name }`: the recipe that was open, and what the new one is called | 201 `{ id, commit }`. Makes the same checks, then saves the changed recipe as a new one and leaves every stored recipe as it is (D334). A part that changed is copied too, and one that did not is shared. `409` also if a recipe has that name already |
| `GET /private/kitchen` | | `{ revision, kitchen }`; until one is saved `revision` is 0 and `kitchen` is the list in `packages/worker/config/home-kitchen.json` (D506) |
| `GET /private/kitchen/measured` | | `{ measured[] }`, newest first: what each piece did in each step of the last meals cooked at home, from the marks and the probes. Worked out on each request and never stored. Types: `Measured` in `packages/core/src/api/private.ts` |
| `PUT /private/kitchen` | `{ revision, kitchen }` | the same, saved. See "Private documents" below |
| `GET`, `PUT /private/people` | `{ revision, household }` | the same, for `schemas/household.schema.json`: people, groups, preferences, needs. Whoever signs in is always among the people once there is a list, with `eatsHere: true` |
| `GET /private/freezer` | | `{ things: [{ id, revision, name, amount, place, kind, frozen, bestBefore, unsure }] }`, in the order they were added. Anything not known is `null`. How good each still is comes from `useFirst`, on the device's own date. Once any meal still to come is keeping something here, each thing also has `keptFor: [{ plan, name, date, quantity, unit }]`, where a `quantity` of `null` is all of it |
| `POST /private/freezer` | `{ things: [{ id, ... }] }`, up to 100, each with a UUID made by the sender | 201 and the whole list. An id that is there already is passed over, so a drawer sent twice is saved once |
| `PUT /private/freezer/:id` | `{ revision, thing }`, the whole thing | the thing, saved. `409` if it has changed since, or has gone |
| `PUT /private/freezer/:id/gone` | `{ gone: "used" \| "thrown-away" \| "mistake" \| null }` | 204. `null` puts it back as it was |
| `GET /private/cupboard` | | `{ checkedOn, things, ranOut, gaps }`, as from `keptCupboard`. `things[]` and `ranOut[]` are items of `schemas/cupboard.schema.json` with `id` and `revision`; `gaps[]` is `{ id, text }`. `checkedOn` is `null` with no public list |
| `POST /private/cupboard` | `{ id, thing }`, with a UUID made by the sender | 201 and the whole cupboard. An id that is there already is passed over |
| `PUT /private/cupboard/:id` | `{ revision, thing }`, the whole thing | the whole cupboard. It also puts back what had gone. `409` if it has changed since, and going counts as a change |
| `PUT /private/cupboard/:id/gone` | `{ gone: "used-up" \| "removed" \| null }` | the whole cupboard. `null` puts it back as it was. A gap can go too, but not be changed |
| `GET /plans` | | `{ plans: [{ revision, plan, coming, cook }] }`, soonest first. `cook` is as in `GET /plans/:id/meal` |
| `POST /plans` | `{ plan }`, with no id | 201 `{ revision, plan, coming }`. The Worker gives the id |
| `GET /plans/:id` | | `{ revision, plan, coming }`; `coming` is `null` when only a head count was given |
| `PUT /plans/:id` | `{ revision, plan }` | the same, saved. A split choice left open is counted from who is coming |
| `DELETE /plans/:id` | | 204. Food in the house for a meal still to come becomes spare |
| `PUT /plans/:id/coming` | `{ revision, coming: { ids, others } }` | the saved plan, recounted, and `undecided` (see `countComing`). `409` until there is a household |
| `GET /plans/:id/meal`, `GET /cooks/:id/meal` | | `{ plan, menu, name, date, cook }`: which meal this is, so that any of its screens can lead to the others. `cook` is `{ id, state }`, with `state` `prep`, `cooking` or `finished`, or `null` when the meal has not been started. Asked by cook, `plan`, `menu` and `date` are `null` when it never had a plan or the plan has been deleted; a meal known only by its public record has the record's `menu`, `name` and `date` and no plan. Asking changes nothing |
| `GET /plans/:id/timeline` | | `{ timeline, clashes, needs, equipmentLabels, kitchen, marks, started }`. `started` is by prep block id, `{ cook, at }`: the blocks with timers in a cook running now. `kitchen` says which list was used, `home` or `generic`. `marks` is by step id, `{ mark, at, by }`, for steps of `timeline.prep` only |
| `POST /plans/:id/steps/:stepId` | `{ mark: "done" \| "skipped" \| "undo", by? }` | `{ marks }`. For steps to do the day before or that morning. A timed step is `404` here, because it is marked on the cook. Marking a step again keeps the first time, and marks survive a change to the plan. If the step's timers are running, the mark goes to that cook too |
| `POST /plans/:id/prep/:blockId` | `{ mode }` | `{ cook }`, the id of the cook its timers are in. `:blockId` is a block's id from `prepBlocks`, encoded. It joins this plan's cook if one is running (`mode` is then ignored), and otherwise starts a cook of its own, with `prepOnly: true`. Steps already marked are left out. Starting a block again changes nothing. `409` if another meal is being cooked, or if the whole block is marked |
| `GET /plans/:id/shopping` | | `{ lines }`, each a line of `shoppingList` with `have` |
| `PUT /plans/:id/shopping/:lineId` | `{ have }` | 204. One line at a time, so two people ticking at once both count |
| `GET /shopping?from=&to=` or `?plan=` | days as `2031-01-05`, `to` optional and both included; or one plan's id | `{ meals, lines, spare }`, one list for all of those meals. `meals[]` is `{ plan, problems[], total, sent, have }`: a meal that no longer works gives its reasons, adds no lines, and does not stop the others. A meal already cooked is left out of a run of days, and can still be asked for by its id. `lines[]` are those of `shoppingAcross`: `frozen` is what is in the freezer that would do for some of a line, with `checks` when somebody at a meal that still needs it cannot have something, and `fromFreezer` in `meals[]` what a meal keeps there; `cupboard` is what to look for before buying. `spare[]` is all the food in the house that no meal needs, `{ id, text, item, unit?, quantity }`, whichever meals were asked for. `422` with neither a plan nor a first day |
| `PUT /shopping/:lineId` | `{ plans[], mark: "have" \| "undo-have" \| "undo-sent" \| "use-spare" \| "use-cupboard" \| "not-in-cupboard", checked[]? }` | 204. The same record as `/plans/:id/shopping/:lineId`, for several meals at once. `undo-have` also makes spare again what the meals took of spare food. `use-spare` gives what is spare to the meals in the order named, as far as each still has some to buy; `checked` is the `term` of each of the line's `spareChecks` that a person says they have read the packet for. `409` when it is not spare any more, when its name says that somebody at those meals cannot have it, or when there is something to check that `checked` leaves out. `use-cupboard` says that somebody looked and it is there, with the same `checked` and `409` for the line's `cupboard`; `not-in-cupboard` that it has to be bought, so it is not asked again |
| `POST /shopping/bought` | `{ lines: [{ plan, line }] }` | 204. Back from the shop: all of these are in the house. Name the lines the person was shown, so that nothing they did not see is ticked |
| `PUT /shopping/:lineId/frozen` | `{ plans[], thing, checked[]? }`, the thing's id, and the `term` of each of the offer's `checks` that a person says they have read the packet for | 204. Keeps something in the freezer for the meals in the order named, as far as each still has some to buy. A thing that cannot be measured against the line is kept whole. `409` when none of it is free any more, when its name says that somebody at those meals cannot have it, or when there is something to check that `checked` leaves out. `undo-have` frees it |
| `DELETE /shopping/spare/:lineId` | | 204. For spare food eaten or thrown away |
| `POST /shopping/sent` | `{ lines: [{ plan, line, quantity }] }` | 204. Call it once the reminders have been written, and name only the meals whose `state` is `to-buy`: they are what was missing from the list. `quantity` is `needed` from `lines[].meals[]` when it was sent: all the meal wants on the list, not only what was added this time |
| `GET /library` | | `{ recipes, menus, categories, notCooked, photos }`: every recipe and menu as stored now, each by id, the lists they are filed under, and the ids of the recipes nobody here has cooked yet. `notCooked` is private and is the only place a screen learns it: without it, a screen says nothing about whether a recipe has been cooked. `photos` is private too: by recipe id, `[{ id, url, small }]`, newest first, every photo of the dish as a whole whether added from its card or after a meal (D440). The first is the dish's picture. The site's own catalogue is written when it is built, so the screens lay this over it and a recipe saved since then is listed and found at once (D201), under a new type of meal or time of year too (D321). The screens give up on it after 3 seconds (`storedNowLimitMs`) and use what the site was built with |
| `POST /recipes`, `PUT /recipes/:id` | a recipe typed or edited by a person | 201 `{ id, commit }` after validation and commit. A new recipe is kept, privately, as not cooked yet. `untested` in what is sent is never saved in the public file, and an edit leaves the mark as it was. An edit by hand is a person's own change and needs no proposal. A change to a part is checked against every dish that uses it |
| `POST /recipes/:id/cooked` | | 204. Marks the recipe and every part of it as cooked. The mark is private, and nothing is committed. Saying it again changes nothing |
| `POST /recipes/:id/not-cooked` | `{ recipes? }`, the ids to mark; the recipe alone when left out | 204. Marks them as not cooked yet, privately. To undo saying a recipe was cooked, send the ids that had the mark before. `422` if one is neither the recipe nor a part of it, `404` if there is no such recipe |
| `PUT /recipes/:id/filing` | `{ typeOfMeal: [], timeOfYear: [] }`, every name the recipe is to be filed under | 201 `{ id, commit }`. Changes the recipe as it is stored now and nothing else about it, so a screen drawn from an old copy cannot undo a newer change. A name the lists lack is added to `config/categories.json` in the same commit; one that differs only in capitals or accents is written as the list has it. `422` naming the file if it is there but not valid: it is never written over. The same happens to the names on any recipe or menu a person saves or confirms |
| `PUT /recipes/:id/declared` | `{ list: "contains" \| "diet" \| "checkedFree", entry, on, seen?, foods? }` | 201 `{ id, commit, entries[] }`, the list as it now is. Puts one entry on the list as it is stored at that moment, or takes one off, so an entry the screen had not seen is never lost. `404` if what is to be taken off is not there. To say a recipe was checked, `seen` has to be what core's `whatIsChecked` gives for the recipe on the screen: `409` if the stored recipe says anything else, `422` without it, if the allergen is not on the list, or if an ingredient's name says it has the allergen and it is not in `foods`, the ones the person says do not have it. They are stored in `checkedFoods`. No assistant can send it |
| `POST /menus`, `PUT /menus/:id` | a menu | 201 after validation and commit |
| `POST /cooks/:id/timers` | `{ text, minutes }` | state |
| `PUT /cooks/:id/timers/:timerId` | `{ minutes }` | state |
| `POST /cooks/:id/notes`, `/feedback` | `{ text, target?, by?, verdict? }` | 204. `by` is the person the device belongs to unless given. A target has to be part of the cook |
| `GET /feedback?level=&id=` | | `{ feedback[] }`, newest first. A recipe's includes what was said about its steps in any dish |
| `POST /cooks/:id/confirm/:changeId`, `/undo/:changeId` | | state; for changes made by the voice assistant |
| `GET /cooks/active` | | `{ id }` or 204 |
| `POST`, `GET`, `DELETE /devices` | see signing in | |
| `POST /passkeys/sign-in/options` | | `{ options }`. No sign-in |
| `POST /passkeys/sign-in` | `{ name, response }` | 201 `{ id, token, person }`. No sign-in |
| `GET /passkeys` | | `{ passkeys: [{ id, person, name, addedAt, lastUsedAt }], needsProof }`. `name` is the device it was added on |
| `POST /passkeys/options` | `{ code?, proof? }` | `{ options }` |
| `POST /passkeys` | `{ response }` | 201 `{ id }`; `409` if it is already here |
| `DELETE /passkeys/:id` | | 204 |
| `POST /invites` | `{ person, kind: link or number, code?, proof? }` | 201 `{ secret, expiresAt }` |
| `POST /invites/accept` | `{ secret, name }` | 201 `{ id, token, person }`. No sign-in |
| `GET`, `PUT /devices/me` | `{ person }` | this device, with the names to offer, and `face` once its person has chosen one; 204 |
| `PUT /devices/me/face` | `{ face }`, one of core's `FACES` | 204. The picture of the device's person, on every device of theirs. `409` on a shared device |
| `GET /connectors`, `DELETE /connectors/:id` | | the voice assistants people have let in; 204. Removing a lost phone does not remove an assistant on it, so the screen that removes devices should show both |
| `POST /cooks/:id/ticket` | | `{ ticket }` |
| `GET /hearts`, `POST /hearts` | `{ target, by, on }` | `{ people: [{ id, name, face? }], hearts: [{ by, target }] }`; 204. `people` is everyone with a heart to give: those who sign in, then anyone in `/private/people` with a `heart`. `422` when `by` is nobody like that |
| `POST /photos` | `{ image: { type: "image/jpeg", data }, small?, target, cook?, caption? }`, already resized. `small` is the same picture for lists, in the same form | 201 `{ id, url, small }`; `422` for anything over the size limits or not a JPEG. `url` and `small` need the sign-in header |
| `GET`, `DELETE /photos/:id` | `?size=small` for the small copy, or the whole picture if it has none | the picture, which that device may keep because it never changes at its address; 204. Removing one does not take back a photo already published |
| `POST /push/register` | `{ deviceToken, environment }` | 204 |
| `GET /cooks/active/alerts` | | `{ v, cook, alerts: [{ alertId, at, title, body, speak }] }`: the alerts still to come, in time order, for the frame. `speak` is the sentence to say, or `null`. 204 when nothing is cooking |

`job` values for `/assistant`: `adjust` (context: plan id), `change-recipe` (recipe id; its proposals replace those it made before for that recipe and nobody saved), `change-draft` (the draft's id, its `revision`, and its `recipe` and `parts` as they stand on the screen; the text is up to 4,000 characters), `list-freezer` (text, or up to three photos of one drawer), `capture` (a link, text or photos, and optionally `notes`: the person's own changes, up to 4,000 characters, which the model is told to work into the recipe and to flag line by line, starting `Your note:`), `invent` (text, and optionally `coming: { ids, others }`: who will eat it; and `said`: the conversation that led to it), `ideas` (the same context as `invent`), `debrief` (cook id), `preference` (free text), `ask-step` (cook or plan id and step id).

`change-draft` puts its changes straight into the draft and answers with `draft: { id }`, and with `answer` alone when it changed nothing (D730 to D733). `GET /drafts/:id` then has `changed: { asked, changes: [{ title, before, after, reason }] }` until it is put back. Every change is judged as one to a saved recipe is. `404` when the draft has been saved or thrown away meanwhile, and `422` when what was sent is not a valid recipe.

`list-freezer` answers with `frozen: [{ name, amount, kind, frozen, bestBefore, unsure, check }]`. `check` says what to look at again, or is `null`. Nothing is stored: once a person has checked it, the screen adds the place and an id and sends it to `POST /private/freezer`.

The same `capture` sent again (the same text, link, notes and photos) while its draft waits answers with that draft and asks no model; while the first is still being read it answers `409 conflict`. Once the draft is saved or thrown away, or with anything changed, it is read afresh. A reading says it is still going every 15 seconds, and one that has been silent for a minute, because the Worker was stopped, is given up. Photos for `capture` go in `images`: one to six pages of one recipe, in reading order. `image` still takes a single photo, and sending both is refused. A draft's `source` has the `notes` it was made with, if any. A draft's `source` has every photo in `images` and the first in `image`.

### The assistant, drafts and proposals

The types are in `packages/core/src/assistant/types.ts`, and an example of every request and answer is in `tests/contracts/i2/`.

- **Nothing an assistant says is applied.** A job ends in a draft, proposals or words. Both the app's assistant and the voice connector propose through `packages/worker/proposals/propose.ts`, which works out the title, `before` and `after` from the recipe itself, so an assistant cannot misdescribe a change. A step or an ingredient replaced whole shows every field that differs, one to a line, and a change whose `before` and `after` would read the same is refused.
- **Kinds of proposal.** `meal` changes one plan, `recipe` commits a change to the recipe, `preference` adds to the household, `feedback` is what the assistant understood from what somebody said, and `faces` gives people their pictures. Accepting `faces` adds anyone not listed, and never changes a picture somebody has. Feedback a person types themselves is saved at once.
- **What an assistant cannot propose:** anything that removes, lowers or goes round a safe minimum; a target below the food-safety table; removing something from `contains`, declaring it for the first time, or adding to `diet`; and, for a meal, anything that breaks a need of somebody who is eating. The refusal never says whose need it is. A `canBeMadeFree` that would leave the allergen in is refused too.
- **How much to make** (D864, D865). `invent` takes `howMuch`: `{ by: "people", people }` or `{ by: "ingredient", item, quantity, unit? }`. The site always sends it. A recipe that does not fit is sent back to the model. `GET /drafts/:id` answers with it, and `change-draft` is told it while the draft still fits it.
- **Made-up recipes** (`invent`, D340 to D345). The draft's recipe and its new parts carry `untested: true`, and confirming keeps it whatever is sent. `coming` is as for a plan, and without it the needs of whoever usually eats here count (D530); `409` when it is given and there is no household. A draft that breaks a need, or sets a safe minimum of its own, is never stored. On confirming, the mark goes to the private table `cooked` and not into the public file (D415). No assistant can set or remove it.
- **Ideas** (`ideas`, D346 to D349). The answer has `answer` and up to three `ideas`: `{ name, about, minutes, uses, recipe? }`, where `recipe` is the id of one there is already. The server keeps nothing, so each request brings `said`, the messages before it as `{ by: "person" | "assistant", text }`, oldest first. The tenth message from a person is the last; `invent` still takes the whole conversation after that. An idea that breaks a need, gives a temperature or names a recipe there is not is refused like any wrong answer.
- **Made-up answers.** Until a model is connected, drafts and proposals are marked `example`, and cannot be confirmed or accepted.

### Private documents

Plans, who is coming, the household and any change to the kitchen list are held by the Worker's database and never committed (D40, D47). The list the kitchen starts from is in this repository (D506). The response types are in `packages/core/src/api/private.ts`.

- **Revisions.** Each has a `revision` that goes up by one with each save. A save names the revision it started from; if someone saved first, the answer is `409 conflict` and nothing is overwritten.
- **Every save is checked.** What is wrong comes back in `error.details`, as `[{ path, message }]`. A plan is worked through with its recipes first, so one that names a missing recipe, or lowers a safe temperature, is never stored. Without the recipes the answer is `503 unavailable`.
- **A plan never holds a name.** Who is coming is kept beside it, by id.
- **A recipe can change after a plan is saved.** If the plan then no longer works, its timeline and shopping list answer `422` with the reason; the plan itself can still be read and changed.

## 3. I3: MCP server for the voice assistant

Remote MCP server at `/mcp`, streamable HTTP. Claude and ChatGPT connect to a remote server through OAuth, so the Worker is its own OAuth provider: the person adds the connector, is sent to a page on the Worker, types the household code and picks who they are (this page shares the attempt limits of `POST /devices`, counted together), and the connector receives a token for that person. Use a maintained OAuth provider library for Workers and check the current MCP authorisation requirements when building; this was not verified at design time. Whether Claude and ChatGPT will call the server in voice mode is unverified (test T5).

**Built** (Claude, 28 Dec 2026): the sign-in and every tool in the table. Not yet tried with Claude or ChatGPT (T5).

- The library is Cloudflare's OAuth provider for Workers. It follows the MCP authorisation rules of 28 July 2026, stores tokens only as hashes, and accepts a token only for this connector.
- An assistant identifies itself by a page on its own domain (a client ID metadata document). Claude's and ChatGPT's documentation both say they support this (checked 28 Dec 2026, not tried). Open registration is off, so a stranger cannot write to the store.
- The person ticks nothing: the one permission is `cook`. The page shows which domain is asking and where access goes.
- A voice token opens no `/api/v1` endpoint, and a device token does not open `/mcp`.
- The connector works only when `PUBLIC_ORIGIN` (a setting, not a secret) holds the app's own address.

| Tool | Arguments | Returns |
|---|---|---|
| `get_cook_state` | none (the active cook) | the cook state above as short text first, unconfirmed steps listed first, then the JSON |
| `get_probe_history` | `probe` | `{ curves, forecast }`: the readings, as `GET /cooks/:id/curves` gives them, and the forecast from the cook state |
| `get_recipe` | `id` | the recipe as it is written, without any change made for one meal. In place of `checkedFree` and `checkedFoods`, and of claims in `diet` about an allergen, it has `allergens[]`: `{ id, name, status, foods, isClaimed, parts }` for the whole dish. `suggested[]` is the set of changes sent for it that nobody has answered, if there is one |
| `get_kitchen` | none | the equipment list, and what it did at earlier meals |
| `find_recipes` | `text?` | `{ recipes: [{ id, name, ingredients }], drafts: [{ id, name, example? }] }`: the saved recipes, or those whose name, ingredients or source mention `text`, the last added first; and every recipe not saved yet |
| `get_food_at_home` | none | `{ cupboard, freezer, people }`: the cupboard as it is now, in the shape of the public list, or null, the things in the freezer, as `GET /private/freezer` gives them, and who there is, by name, with what each cannot have (D784) |
| `get_draft` | `id` | `{ id, revision, example?, flags, howMuch?, said?, changed?, recipe, parts, page }`: a recipe not saved yet, each part read as `get_recipe` reads one. What it was read from is left out |
| `change_draft` | `id`, `revision`, `asked`, `answer?`, `changes` as in `change_recipe` | the same, after the changes (D782). Done at once, and the app can put back the last set. `isError` when one change is refused, or when `revision` is not the latest |
| `get_recipe_rules` | none | `{ rules, facts }`: how to write a new recipe, and what it is written from, as the app's own assistant is given it: format, filing, equipment, cupboard, freezer, people by name with what each cannot have, tastes, past feedback and safe temperatures. Without makes |
| `create_recipe` | `asked`, `howMuch`, `eating?`, `recipe`, `parts?`, `foodsUsed`, `flags?` | a new draft, as `get_draft` reads it, and `better?`: what to put right with `change_draft`, such as the oven a step leaves out. `isError`, with nothing kept, when a check fails that would refuse the app's own assistant, or the recipe does not fit `howMuch`: `{ by: 'people', people }` or `{ by: 'ingredient', item, quantity, unit? }`, which the chat has to ask for. `eating` is the names of who is eating it, when it is not whoever usually does |
| `change_recipe` | `recipe`, `changes: [{ recipe, path, value, reason }]` | `{ proposals, page }`: every change to one saved recipe and its parts as one set (D780), waiting for a person, and the address where they accept it. At most 20. All are refused if one is. It takes the place of the set that was waiting, from a chat or from the app |
| `start_timer` | `text`, `minutes` | the new timer |
| `change_timer` | `id`, `minutes` | the timer |
| `shift_schedule` | `minutes` | `{ steps, courses }`: the steps with new times, and when each course is now served |
| `mark_step` | `id`, `mark`: `done`, `skipped` or `undo` | the step |
| `save_note` | `text` | `{ proposals }`: a note about the whole cook, waiting for a person |
| `save_feedback` | `target`, `text`, `by?`, `verdict?` | `{ proposals }`: feedback on the cook, waiting for a person. `by` is whose opinion it is; without it, the person signed in |
| `propose_change` | `recipe`, `path`, `after`, `reason` | `{ proposals }`: a change to a recipe, for next time, waiting for a person. `path` is written as in a plan's adaptations; a null `after` removes what is there |
| `add_photo` | `content`, `target?`, `caption?` | `{ id, cook, target }`: a photo of the food, kept at once (D850). `content` is a JPEG as base64, no longer than `POST /photos` takes. It is of the cook in progress, or the last one. Without `target` it is of the only dish; `isError` when there are several. Everything in the file but the picture is removed |
| `end_cook` | none (the active cook) | `{ id }`: the cook ended for everybody, as `POST /cooks/:id/finish` ends it, with nothing published (D851) |
| `suggest_faces` | `faces: [{ name, face }]` | `{ faces }`: who was given a picture, done at once (D424). The name is from when it only suggested. It leaves out anyone who has chosen one; `isError` when that is everyone, when one person is named twice, or when two people have the name |
| `suggest_taste` | `who`, `isGroup`, `members?`, `kind`, `option` | `{ proposals }`: how a person or group likes a kind of choice that a recipe offers, waiting for a person (D524). Accepting it adds a group nobody has listed, with the `members` given. `isError` when a person is not listed, when no recipe offers that option, or when it is stored or waiting already |

`change_draft` and `create_recipe` change or add a recipe that a person has still to save, so nothing is public or kept by them. No tool confirms a draft or proposal, deletes anything, reads a secret, or reaches the house. Each tool calls the same core function and store as the matching I2 endpoint (`get_recipe` has none, because recipes are public files). `add_photo` and `end_cook` also act at once, and neither can be undone by an assistant. The four tools that change the live cook (`start_timer`, `change_timer`, `shift_schedule`, `mark_step`) apply at once, because the cook asked aloud; the change is marked `changedBy: "assistant"`, shown on every screen, and can be undone with one tap (spec section 2, rule 5). A schedule move is about no one step, so in the state's `changes` its `stepId` is null, and undoing it takes the same amount off every step and course it moved, except a step that has been marked, or anything made later that has begun since. A person marking or changing the same step takes the change over, and nothing is left to confirm.

`save_note`, `save_feedback`, `suggest_taste`, `propose_change` and `change_recipe` save nothing: each leaves a proposal (`GET /proposals`, `from: "voice"`). Notes and feedback are about the cook in progress, or the last one. Who is speaking comes from the sign-in.

`get_kitchen` and `get_food_at_home` return private data to the person's own assistant; that is the point of it, and the sign-in is what protects it.

Fallback if a voice mode will not call tools: `GET /cooks/:id/state.txt?key=…`, a plain-text page of the same state. The key is random, made per cook, shown only to a signed-in device, and stops working when the cook is finished. The page contains step text and temperatures and no private data. Build this only if T5 fails.

## 4. I4: Home Assistant to Worker

`POST /api/v1/ingest/readings`, `Authorization: Bearer <ingest secret>`. The ingest secret is valid for exactly six requests: this one, `GET /ingest/status`, `GET /speak/next`, `POST /speak/:alertId/spoken`, `POST /ovens/next` and `POST /ovens/:orderId/result`. It can read nothing else and write nothing else.

```json
{ "v": 1, "readings": [
  { "source": "probe-4", "kind": "core-temperature", "value": 42.1, "at": "2027-01-03T14:36:40+00:00" },
  { "source": "probe-4", "kind": "ambient-temperature", "value": 128.0, "at": "…" },
  { "source": "small-oven", "kind": "oven", "setting": "fan", "temperature": 130, "measured": 128, "state": "on", "at": "…" }
] }
```

- Sources are generic names (`probe-1` to `probe-4`, `main-oven`, `small-oven`). The mapping from Home Assistant entity ids to these names lives in the Home Assistant automation, not here.
- **As built** (31 Dec 2026, D491): with no nudge address set up yet, the automation asks `GET /ingest/status` once a minute while a probe is out of its charger or an oven is running, then sends every 15 seconds until it gets `409`. It sends each oven's state and `measured`; what an oven is set to is not known there.
- **An oven has two temperatures** (D492). `temperature` is what it is set to and is compared with the step. `measured` is how hot it is inside, and is only shown. Both are optional: an oven that does not say what it is set to is compared by its mode alone. The house stops sending an oven it has lost touch with, and after `staleOvenAfterSeconds` it shows as "Not reporting".
- **Starting and stopping.** When a home cook starts or ends, the Worker sends the empty nudge (section 5). The automation then calls `GET /ingest/status`, which answers `{ "v": 1, "active": true }` or `false`, and starts or stops sending. Readings sent with no active cook get `409`, which also tells the automation to stop.
- **Heartbeat.** While active, the automation sends at least one request a minute, even with an empty `readings` list.
- Send on change, at most one request every 10 seconds, batching readings (development rule 12.7: don't load the box).
- **A steady probe is still sent once a minute.** The heartbeat carries the core temperature of every probe that is still reporting, even if it has not changed, with the time it was last reported and not when it last changed. Otherwise a probe that settles looks like one that has stopped, and food that has to stay hot for a while (`hold`) would never count as ready. A probe that has stopped reporting is left out.
- More than 12 requests in a minute get `429`. A reading more than a minute in the future is dropped. A source or kind the Worker does not know is ignored.
- With every probe charging, lost or failed, and no oven to report, there is nothing to send, and the automation sends nothing: the cook then turns `degraded`, which is what offers the boxes to type temperatures in (D491).
- No request for 2 minutes sets `degraded: true` and the cook behaves as away.

The automation itself lives in the Home Assistant repositories and is built there under their rules.

### Setting an oven (D720 to D726)

While a home cook is active the house asks every 5 seconds, `POST /api/v1/ovens/next`, and says what it could set:

```json
{ "v": 1, "ovens": [
  { "oven": "small-oven", "can": true },
  { "oven": "main-oven", "can": false, "why": "unreachable" }
] }
```

- `why` is `unreachable`, `remote-off` (the oven does not allow remote control or remote start) or `busy` (somebody is using its controls). An oven that is left out cannot be set from the app.
- The answer is `204`, or one order: `{ "v": 1, "id", "oven", "do": "set", "mode": "fan", "temperature": 180, "until" }`, or the same with `"do": "stop"` and no mode or temperature. `409` means no cook is active at home: stop asking.
- **An order is given once.** It is never repeated, even if the answer was lost, and must not be done after `until`, 60 seconds after the person pressed. A stop is given before anything else.
- The house checks the oven, the mode and the temperature again for itself, then reports to `POST /api/v1/ovens/:orderId/result`: `{ "ok": true }` only once the oven itself says it is doing it, or `{ "ok": false, "why" }` with one of the words above, `refused` or `timeout`.
- After `timeout`, or 60 seconds with no result, nobody knows what the oven did. The screen says to go and check it, and never that it did not start.
- Modes and the range of temperatures are in `packages/worker/config/house.json`. No microwave programme is among them.
- On the state, `ovens[].control` is `{ modes, temperature: { min, max }, blocked, order }`. Once the house has not asked for 60 seconds, `blocked` is `unreachable`, and an oven nothing was asked of in this cook has no `control`. `order` is the last one: what was asked, `at`, `status` (`sending`, `done`, `failed`) and `why`.
- An oven that is `remote-off` or `busy` can still be asked to stop. `busy` also covers an open door.
- **The house carries out one order at a time, in the order given**, so a stop always acts after the set before it, which can take half a minute. The app ignores what is reported of an order that another has replaced. A set is refused while the house has an order for that oven, and while a stop waits.

## 5. I5: speaker fallback

1. An alert is due and no device has posted `/spoken` for it within `config.speakerDelaySeconds` (10).
2. The Worker sends `POST` with an empty body to a Home Assistant Cloud webhook address held as a Worker secret. This request carries no content.
3. The Home Assistant automation calls `GET /api/v1/speak/next` with the ingest secret. The Worker answers `{ "v": 1, "id": "a-12", "text": "Take the rare joint out of the small oven" }`, or `204` if there is nothing. It gives the same answer until step 4 arrives or 60 seconds pass, so a lost reply is not a lost alert.
4. Home Assistant says it on the kitchen speaker with its announce feature, then calls `POST /api/v1/speak/a-12/spoken`. The automation never needs to know which cook it is.

An announcement can be fetched for 60 seconds from when it was first needed. One missed by then is dropped, never said late. A nudge the house does not accept is tried again every 5 seconds within that time.

The nudge is the same empty request whether a cook is starting, ending or has something to say; Home Assistant asks the Worker which. Which voice Home Assistant uses is chosen in its automation, not here.

Rules, all from `config/alerts.json`: home cooks only; action timers only; alerts within 30 seconds merged; repeat at 2 and 5 minutes if still unconfirmed, then stop; off when the per-cook switch is off; every announcement logged with times so the delays can be tuned. Unverified: that the webhook is available on Sam's subscription (T7).

## 6. I6: model API

Called only from `packages/worker/assistant/`, through one adapter (`Model` in `model.ts`) so the provider can change. The key is a Worker secret. The provider, model, prices, cap and limits are in `packages/worker/config/assistant.json`.

- One prompt template per `job`, stored as data in `packages/worker/assistant/prompts/`, not in code.
- The model is asked for structured output matching a schema per job (a draft recipe; a list of proposals; an answer). Output that fails the schema, or that the core library or a safety rule refuses, is sent back once with what was wrong, then returned as an error. It is never shown as if it were valid.
- Every request is logged with job, token counts and cost, and never its text. The most a request could cost is counted against the monthly cap before it is sent, in one database statement, so requests sent together cannot pass the cap between them. The real cost replaces it afterwards.
- **What came before.** `ideas` and `invent` are told `feedback` (the latest things said about past meals, up to 40 of them and 8,000 characters: `about`, `verdict`, `text`), `loved` (names of dishes and meals with a heart) and `tastes` (`kind` or `recipe`, and the `options` that people eating like). A new recipe with a choice of a `kind` in `tastes` is refused unless it is split and has those options by id, because a plan counts people by them. `debrief` is told `howItWent`: each step's planned and ticked times and each probe's temperatures, at most 24 a probe, in minutes from `zero` (D520 to D523).
- The model never sees a secret, and is never given the household code or anyone's sign-in. The app adds no names: a plan is sent without its name, course names, own rows or reasons for changes; needs are sent without whose they are; earlier feedback, hearts and how people like their food are sent without whose they are; in earlier feedback the names of listed people are swapped for made-up ones, as they are in the person's words for `preference`, `ideas` and `invent`, and in the `notes` given to `capture`. In the other jobs the person's own words are sent as typed.
- Text from a web page is sent as data, apart from the instructions. Only public addresses by name are fetched, on the usual ports, with a size and time limit. Photos lose their location and device data before they are sent.
- `invent` is told what somebody eating cannot have and must have, how many are eating and the food-safety table. It is not told whose need it is.
- `invent`, `capture`, `change-recipe` and `ideas` are given the kitchen list (`equipment`) without any `model`, because a recipe that names a make is refused, the number of probes, and what the equipment did at earlier meals (`measured`, D507). `isOurKitchen` is false only when somebody has emptied the list, and `equipment` is then the generic kitchen. How to use it is in `prompts/equipment.json` (D500 to D506). `ask-step` and `adjust` are given the equipment of the kitchen the meal is cooked in.
- `ideas`, `invent`, `change-draft`, `change-recipe`, `adjust` and `ask-step` are given `cupboard`, which is core's `cupboardList`, and left out when there is no list or the meal is cooked away from home (D760 to D763). `prompts/cupboard.json` says how to read it, and `prompts/from-cupboard.json` that a recipe never mentions it. `ask-step` is also told `mustAvoid` and `mustSuit`, because it may suggest something from the cupboard. `capture` is not given it: it writes down what the source says.
- `capture` and `invent` are given the names on the two category lists and may suggest where to file the recipe. A suggested name that is not on the lists is dropped before anyone sees it.
- The reply is always a proposal. Arithmetic and food-safety limits are recomputed by the core library after any accepted change.

The provider is Anthropic and the model Claude Opus 5.6, capped at $30 a month (D110). `packages/worker/adapters/claude.ts` is the only file that knows this. Until `MODEL_API_KEY` exists, a stand-in returns fixed example replies from `packages/worker/data/example-replies/`.

- The schema is given to the model in words and every answer is checked here. The API cannot enforce it, because a change may set a field of any type.
- A failed request is not tried again by itself, because the cap has not counted a second one. An answer that was cut short or refused counts what it cost, and is asked for once more like any other wrong answer.
- A request turned away with an HTTP status, such as for a wrong key or a busy spell, never started, so it counts nothing. One that stalls or breaks off keeps counting at its most.
- Each attempt is stopped after `timeoutSeconds`, even in the middle of an answer. The screens wait long enough for two.

## 7. I7: GitHub

Confirmed data lives in a **separate public data repository** (D61, Sam: "recipes should sit in a data repo. yes."), not in this one. It is [srapley-spec/recipes](https://github.com/srapley-spec/recipes), named by the setting `DATA_REPOSITORY` (`owner/name`) in `packages/worker/wrangler.jsonc`. The Worker commits to it through GitHub's Git database API, which can put a recipe and its parts in one commit, with a token limited to that repository's contents, so the token cannot touch code, workflows or anything that deploys.

- One commit per confirmed item, with a message saying what, and never who (D417). A proposal's reason is left out of it too, because it can repeat something private.
- Whether a recipe has been cooked is not committed (D415). It is in the Worker's own table `cooked`. A recipe with no row there was saved before D415. It has not been cooked if its public file still says `untested`; otherwise it has been cooked if a step of it that was not skipped is in the record of a meal written up afterwards, and not if none is. The record of a cook the app ran says nothing here, because ending that cook has marked what was cooked. The next save of that recipe gives it a row.
- The branch is never forced. If somebody else committed first, the change is checked again on top of theirs and tried again.
- The Worker reads from its own copy, kept in its database and checked against the branch. Screens that only read go on working while GitHub is down; saving answers `503`.
- Folders: `recipes/`, `menus/`, `cooks/`, `photos/`, `pictures/`, `config/`. `pictures/` holds freely licensed pictures of dishes that somebody else took, with who took each (D445); only the site's build reads it. The Worker validates against the schema and runs the privacy check first, and strips location and device data from photos.
- Plans are never committed. A cook record leaves out rows and timers that somebody typed, the reasons for a meal's changes, and hearts. It is committed only when the cook is finished and a person has seen what will be public.
- The data repository holds no code and no workflow. This repository looks on a schedule whether it has been pushed to since the last deploy, and starts one if so (`data-changed.yml`, D220). The build checks every file against the schemas, so data that does not fit fails the deploy and leaves the live site as it was. GitHub runs schedules hours late or not at all, so the built pages can be hours behind, or until the next merge. To bring them up to date at once, start `data-changed` by hand under Actions. What must show at once comes from the Worker's own copy.
- This repository keeps `schemas/`, `tests/fixtures/` and one example recipe for documentation. `recipes/trifle.json` moves to the data repository when it exists.
- Sam creates the data repository, or asks an agent to (an agent can create only a private one, which he then makes public).

## 8. I8: notifications

Two routes, both delivered by iOS to the app (D57). There is no Web Push.

- **Local.** For every timer with a known end, the web screens ask the frame to schedule a local notification (I13 `notify.schedule`), from the alerts in the live state. These fire on time with no network. Whenever the cook state changes, the schedule is replaced.
- **Remote.** For anything the device could not have predicted (a probe reaching target, a change made on another device, a chase for an unconfirmed step) the Worker sends a push through Apple's push service to every registered device. Payload, beside Apple's own `aps` fields: `{ "v": 1, "alertId", "title", "body", "cook", "speak" }`, where `body` is the instruction itself. Every push sets `content-available`, which wakes the app to refetch its alerts. A change of schedule with nothing to show is a background push with only `v` and `cook`.
- A change that moves the schedule sends a second kind of push with nothing to show, so a locked phone fetches the new alerts. Both kinds are in `tests/contracts/i8/push.json`.
- An action is announced when it starts and a timer when it ends. A timer's start is announced too, once and without repeats, when no timer or hold it waits for ends at that moment (`startsAlone` in core). A timer someone adds during the cook is not announced at its start.
- While a probe is short of its target, whatever waits for that step is not announced and shows as `not-started`, however late it gets (`statusAmong` in core). When the probe gets there, or someone marks the step, those steps start no earlier than that. A forecast changes the time shown, and never announces anything.
- If a probe says nothing, people are asked to check the temperature at the step's planned end. Each reading puts that off, by `staleProbeAfterSeconds` before the planned end and `recheckAfterMinutes` after it. Food that is hot enough but has to stay so (`hold`) is asked about again when the hold would be over, before or after the planned end, and the words say why. Away, the phone schedules this itself. At home it is pushed when it is due, and the kitchen speaker says it.
- An alert keeps its id until its time changes; then it is a new alert. The repeats at 2 and 5 minutes have their own ids (`-r1`, `-r2`), are titled "Not confirmed yet" and only ever arrive by push.
- A device registers with `POST /push/register` `{ deviceToken, environment }` after the person allows notifications.
- Sending sits behind one adapter in the Worker (`adapters/push`).
- Notifications are marked time-sensitive. Unverified until T3: delivery delay on a locked phone.

## 9. I9: Reminders

The frame writes to Reminders directly with Apple's EventKit (I13 `reminders.add`): one reminder per item, title `quantity unit item`, in the list named in configuration ("Shopping"), created if missing. The frame asks for permission the first time. It answers with how many were added, so the screen can say "39 added to Shopping". In a plain browser there is no bridge, and the screen offers the list as text to copy.

## 10. I10: speech and staying awake

- Each device either says alerts in words or makes a short sound without them (D580). What follows about speaking is for a device with the voice on. With it off the frame plays the sound itself at the alert's time, so that it is heard with the phone on silent; the notification sounds if the app cannot. A sound is not posted to `/spoken`, because it has told nobody what to do. `speak` is for a sentence somebody has asked for, and is said either way.
- The frame speaks an alert with the system voice, then posts `/spoken` itself (section 13). During an active cook the frame holds an audio session that mixes with and briefly lowers other audio, so speech works with the phone locked. Unverified until T2: that iOS keeps the app alive long enough in the background for a cook of several hours; the local notification is the backstop when it does not.
- The frame keeps the screen awake during a cook (I13 `cook.active`).
- In a plain browser (the HomeView, a laptop) the page uses the browser's speech synthesis, or with the voice off a sound of its own, while on screen and a wake lock where one exists.

## 11. I11: recipe pages

For each recipe the build generates `recipes/<id>.html` with schema.org `Recipe` markup (name, ingredients, instructions as `HowToStep`, times, yield) and `recipes/<id>.txt`. Menus get the same with their merged timeline. An index lists them all. No sign-in. Whether HomeView's cooking mode recognises the markup is unverified (T1). The page is complete without a script. A small one adds, for a signed-in device only, everyone's hearts and where the recipe is filed. The markup leaves out times: a recipe's own summary is words, and adding up steps that overlap would state a time nobody measured. `recipes/index.txt` lists every recipe. The build also writes `data/catalogue.json` (`{ v, recipes, menus, cooks, categories }`), which the screens read. Recipes and menus come from the folder named by `DATA_DIR`; without it the site is built from the invented recipes in `tests/fixtures/`.

## 12. I12: data files

There is a schema for each: recipe, menu, plan, kitchen, cook, categories, alerts and food safety, with shared definitions in `common.schema.json`. The TypeScript types are generated from them (`npm run generate:types`), and `tools/config/data.json` lists the valid and invalid examples of each. `recipes/trifle.json` conforms. Every file carries `v`. A schema change is a contract change (rule 11.6) and needs independent review (rule 9.1).

## 13. I13: the bridge between the web screens and the Swift frame

**Proposed** (Claude, 28 Dec 2026, after Sam chose a thin Swift app). Needs independent review, since it is a stored contract between two things released separately.

The app is a Swift frame holding one web view that loads the site. The web screens are the same ones a browser gets. Everything a screen needs from the device goes through `packages/site/src/platform/`, which has two implementations of one interface: `native` (this bridge) and `browser` (web features, or a stated "not available here"). No screen calls the bridge directly.

**Transport.** Web to frame: `window.webkit.messageHandlers.bridge.postMessage({ v: 1, id, method, params })`, where `id` is a string and `params` is always an object. Frame to web: it calls `window.__bridge.receive(message)` with an object, not text: `{ v: 1, id, result }` or `{ v: 1, id, error: { code, message } }` for replies and `{ v: 1, event, data }` for events. The site detects the frame by the presence of the handler.

**Error codes.** `denied` (the person has refused permission; shown to them, never worked around), `invalid` (bad parameters), `unsupported` (this frame has no such method, or does not speak that `v`), `unavailable` (cannot be done now), `failed`. On `unsupported`, or no answer to `info` within 2 seconds, the site uses its browser implementation.

| Method | Params | Result |
|---|---|---|
| `info` | | `{ bridge: 1, app: "1.0 (12)", device: "phone" \| "pad", notifications: "allowed" \| "denied" \| "not-asked", reminders: same, aloud: bool }`. `aloud` says whether this device says alerts in words; a frame without it always does (`info-with-voice.json`) |
| `notify.requestPermission` | | `{ state }` |
| `notify.schedule` | `{ cook, alerts: [{ alertId, at, title, body, speak }] }`, the same shape as `GET /cooks/active/alerts` | `{ scheduled: n }`, at most 60. Replaces every pending alert; an empty list clears them. `speak` is the sentence to say, or `null` for a notification without a sound |
| `notify.register` | | `{ deviceToken, environment: "sandbox" \| "production" }` for `POST /push/register` |
| `speak` | `{ id, text }` | `{ spoke: true }` when finished, `{ spoke: false }` if it could not be said to the end |
| `alerts.aloud` | `{ on: bool }` | `{}`. Whether alerts are said in words from now on, those already scheduled included. The frame remembers it, because it also announces what the server sends while no web code runs. Off until set. On a frame that lacks it the site says that the app needs an update, and does not fall back |
| `cook.active` | `{ active: bool }` | `{}`. Starts or ends native alert speaking, the audio session and keep-awake. `false` also clears the pending alerts, so the site sends it only once the Worker has said that nothing is cooking. `failed` means the audio session did not start; alerts still sound as notifications |
| `reminders.add` | `{ list, items: [text] }` | `{ added: n }` or error `denied`. All are added or none are |
| `openExternal` | `{ url }` | `{ opened: bool }`; `false` when no app can open it. Web addresses and the app schemes listed in the frame's settings; anything else is `invalid` |
| `session.set` | `{ token }` or `{ token: null }` | `{}`. Stores or clears the sign-in token in the Keychain. Clearing it also clears the pending alerts |
| `share.take` | | `{ text, photo: { type: "image/jpeg", data }, left: n }`, where `data` is base64 and whatever is absent is `null`. The oldest thing shared with the app, which the frame then forgets; `left` is how many more wait. `text` is a link or words |
| `ready` | | `{}`. Sent once per page load: the page can now receive events |

| Event | Data |
|---|---|
| `notification.opened` | `{ alertId, cook }`, so the screens go to that step |
| `push.received` | `{ cook }`, so the screens refresh |
| `app.foreground` | |
| `share.received` | None. Something shared waits for `share.take`. Sent when the app comes to the front and after each `ready`, until nothing is left |

Rules:

- **The frame holds no recipe logic and no screens** except a loading view, a "cannot reach the app" view with retry, and permission prompts. If a thing can be done in the web screens, it is.
- **The frame loads only the site's own origin.** Any other address opens outside the app. The bridge answers only pages from that origin.
- **The bridge is versioned.** The web screens are released many times between app builds, so they must work with every bridge version still installed. `info.bridge` says which. A method that an old frame lacks falls back to the browser implementation. Removing or changing a method is a breaking change under rule 11.6.
- **What the frame holds.** The push token, and a copy of the device's sign-in token in the Keychain, handed over by the screens with `session.set` after sign-in. It needs this because a locked phone runs no web code: when a push arrives saying the schedule changed, native code fetches `GET /cooks/active/alerts` itself and replaces the local notifications. That fetch and the replace are the frame's only logic.
- **Speech is native.** When a cook is active and the voice is on, the frame, not the page, speaks each alert at its time from the same alert list and posts `/spoken` with `{ alertId, device: "phone" | "pad" }`. `speak` remains for one-off sentences while the app is open.
- **A notification can say its sentence itself** (D86), with the voice on. The frame records each sentence with the system voice and gives the recording to the notification as its sound, so a locked phone speaks even if iOS has stopped the app. One second before an alert, a running app silences that notification and speaks instead, so it is heard once. An alert more than 10 seconds late is not spoken.
- **Sharing into the app.** A share extension accepts one web link, some text or one photo, and leaves it in a folder it shares with the app (an App Group). It shows only whether that worked, holds no sign-in and calls no server. On `share.received` the site opens Add a recipe from Home or Recipes. From any other page it waits, because something there may be half done. Add fills itself in with `share.take`. Nothing is sent to the assistant until the person presses the button that makes the recipe. The extension does not open the app (D89).
- **One alert, once.** Local and pushed alerts carry the same `alertId`; the frame drops one it has already shown or spoken. The server also sends `alertId` as the push's collapse id, so iOS replaces rather than repeats. An id is never reused: each chase of an unconfirmed step has its own.
- **At most 60 pending local notifications** (iOS keeps 64): schedule the next 60 by time and top up whenever the list is replaced.
- **Events are queued** until the page says `ready`, so a notification tapped from a cold start still opens its step.
- The message handler answers only the main frame on the site's origin.
- The site's host is listed in the frame's `WKAppBoundDomains`, which WebKit requires before a page in an app may run a service worker. That it then launches offline is unverified until tried on a device; if it does not, the retry view shows.
- Fixtures: `tests/contracts/i13/`, read by the site's tests and the frame's.
- A new app build is needed only when the frame changes. Everything else ships by merging to `main`.
