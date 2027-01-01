# Simulated cooks: every kind of meal, cooked before a release

**Asked for**: Sam, 1 Jan 2027: it is not realistic to cook a meal before every change, so there has to be a way to simulate recipes, for what the household really cooks (baking, roast dinners sometimes with two meats, curry, stir fry, puréed food for a baby), with clear tests to compare against.

**Status**: the simulation, both lists of tests and the check on every pull request are built. Not built: the same cooks watched on the real screen in a browser, and questions put to the real assistant. Everything here is **Proposed** by Claude (`docs/decisions/simulated-cooks.md`).

## What is simulated

`tests/simulate/meals.json` holds five meals, each made of invented recipes written the way a recipe should be:

| Meal | What makes it hard |
|---|---|
| A bake | A cake that serves 10 with 2 eating. A tin to line early. One ingredient split between the batter and the top. A cook half as fast again as the recipe allows |
| A roast | Two meats in two ovens, each to its own temperature on its own probe, then rested. Potatoes in the main oven once the bird is out. Ovens a tenth faster than planned |
| A curry | Three hand steps, a long simmer, and rice timed to finish with it. Cooked for 2 from a recipe for 4 |
| A stir fry | Everything cut and mixed first. Nothing may wait once the pan is hot |
| A purée for a baby | A batch of 6 portions whoever is eating. Nothing added, cooled quickly, kept in portions |

Each is cooked through the real Worker (the real routes, the real cook object, the real alerts) with three stand-ins:

- **A pretend clock**, moved on a minute at a time, so a 50 minute bake takes a fraction of a second.
- **A pretend cook** with one pair of hands. They do what the app shows, in the order it shows it, one hand step at a time, and say when each is done. They take food out when its timer ends or its probe is there. They never do a step before the ones it needs. `pace` makes them slower than the recipe allows.
- **A pretend house**, which sends what the ovens and probes would: nothing while no oven is on and no probe is in food, as the real one does, and a temperature that climbs to its target in the planned time, or faster with `ovenSpeed`.

## The tests: what a cook has to be shown

`tests/simulate/expectations.json`. Each is one sentence, decided by one function from what the screens were told each minute.

| Id | Must be true | Asked of |
|---|---|---|
| `amounts-kept` | A cake or a batch is made at the amounts written, whoever is eating | Bake, purée |
| `amounts-follow-eaters` | Amounts follow the number eating, and nothing counted is cut to less than a half | Roast, curry, stir fry |
| `written-order` | One dish is cooked in the order its recipe is written | One dish |
| `needs-first` | No step is planned before a step it needs has ended | All |
| `oven-setting` | Every step that uses an oven carries its mode and its temperature | All |
| `no-kitchen-warning` | A meal with no probe in it never says the kitchen has gone quiet | No probe |
| `alerts-for-timers-only` | One dish alerts only when a timer ends, never for a step done by hand | One dish |
| `alert-said-once` | No step is alerted more than twice, once as it starts and once as it ends | All |
| `timer-waits` | A timer never runs while a step it needs is still to do | All |
| `timers-run-full` | Every timer runs its written length from when the cook was ready for it | All |
| `hot-pan-never-waits` | Everything cut and mixed by hand is finished before the pan is hot | Stir fry |
| `probe-ends-step` | Each meat is ready within 2 minutes of its own probe reaching its temperature, and the cook is told | Probes |
| `meat-rests` | Each meat rests for its written time before the step after it is done | Probes |
| `on-time` | With a cook who keeps up, the last step is done within 10 minutes of the time to eat | Cook keeps up |
| `finishes` | Every step can be done, nothing is left unconfirmed, and the cook ends | All |

## The tests: how a recipe has to be written

`packages/core/src/followable/`, with its words and limits in `packages/core/src/data/followable.json`. These are asked of any recipe: an invented one, a saved one, or one the assistant has just written. The format cannot say them, so a recipe can be valid and fail every one.

| Rule | Must be true |
|---|---|
| `share-as-amount` | A step that uses part of an ingredient says how much as an amount ("100g of the chocolate"), not "two thirds" or "the rest" |
| `oven-setting` | A step that uses an oven of the kitchen says its mode and its temperature |
| `timer-says-end` | Every timer says what to do when it ends |
| `done-sign` | A cook of 20 minutes or more says how to tell it is done |
| `first-look` | 30 minutes or more in an oven says after how many minutes to look first |
| `every-ingredient-used` | Every ingredient is used by a step, unless it is optional |
| `rest-after-probe` | Food cooked to a temperature is rested afterwards |
| `baby-nothing-added` | A meal for a baby has no salt, stock, sugar, honey or whole nuts in it |
| `baby-cooled` | A meal for a baby is cooled before it is eaten |
| `baby-kept` | A meal for a baby says how the rest is kept |

The three rules for a baby's meal follow the NHS pages named beside each in `followable.json`: no salt or sugar added, stock cubes and gravy included; no honey before 12 months; whole nuts can choke a child under 5; hot food is cooled and tested; a batch is cooled within 1 to 2 hours and kept in the fridge for up to 2 days or frozen. Which recipes are for a baby is decided by how they are filed.

The rules read words, so they can be wrong both ways: "roughly a third of the curry" is caught though it is no ingredient, and a recipe can say "check at 40 minutes" about the wrong thing and pass. They find what a cook would have to guess. They do not say the advice is good.

## What fails today

`tests/simulate/known-failures.json`, as first run on 1 Jan 2027. The roast passes everything. The other four fail 18 expectations between them, and every one is a fault a person met in a real cook that day:

| Meal | Fails | Waits for |
|---|---|---|
| Bake | `amounts-kept` (0.6 of an egg) | Amounts as written for a cake (D790) |
| Bake | `written-order` (the tin lined after the wet mix), `alerts-for-timers-only` and `alert-said-once` (12 alerts for hand steps, one step alerted 5 times), `timer-waits` (the bake shown as running before the tin was filled), `no-kitchen-warning` | One dish at the cook's own pace (F65) |
| Curry | `alerts-for-timers-only`, `timer-waits`, `no-kitchen-warning` | F65 |
| Stir fry | `hot-pan-never-waits` and `timer-waits` (12 minutes of knife work planned into 6, so the pan was on with the chicken still to slice), `written-order`, `alerts-for-timers-only`, `alert-said-once`, `no-kitchen-warning` | F65 |
| Purée | `amounts-kept`, `alerts-for-timers-only`, `no-kitchen-warning` | D790, F65 |

The check fails on anything new, and on a mend that leaves its line in the list, so the list can only get shorter.

## Done means

- `packages/worker/test/simulate/simulate.test.ts` cooks all five meals on every pull request that touches the Worker or core, and fails on any expectation that is not a known failure.
- `packages/core/src/followable/followable.test.ts` proves each rule with a recipe that breaks it, and `packages/worker/test/simulate/written.test.ts` that every simulated recipe breaks none.
- `node tools/simulate/written.ts <folder>` reports the rules over a folder of real recipes.

## Not built, and what it would take

- **The real screen.** The simulation reads what every screen is told, not what a screen draws from it. A step whose instruction is on the server and never on the screen would pass. The next piece is to replay a simulated cook's states into the real Cook screen in a browser and read the page.
- **The real assistant.** Every test here and elsewhere uses a stand-in model. Holding what the real model writes against the rules above needs a model key in the checks, which is Sam's to enter, and is a workflow change, which is Sam's to merge.
- **One dish at its own pace.** When F65 is on `main` the pretend cook has to press Start on a timer. Until then it only follows the timetable.
- **Nothing here tastes anything.** A simulated cook says the app can be followed. It cannot say the cake is good.
