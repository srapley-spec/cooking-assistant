# Agents working on this repository

Read these before changing anything, in this order:

1. `docs/README.md`: what every document is.
2. `docs/development-rules.md`: the rules. They apply to every agent and person.
3. `docs/spec.md`: what to build. It is the current design. `docs/design-history.md` is background; do not build from it.
4. `docs/interfaces.md` and `docs/test-plan.md` before writing code.
5. The story you are building, under `docs/stories/`.

## What this repository is

A recipe and cooking app for two people: a static site with all the screens, a Cloudflare Worker, and a thin Swift app for iPhone and iPad that frames the site and adds notifications, speech and Reminders. Status: the workspace, the checks and the pipeline work, and every merge to `main` is deployed once its checks pass; the app itself is being built in the order in `docs/stories/slice-1.md`.

## Hard rules for this repository

- **It is public.** Never commit any make or model of equipment, a plan for a future meal, a cook in progress, any person's preferences or dietary needs, a child's name, photos of people, anything about the household's routines, network or security, or any secret. Check every file you add against this list before pushing. The kitchen equipment list, its settings and how it cooks are here on Sam's instruction, in `packages/worker/config/home-kitchen.json`, without makes and models (D506): keep it there.
- **Control no appliance but the two ovens, and those only when a person presses the button that says what will be sent** (Sam, 1 Jan 2027, D720): never by itself, never from a step beginning, never from an AI. **Never call into Home Assistant**, other than the one empty webhook request described in `docs/interfaces.md`: it comes for orders. Never try an order on a real oven without Sam's go-ahead. Home Assistant automations are not built here.
- **Nothing from an AI is saved without a person confirming it** (the exceptions, for spoken requests during a live cook, for whose picture is whose, and for a photo of the food and ending a cook, are in spec section 2, rule 5).
- **The Swift frame holds no screens and no recipe logic.** If the web screens can do it, they do.
- **Never register or use a self-hosted runner.** GitHub's hosted runners only.
- **Split by job, reuse, no hard-coded specifics** (spec section 2, rule 9).
- **Tests never read real data** (`recipes/`, `menus/`, `cooks/`, `photos/`) and never touch a real device, list or paid service. One exception, Sam's (D870, D871): the `real-assistant` workflow asks the real model, on `main` only, and never spends more than $5 a month (`docs/stories/real-assistant-checks.md`). It is not one of the checks.
- A statement in the spec marked **Proposed** may be wrong. If you find it is, say so in the pull request and record the change in `docs/decisions/`. A statement marked **Decided** is Sam's and is changed only by him.

## Working here

- Branches: `claude/<short-name>` (or `codex/<short-name>`), one small change each, through a pull request. Never push to `main`.
- Workflow files, and the scripts in `tools/merge/` and `tools/deploy/` that decide what merges and deploys, are merged by Sam only.
- **Checks:** Node as in `.nvmrc`, `npm ci`, then `npm run check:changed` before every push. `tools/README.md` explains them. Set `BROWSERS=chromium` where WebKit is not installed, and say so in the pull request.
- **Every change to code needs an independent review** recorded as `9.1 PASS <full head commit>`. A new commit needs a new one.
- **The pipeline merges and deploys.** Aim a pull request at `main` once everything beneath it is there. It merges by itself when its checks pass and it has its `9.1 PASS`. Never merge by hand. What is proven is under "Done means" in `docs/stories/pipeline.md`. If `main` is red, mend that first, with `Mends main: <what>` in the description.
- **The iPhone app reaches phones only through a TestFlight build**, which an agent may start (D314; "Releasing the app" in `docs/stories/pipeline.md`).
- What merging to `main` deploys: the Worker, which also serves the site. Recipes and other data live in a separate data repository, not here.
- Every pull request that changes behaviour updates the docs it affects, adds its own file to `docs/release-notes/` or says `Release note: none — <reason>`, and names its prototype screen with `Board: <file>` if it builds one.
- What is exempt from review: `docs/review-paths.json`. Everything else is not.
- Secrets are entered by Sam. Record every secret by name in `docs/secrets-and-keys.md` in the same pull request that starts using it.

## Things only Sam can do

Enter any credential; create the Cloudflare account resources and the model API key; merge workflow changes; install the Home Assistant automation; run the device tests in `docs/physical-tests.md`; decide anything marked as his in `docs/decisions.md` or `docs/decisions/`.

## Questions already answered

Do not ask Sam again for: what the starter and other Christmas puddings were, or the open details of the trifle. Laura will supply them; they stay recorded as gaps until then.
