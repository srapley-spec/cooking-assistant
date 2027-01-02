# Simulated cooks: five kinds of meal, cooked before a release

**Asked for**: Sam, 1 Jan 2027: it is not realistic to cook a meal before every change, so there has to be a way to simulate recipes, with clear tests to compare against. The kinds of meal the app should handle: baking, a roast dinner with one meat or two, a curry, a stir fry and a purée for a baby.

**Status**: the simulation, both lists of tests and the check on every pull request are built. Not built: the same cooks watched on the real screen in a browser. Asking the real assistant is `real-assistant-checks.md`. Everything here is **Proposed** by Claude (`docs/decisions/simulated-cooks.md`).

## What is simulated

`tests/simulate/meals.json` holds five meals, each made of invented recipes written the way a recipe should be:

| Meal | What makes it hard |
|---|---|
| A bake | A cake that serves 10 with 2 eating. A tin to line early. One ingredient split between the batter and the top. A cook half as fast again as the recipe allows |
| A roast | Two meats in two ovens, each to its own temperature on its own probe, then rested. Potatoes in the main oven once the bird is out. Ovens a tenth faster than planned |
| A curry | Three hand steps, a long simmer, and rice timed to finish with it. Cooked for 2 from a recipe for 4 |
| A stir fry | Everything cut and mixed first. Nothing may wait once the pan is hot |
| A purée for a baby | A batch of 6 portions whoever is eating. Nothing added, cooled quickly, kept in portions |

Each meal says how many people are cooking: one, or two for the roast.

Two more meals are cooks in which the cook changes something, each of one dish:

| Meal | What the cook does |
|---|---|
| The curry again | Adds a timer of their own in minute 10 |
| The joint alone, cooked to a temperature that is only safe if it was seared | Skips the sear, is told, and then sears it before starting anything else |

Each is cooked through the real Worker (the real routes, the real cook object, the real alerts) with three stand-ins:

- **A pretend clock**, moved on a minute at a time, so a 50 minute bake takes a fraction of a second.
- **A pretend cook** with one pair of hands. They do what the app shows, in the order it shows it, one hand step at a time, and say when each is done. They take food out when its timer ends or its probe is there. They never do a step before the ones it needs. `pace` makes them slower than the recipe allows.
- **A pretend house**, which sends what the ovens and probes would: nothing while no oven is on and no probe is in food, as the real one does, and a temperature that climbs to its target in the planned time, or faster with `ovenSpeed`.

## The tests: what a cook has to be shown

`tests/simulate/expectations.json`. Each is one sentence, decided by one function from what the screens were told each minute.

| Id | Must be true | Asked of |
|---|---|---|
| `amounts-kept` | A cake or a batch is made at the amounts written, whoever is eating, and every amount its step uses is shown | Bake, purée |
| `amounts-follow-eaters` | Amounts follow the number eating, nothing counted is cut to less than a half, and every amount a step uses is shown | Roast, curry, stir fry |
| `written-order` | One dish is cooked in the order its recipe is written | One dish |
| `needs-first` | No step is planned before a step it needs has ended | All |
| `oven-setting` | Every step that uses an oven carries its mode and its temperature | All |
| `instructions-carried` | Every step carries its recipe's method lines and what its timer says at the end | All |
| `hands-not-doubled` | No more steps done by hand are planned at once than there are people cooking | All |
| `timer-end-told` | The cook is told when every timer ends, in the minute it ends | All |
| `alerts-for-timers-only` | One dish alerts only when a timer ends, never for a step done by hand | One dish |
| `alert-said-once` | No step is alerted more than twice, once as it starts and once as it ends | All |
| `timer-waits` | A timer never runs while a step it needs is still to do | All |
| `timers-run-full` | Every timer runs its written length from when the cook was ready for it | All |
| `hot-pan-never-waits` | Everything cut and mixed by hand is finished before the pan is hot | Stir fry |
| `probe-ends-step` | Each meat is ready within 2 minutes of its own probe reaching its temperature, and the cook is told | Probes |
| `meat-rests` | Each meat rests for its written time before the step after it is done | Probes |
| `added-timer-rings` | A timer the cook adds runs its length from when it was added, and the cook is told once, in the minute it ends | The cook adds a timer |
| `skipped-sear-warned` | When the cook skips searing food that is only safe seared, the app says so in that minute and until it is seared, and not after | The cook skips a step |
| `on-time` | With a cook who keeps up, the last step is done within 10 minutes of the time to eat | Cook keeps up |
| `finishes` | Every step can be done, nothing is left unconfirmed, and the cook ends | All |

## The tests: what the screen has to show

What the Worker says is not yet what a person sees. So a few moments of each simulated cook of one dish are shown to the real Cook screen in a browser: before anything is done, the first running timer, the first problem the app reports, and the end. `tests/simulate/shown-expectations.json` says what the screen has to show at each, and `tests/browser/simulated-cooks.ts` has one check for each line:

| Id | The screen has to show |
|---|---|
| `steps-in-written-order` | Every step with its instruction, in the order the recipe is written, whatever has been done |
| `amounts-on-steps` | On each step still to do, the exact amount, with its unit, of everything it is the first to use |
| `oven-setting-on-step` | The temperature and the mode on a step that uses an oven |
| `method-on-step` | Its method on every step still to do, a tap away at most |
| `done-on-every-step` | A Done button on every step still to do |
| `timer-waits-for-start` | A Start button, and no countdown, on a timer nobody has started |
| `running-timer-counts` | The minutes left on a running timer and the time it ends, both right, and what to do when the time is up |
| `no-kitchen-warning` | Nothing about readings from the kitchen, in a meal with no probe |
| `never-late` | Nothing that says the cook is late or behind |
| `problem-told` | A problem the app has found, in its own words |
| `progress-counted` | How many steps are done, out of how many |

The moments are files in `tests/simulate/shown/`, written by `packages/worker/test/simulate/shown.test.ts`. That test fails when a simulated cook no longer goes as the files say, and `npm run simulate:shown` writes them again; the change to the files is then in the pull request for a reviewer to read. The browser test runs at the phone's size only, one page for each cook, and takes a few seconds.

What this does not do: press anything on the screen (the pretend cook still speaks to the Worker directly), show a meal of several dishes, or look at every minute.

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

`tests/simulate/known-failures.json`, as first run on `main`, before amounts as written (D790) had merged. The roast passed everything then. The other four failed 18 expectations between them:

| Meal | Failed | Waits for |
|---|---|---|
| Bake | `amounts-kept` (0.6 of an egg) | Amounts as written (D790). Mended since, and gone from the list |
| Bake | `written-order` (the tin lined after the wet mix), `alerts-for-timers-only` and `alert-said-once` (12 alerts for hand steps, one step alerted 5 times), `timer-waits` (the bake shown as running before the tin was filled), `no-kitchen-warning` | One dish at the cook's own pace (F65) |
| Curry | `alerts-for-timers-only`, `timer-waits`, `no-kitchen-warning` | F65 |
| Stir fry | `hot-pan-never-waits` and `timer-waits` (the pan was on with the chicken still to slice), `written-order`, `alerts-for-timers-only`, `alert-said-once`, `no-kitchen-warning` | F65 |
| Purée | `amounts-kept` | D790. Mended since, with `fixedAmounts` on the recipe |
| Purée | `alerts-for-timers-only`, `no-kitchen-warning` | F65 |
| Bake, stir fry | `hands-not-doubled` (three hand steps planned at the same minutes for one cook) | Mended since: the timeline books the people cooking (D856). For the stir fry that also mended `hot-pan-never-waits`, `timer-waits` and `alert-said-once`, because one cook can now keep up with what is planned |

The check fails on anything new, and on a mend that leaves its line in the list, so the list can only get shorter.

The cook at its own pace (F65) is on `main` and mended every line that waited for it, so those lines are out of the list, and a one-dish cook that went back to the clock would fail here. The pretend cook cooks that way: it takes the steps in the order listed, presses Start on a timer when it comes to it, and says a timer is over only after it pressed Start. The list is now empty. `no-kitchen-warning` was the last kind of line in it: the Worker tells every screen that the kitchen has gone quiet, and it is the screen that decides whether a person is told. So that expectation is now asked of the screen (below), where it passes.

`hands-not-doubled` is asked of nothing at the cook's own pace, where hand steps have no times. The roast is cooked twice, by two people and by one, so that several dishes with one cook are held to it too.

## Done means

- `packages/worker/test/simulate/simulate.test.ts` cooks every meal on every pull request that touches the Worker or core, and fails on any expectation that is not a known failure.
- `packages/core/src/followable/followable.test.ts` proves each rule with a recipe that breaks it, and `packages/worker/test/simulate/written.test.ts` that every simulated recipe breaks none.
- `packages/worker/test/simulate/shown.test.ts` keeps the moments shown to a screen, and `tests/browser/simulated-cooks.spec.ts` holds the real Cook screen to `shown-expectations.json` at each.
- `node tools/simulate/written.ts <folder>` reports the rules over a folder of real recipes.

## Not built, and what it would take

- **The real screen, pressed.** The screen is now shown moments of each one-dish cook and read (above). Nothing presses its buttons: a Done button that did nothing would pass here, and is left to `tests/browser/cook-own-pace.spec.ts`. Meals of several dishes are not shown to a screen.
- **The real assistant.** Built since, in `real-assistant-checks.md`: it waits for a key and a workflow merge, both Sam's.
- **Nothing here tastes anything.** A simulated cook says the app can be followed. It cannot say the cake is good.
