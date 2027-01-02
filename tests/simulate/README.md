# Simulated cooks

Five kinds of meal the app should handle are cooked here without a kitchen: a pretend cook, a pretend clock and a pretend house drive the real Worker from "Start the cook" to the last step, and what every screen was told, minute by minute, is held against a list of expectations. Five meals take about ten seconds. The story is `docs/stories/simulated-cooks.md`.

| File | What it is |
|---|---|
| `meals.json` | The meals: a bake, a roast with two meats (cooked by two people, and again by one), a curry, a stir fry and a purée for a baby. Who is eating, when, how many are cooking, how fast the cook is and how fast the ovens are. Two more are cooks in which the cook adds a timer (`addsTimer`) or skips a step until told it matters (`skips`) |
| `recipes/` | The invented recipes they are made of. Each is written as a recipe should be, so a failure is the app's, not the recipe's |
| `expectations.json` | What a cook has to show, one sentence each, and which meals each is asked of |
| `shown-expectations.json` | What the Cook screen has to show at a moment of a cook, one sentence each. Checked in a browser by `tests/browser/simulated-cooks.spec.ts` |
| `shown/` | What the Worker told every screen at a few moments of each one-dish cook. Written by a test: after a change that alters a cook, run `npm run simulate:shown` and commit what changed |
| `known-failures.json` | What fails today, and what each waits for. A new failure fails the check. So does a mend that leaves its line here: take the line out in the pull request that mends it. |

The code is in `packages/worker/test/simulate/`, because it has to run inside the Worker's own runtime: `pretend-cook.ts` (the cook), `house.ts` (ovens and probes), `checks-*.ts` (one function for each expectation) and `simulate.test.ts`.

```
npx vitest run --project worker packages/worker/test/simulate
```

## Adding to it

- **A meal**: a line in `meals.json` and its recipes in `recipes/`. `kind` decides which expectations are asked.
- **An expectation**: a line in `expectations.json` and a function of the same id in `checks.ts`. A test fails if either is missing.
- **A real recipe, on your own computer**: put a copy of the data repository's `recipes/` and `config/` in `tests/simulate/local/`, and a `meals.json` beside them shaped like the one here. They are cooked with the rest. The folder is ignored by git and must stay so: tests never read real data, and nothing here may be committed from it.

## How a recipe is written

A recipe can be valid and still leave the cook to guess. `packages/core/src/followable/` holds ten rules for that, such as a share of an ingredient given as an amount and an oven step that says its mode and temperature. Every recipe in `recipes/` passes them. To hold a folder of real recipes against them:

```
node tools/simulate/written.ts <folder that holds recipes/>
```
