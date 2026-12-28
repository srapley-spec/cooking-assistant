# How a plan's timeline is built

**Proposed** (Claude, 28 Dec 2026), written after an independent review found the recipe format could not express a real meal and the timeline builder had no stated method. Not reviewed by Sam. This specifies `buildTimeline`, `findClashes` and `shift` in `packages/core/`. No worked output is included yet: the first pull request that implements this adds one as a fixture, computed by the code and checked by hand against the example recipes in `tests/fixtures/recipes/`.

## What a recipe gives the planner

See `schemas/recipe.schema.json`. The parts that matter here:

- **Steps**, each with a `kind`:
  - `action`: something a person does. Takes `activeMinutes` (default 5).
  - `fixed`: a timer of known length, `minutes`.
  - `probe`: ends when its probes reach target. `minutes` is only the planning estimate. With several probes, the step ends when the first reaches target, or when all have if the step's `allProbes` is true.
  - `hold`: resting or keeping warm. Lasts at least `minutes` and at most `maxMinutes`. This is the slack in a plan.
- **Order**: a step follows the previous step in its recipe unless `after` names others. `after` can name a step in a part as `part-id/step-id`.
- **Anchors**: `anchor.to` pins a step to `serve` (it must end `offsetMinutes` before serving), to `morning`, or to `day-before`. Unanchored steps are placed as late as their dependants allow.
- **Equipment and setting**: a named piece of equipment is busy for the whole step.
- **Repeats**: `repeat` runs a step and the steps listed in `with` several times in a row (batches).
- **Choices**: `when` limits a step or ingredient to an option. A choice with `split: true` can run several options at one meal, one per group of people.
- A range such as `{ "min": 15, "max": 20 }` is planned at its midpoint and shown with both ends.

## What a plan gives the planner

- The menu and which dishes are included.
- **A serve time per course**, not one eat-at time. (Christmas 2026 had a starter at 12:00 and a main at 15:50.)
- **People**: a number, and for each split choice, how many people per option. Names never appear in a plan.
- For each non-split choice, the option chosen.
- **Adaptations**: overrides of a recipe field for this meal, each with a path, a value and a reason.
- **Extra rows**: things on the day that belong to no recipe ("Starter", "Lay the table"), each with a time or an anchor.
- Kitchen: `home` (the private kitchen list) or `away` (the generic kitchen).

## Method

1. **Resolve.** For each included dish, expand its parts recursively into one set of steps, with ids prefixed by recipe id. Refuse a cycle. Apply the plan's adaptations. Drop steps and ingredients whose `when` does not match a chosen option; for a split choice keep the steps of every option that has at least one person.
2. **Scale.** Quantities scale by people divided by `serves`, except ingredients with `scales: false` or an `amount`. For a split choice, the quantity is divided between options by head count. Durations do not scale. A pull request that adds scaling of durations (a larger bird) needs a decision first.
3. **Expand repeats.** A repeated step and its `with` steps become `times` copies in sequence, labelled "Batch 1 of 4".
4. **Build the dependency graph** from order, `after` and part references. Refuse a cycle.
5. **Place backwards from each course's serve time.** Take steps in reverse dependency order. Each step ends at the earliest start among the steps that depend on it, or at its anchor. Its start is its end minus its duration (`activeMinutes` for actions, `minutes` for timers and probes, the minimum for holds).
6. **Resolve equipment.** Walk the placed steps latest first. If a step needs equipment that is busy, move it earlier until the equipment is free, and move everything it depends on with it. If the kitchen says a piece of equipment holds more than one thing at once, and the settings match, they may overlap. If two overlapping steps need different settings on one piece, that is a clash, not something to solve silently.
7. **Absorb the gaps in holds.** Moving a step earlier opens a gap before its dependant. If a hold sits between them, stretch the hold up to `maxMinutes`. Any gap left, and any hold stretched past its maximum, is reported as a clash with the reason.
8. **Check people.** Count overlapping `action` steps. More than the number of cooks in the plan (default 2) at once is reported as a warning, not moved.
9. **Morning and day-before steps** are listed first, unscheduled, as a prep list.
10. **Output** the steps in time order, each with start, end, kind, equipment, setting, the alert text, whether it was changed by an adaptation, and whether its time is an estimate (probe steps and anything after them until the next hold).

`findClashes` returns what steps 6 to 8 could not resolve. The planner never drops a step and never shortens a duration to make things fit.

## While cooking

- Marking a step done records the real time. Steps that depend on it are re-placed forwards from that time; steps already done never move.
- A probe step's end is replaced by the forecast once there are enough readings (the forecast method and how many readings it needs are to be decided from the recorded curves; a two-point straight line is known to be badly wrong early in a roast).
- **Running late** (`shift`) moves every step not yet started by the given minutes, and the serve time with them. Holds already under way stretch; if one would pass its maximum, say so.
- Slack is always taken from holds first. If the forecast shows a probe step finishing late and no hold can absorb it, the app says how many minutes behind the meal is and offers to shift.

## Rules for the cases the method above leaves open

Added after a second independent review traced the example recipes through the method and found these undefined.

- **A last step with no anchor** ends at its course's serve time.
- **A step whose `after` names a step that was dropped** (by `when`, or because its dish is not included) simply loses that dependency. Each option of a split choice is therefore written with its full duration and its own dependencies, never as "the other option plus more" (see `example-steamed-carrots`).
- **Options of a split choice end together**, so their starts are staggered: soft carrots go on seven minutes before crunchy ones.
- **Prep blocks.** A `day-before` or `morning` anchor applies to that step and to every following step in the same recipe, up to the next step that has its own anchor. Those steps form a prep block. A prep block is not placed on the clock by the planner. It is listed in order with durations, and the cook starts it with one tap; from then its steps have timers like any others. Batch baking in the morning works this way.
- **A hold with no `minutes`** has a minimum of zero. A hold with no `maxMinutes` has no upper limit and is never reported as over-stretched.
- **Step ids** in a resolved plan are `dish-id/part-id/step-id`, following the path by which the part was reached. A part used by two dishes appears twice with different ids. A part used twice by one dish is refused.
- **Repeats and people.** `repeat.times` does not change with the number of people. A batch recipe states its total yield in `serves` and its quantities for all batches. If more people are coming than it serves, the plan screen says so and the person changes the number of batches as an adaptation. Automatic batch counts are not in this version.
- **Equipment capacity.** The kitchen record gives each piece of equipment a `capacity`: how many steps it can hold at once (default 1), and for ovens a number of shelves. Steps on the same equipment may overlap only up to its capacity and only with the same setting. The generic "away" kitchen is one oven with two shelves, four hob rings, capacity 1 for everything else.
- **Probes.** The plan assigns physical probes 1 to 4 to probe placements in the order the steps start, and re-uses a probe once its step is done. A fifth probe needed at once is a clash. Whether every probe must reach target is the step's `allProbes`.
- **Durations of ranges** are planned at the midpoint.

Still needed before the timeline is coded (build item 9): schemas and invented fixtures for the kitchen, a menu with two courses, and a plan with two serve times; then one timeline worked by hand for that plan, which the first implementation must reproduce.

## Known limits

- One cook's attention is modelled only as a count of overlapping actions.
- Oven recovery time after a setting change is not modelled; put it in as a `fixed` heat step.
- A step that joins two recipes (two vegetables sharing one pan) is modelled by `after` across parts of one dish. Sharing across unrelated dishes is not supported; the shared step goes in one recipe and the other notes it.
