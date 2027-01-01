# Story: the live cook, on the server

Build items 3, 6 (the pushed part), 7 and 8 of `slice-1.md`. Status: built, awaiting independent review. Contracts: `interfaces.md` sections 2 to 5 and 8, with an example of every request and answer in `tests/contracts/`.

## Acceptance criteria

- A device signs in with the household code, gets its own token, and can be listed and removed. Wrong codes are limited (N1).
- The invented example cook can be started, once at a time, and every signed-in screen sees each change on a live connection.
- A step can be marked, unmarked, and marked late from a device that had no signal (F6). Running late moves what has not started (F5).
- Alerts have stable ids. A probe reaching its target, and a step nobody confirms, are pushed to the phones (F7, F10).
- The kitchen speaker is asked only when no device has spoken, only at home, and never late (F10, F11). The request to the house is empty.
- Readings from the house are checked, limited and compared with what the step needs (F9). Nothing here can control an oven.
- A person's own voice assistant can read the cook and start a timer after they sign in. What it does is marked until a person confirms or undoes it.
- A block of prep can be started from the plan, before the meal or during it. On its own it is a cook that ends by itself, and its marks go back to the plan (D88).
- A probe's finish is forecast, and the rest of the meal is re-timed around it and around what people mark (F8). The state says how late the meal is and what no longer works.
- Food resting or kept warm is watched against the lowest temperature allowed, and a drop is shown with its reason (N5).

- A cook started from a plan of one dish is at its own pace (`pace: own`, D800): no step falls due, is late or is announced until somebody starts it with `POST /cooks/:id/steps/:stepId/start`, each step is timed by itself so that a mark moves nothing else, and `steps[]` is in the order the recipe is written in (`writtenOrder` in core), which never changes. The example cook, a meal of several dishes, prep done beforehand, and a cook begun before this change all keep to the clock. An added timer begins at once, and a new time for a timer nobody started starts it (D807). The only problem such a cook reports is food that relies on a searing somebody skipped. A step nobody started is left out of the timings learned about the ovens. A meal joined to prep already under way keeps the clock.

## Not in this story

- Saving the record of a finished cook. The connector's other tools are in `voice-tools.md`.
- The Home Assistant automation, which is not built in this repository.

## Not proven

Everything ran against stand-ins in Cloudflare's local runtime. Nothing has run on Cloudflare itself, on a real phone, through Apple, with the real house, or with Claude or ChatGPT. T2, T3, T5, T6, T7 and T10 do that.

## Needs Sam

The lowest temperature for food kept hot, in `config/food-safety.json`. Until it is set, a real cook has no such check and the state says so. The Cloudflare resources, the secrets and `PUBLIC_ORIGIN` in `pipeline.md`; then the device tests.
