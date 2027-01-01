# Real assistant checks: the real model writes each kind of meal, within a cap

**Asked for**: Sam, 1 Jan 2027: get the real model to test what is produced for each kind of meal before a release, against clear tests. Asked only when the assistant's instructions change (chosen on a card, 1 Jan 2027), and "no more than $5 a month in tests".

**Status**: built, and proved with a stand-in model and a key that cannot work. It has never been run with a working key: that needs the steps under "What only Sam can do". Until then the workflow does nothing.

## What it does

Every other check uses a stand-in model, so none can notice the real model writing a recipe a cook cannot follow. This one asks the real model, through the app's own recipe-writing job, for one recipe for each of the five kinds of meal in `tests/simulate/meals.json` (the asks are in `tests/real-assistant/asks.json`). Each recipe that comes back is held to:

1. the app's own checks on a new recipe, which refuse it and ask the model once more;
2. the ten rules for how a recipe is written (`packages/core/src/followable/`);
3. a simulated cook of it as that kind of meal, against `tests/simulate/expectations.json`, allowing only what `known-failures.json` lists.

Anything wrong fails the run, with the sentences that say what.

## When it runs

`.github/workflows/real-assistant.yml`, on `main` only:

- after a merge that changes `packages/worker/assistant/prompts/**`, `packages/worker/assistant/recipe-format.ts`, `packages/worker/config/assistant.json` or `tests/real-assistant/**`;
- when somebody starts it by hand.

The pipeline's own merges start no `push` run, so a workflow's `paths` never see them. For those, the `after` job of `checks.yml` looks at the files the merge brought to `main` once its checks have passed, and starts this workflow if any is on that list. The list is written in both workflows: change them together. It reads the first 300 files of a merge, so a larger merge could be missed.

Never on a pull request, so a change to the instructions is judged after it merges, not before. That is the price of keeping the key where no pull request can read it. It does not hold up a merge or a deploy: a red run is a report.

## The cap

`tests/real-assistant/budget.json`: $5 a month, and $1.50 at most for one run. Both are hard stops, worked from what each call really used, never from an estimate in the run's favour.

- **Before a run starts** it adds up what every other run of the calendar month (UTC) cost, and refuses to start unless the month would stay within $5 with this run at its full $1.50. Runs started by hand count the same.
- **Each run leaves its cost** in the name of an artifact (`real-assistant-cost-0.4312`), which the next run reads from GitHub. A run that left none, because it was cancelled or broke, is counted at the full $1.50.
- **Before each call** the run's meter (`tools/real-assistant/budget.ts`) lets it through only if the run would stay under $1.50 with that call at its worst: a token for every character sent, and every token of answer it is allowed. The worst is held until the call says what it used. A call that fails keeps its worst.
- **Runs never overlap**, so two cannot both count the month as unspent. GitHub keeps only one run waiting, and an older one that waits is cancelled: it is then counted at $1.50 though it spent nothing.
- **"Re-run jobs" is refused.** It starts the same run again under the same id, where the month's count could not see what the earlier attempts spent. Such a run stops before asking anything and says to start a new one. Where a run has left several costs, they are added up, and a run that ended as skipped counts for whatever cost it left.
- **Stopped by the cap is red**, with "STOPPED BY THE CAP, which is not a pass" in the run's summary.

Prices are those in `packages/worker/config/assistant.json`. If the provider's prices change and that file does not, the count is wrong: the second layer below is for that.

**Second layer, at the provider.** The key is its own key in its own workspace with a monthly spend limit of $5, apart from the app's key. The provider's documentation says a workspace can have a monthly spend limit and a key can be scoped to one workspace. It does not say in as many words that requests are refused the moment the limit is reached, so the count above is the limit to rely on.

## Who can reach the key

`MODEL_API_KEY_CHECKS` is a secret of the `assistant-checks` environment, which only `main` may use. Everything here rests on that limit: without it, a changed workflow on any branch could read the key. So the environment is made and limited before the secret goes into it. The workflow has no pull request trigger, and the repository's check on workflows refuses one that reads a secret on a pull request. So code in a pull request, from a fork or a branch, cannot read the key, and a changed workflow cannot either until Sam has merged it. The key is handed to one step only, after the packages are installed, and is never printed.

## Done means

- `tools/real-assistant/budget.test.ts` and `ledger.test.ts`: the month, the ceiling, a run with no record, a run started again, a skipped run that had spent, the meter's refusals, a call with no numbers.
- `packages/worker/test/real-assistant/stand-in.test.ts`: the same asking and judging with a stand-in model: a recipe written as it should be passes, one that leaves the cook to guess is reported.
- `packages/worker/test/real-assistant/metered.test.ts`: a refused call is never made.
- Tried by hand with a key that cannot work: the job asked the meter first, the provider answered 401, and with a meter that refuses, nothing was sent.

## Not proven

- **A run with a working key.** What the real model writes, how long it takes, and what it costs are unknown. About $0.60 a run is an estimate from the size of the request (about 37,000 characters) and a recipe-sized answer. The first run's real cost is in its summary.
- **The month's count against GitHub itself.** Reading runs and artifacts is tested with invented answers, not against GitHub.
- **The pipeline starting it.** The step in `checks.yml` has not run: it is a workflow change.
- **The real model varies.** The same instructions can pass one day and fail the next. A failure is a reason to read what it wrote, not proof that a change broke it.

## What only Sam can do

1. In the Claude Console, create a workspace for the checks, set its monthly spend limit to $5 (Spend limits, Workspace limits), and create an API key in that workspace.
2. In this repository's settings, create the environment `assistant-checks` and restrict it to the `main` branch. Only then add the secret `MODEL_API_KEY_CHECKS` to it, with that key.
3. Merge this pull request (it adds a workflow and changes `checks.yml`).
4. Set the repository variable `REAL_ASSISTANT_ENABLED` to `true`, then start `real-assistant` by hand once from the Actions page.
