# How a plan's timeline is built

**Proposed** (Claude, 28 Dec 2026). Not reviewed by Sam. This specifies `buildTimeline`, `findClashes` and `shift`, built in `packages/core/src/timeline/`. The worked example is at the end.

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
2. **Scale.** Quantities scale by the people having the recipe divided by `serves`, except ingredients with `scales: false` or an `amount`. A recipe with fixed amounts (`fixedAmounts`, or a tin that shapes the food when the recipe does not say) keeps its amounts as written, and the plan says how many it is for. What a person said comes before both: with `amounts` in the plan, a dish is made for the people eating, or as much as their amount of one ingredient makes, and its parts grow or shrink with it. Eggs are always a whole number, the nearest and never none. For a split choice, the people having it are the ones counted, and the quantity is divided between options by head count. A part is made for as many as the dish it is in is made for. Durations do not scale. A pull request that adds scaling of durations (a larger bird) needs a decision first.
3. **Expand repeats.** A repeated step and its `with` steps become `times` copies in sequence, labelled "Batch 1 of 4".
4. **Build the dependency graph** from order, `after` and part references. Refuse a cycle.
5. **Place backwards from each course's serve time.** Take steps in reverse dependency order. Each step ends at the earliest start among the steps that depend on it, or at its anchor. Its start is its end minus its duration (`activeMinutes` for actions, `minutes` for timers and probes, `minutes` for holds, at the midpoint if it is a range).
6. **Resolve equipment.** Walk the placed steps latest first. If a step needs equipment that is busy, move it earlier until the equipment is free, and move everything it depends on with it. If the kitchen says a piece of equipment holds more than one thing at once, and the settings match, they may overlap. If two overlapping steps need different settings on one piece, that is a clash, not something to solve silently.
7. **Absorb the gaps in holds.** Moving a step earlier opens a gap before its dependant. If a hold sits between them, stretch the hold up to `maxMinutes`. Any gap left, and any hold stretched past its maximum, is reported as a clash with the reason.
8. **Book the people cooking.** A step done by hand (`action`) takes one of the cooks in the plan (default 2) for as long as it lasts. As each step is placed, it is moved earlier until somebody is free, in the same way as for equipment that is busy, and a gap it opens is closed only where somebody is still free. A row with a time of its own (`at`) is placed first and never moved, and the others go round it. A step anchored to serving can be moved: two of them with one cook end one after the other, and the earlier one is reported as a gap. Where rows with times of their own still leave more to do at once than there are cooks, that is reported as a warning (D856). In a cook under way, a step that ends on time or late closes no gap the plan left; one that ends early still can, without regard to who is free (D857).
9. **Morning and day-before steps** are listed first, unscheduled, as a prep list.
10. **Output** the steps in time order, each with start, end, kind, equipment, setting, the alert text, whether it was changed by an adaptation, and whether its time is an estimate (probe steps and anything after them, up to and including the next hold, which starts when the probe says).

`findClashes` returns what steps 6 to 8 could not resolve. The planner never drops a step and never shortens a duration to make things fit.

## Jobs

The screens list steps job by job (`jobsOf`, D560 to D563, Proposed), so that rinsing the rice and covering it are not split by something else that starts in the same minute.

- A job is a run of `action` steps where each waits for the one before and starts within five minutes of its end, up to the timer, probe or hold that the last one sets going. That timer leaves the cook free, so it ends the job.
- All of a job is about one thing: one recipe and, where the recipe has several, one `topic`. A topic is an ingredient `group` that some timer, probe or hold uses by itself, and a recipe with fewer than two has none. A step that names no ingredients takes the topic of what waits for it, if that is all one.
- Jobs are listed by their soonest step. Jobs next to each other about the same thing are shown as one.
- Nothing is listed before a step it waits for.
- In a live cook, a step marked early or late keeps its job: what follows straight on, and which of two steps that start together is first, is judged by when it was to start and end (`marked.was`).
- The prep list has no times, so there the blocks about one thing are put together under one heading (D592). Blocks with nothing to time have no button to start timers.
- No step changes its time. `inTimeOrder` lists by the clock and uses jobs only to settle steps that start together.

## While cooking

- Marking a step done records the real time, and `endStepAt` re-times the rest. Late, the steps waiting for it start later, and holds give up their spare time first. Early, they start sooner only as far as a hold further on can stretch. A marked step never moves. In a live cook, a step that has not ended waits only for when the steps before it really ended, so time lost to one late step is won back if the next is cut short. A probe step under way counts as ending when its probe says, so marking something else done does not hold up what waits for it.
- A probe step's end is replaced by the forecast in the same way, once there is one. The method, and how it did on the recorded curves, is in `docs/forecast.md`.
- Nothing re-timed is stored. `cookTimes` works the times out from the plan, the marks in the order they happened, and the readings, so taking back a mark puts everything back.
- A probe step under way has not ended, so once its expected end has passed it is always a minute away.
- What waited for a skipped step waits for what came before it.
- A timer someone gives a new time keeps it, and what waits for it moves.
- **Running late** (`shift`) moves every step not yet started by the given minutes, and the serve time with them. Holds already under way stretch; if one would pass its maximum, say so.
- Slack is always taken from holds first. If the forecast shows a probe step finishing late and no hold can absorb it, the app says how many minutes behind the meal is and offers to shift.
- **Ready early** (`spareMinutes`, D494). Once a probe step has reached its target, or its forecast has high confidence, the app works out how much sooner everything still to start could start: nothing before now, nothing before what it waits for has ended, and each rest kept to its planned length. That is only the most it could be, so the Worker then tries it on a copy of the cook (`soonerMinutes`), 5 minutes less each time, until nothing is late, newly broken, started in the past or rested for less than planned. From 10 minutes, and up to an hour, it offers to move the meal by that much. It never moves it by itself.

## Rules for the cases the method above leaves open

Added after a second independent review traced the example recipes through the method and found these undefined.

- **A last step with no anchor** ends at its course's serve time.
- **A step whose `after` names a step that was dropped** (by `when`, or because its dish is not included) simply loses that dependency. Each option of a split choice is therefore written with its full duration and its own dependencies, never as "the other option plus more" (see `example-steamed-carrots`).
- **Options of a split choice end together**, so their starts are staggered: soft carrots go on seven minutes before crunchy ones.
- **Prep blocks.** A `day-before` or `morning` anchor applies to that step and to every following step in the same recipe, up to the next step that has its own anchor. Those steps form a prep block. A prep block is not placed on the clock by the planner. It is listed in order with durations, and the cook starts it with one tap; from then its steps have timers like any others. Batch baking in the morning works this way. `prepBlocks` splits the list into blocks, and `startPrep` gives one its times, forwards from when it was started. Each step starts as soon as what it waits for is done and its equipment is free. Nothing else in the meal moves. A step already marked is left out, and what waited for it waits for what that step waited for.
- **Only one step early.** With `only`, the anchor applies to that step alone, so that a recipe can soak beans the day before and cook them on the day (D591).
- **Getting ahead** (D590). `ahead` on a step is the earliest it can be done, by choice. Unless the plan has `ahead` too, it is timed with the rest. When the plan does, the step joins the prep list at the later of the two times, and never earlier than what it waits for. If it waits for something that stays with the cooking, it stays as well. A step with an anchor, and one that sears or ends at a probe, cannot have `ahead`. `timeline.canGetAhead` says which times would move anything.
- **Defrosting** (D593). For each thing a meal keeps in the freezer (`defrostRows`), the Worker adds a row for the day before, unless its kind cooks from frozen. Over 2 kg it says how many days before, at 12 hours a kilo. It is worked out each time, never saved in the plan, and never in the public record.
- **A hold with no `minutes`** has a minimum of zero. A hold with no `maxMinutes` has no upper limit and is never reported as over-stretched.
- **Step ids** in a resolved plan are `dish-id/part-id/step-id`, following the path by which the part was reached. A part used by two dishes appears twice with different ids. A part used twice by one dish is refused.
- **Repeats and people.** `repeat.times` does not change with the number of people. A batch recipe states its total yield in `serves` and its quantities for all batches. If more people are coming than it serves, the plan screen says so and the person changes the number of batches as an adaptation. Automatic batch counts are not in this version.
- **Equipment capacity.** The kitchen record gives each piece of equipment a `capacity`: how many steps it can hold at once (default 1), and for ovens a number of shelves. Steps on the same equipment may overlap only up to its capacity and only with the same setting. The generic "away" kitchen is one oven with two shelves, four hob rings, capacity 1 for everything else.
- **Probes.** The plan assigns physical probes 1 to 4 to probe placements in the order the steps start, and re-uses a probe once its step is done. A fifth probe needed at once is a clash. Whether every probe must reach target is the step's `allProbes`.
- **Durations of ranges** are planned at the midpoint.

## Settled while building

These fill gaps found when the method was coded.

- **An implicit "previous step"** that was left out by `when` is replaced by the one before it. Only a step named in `after` is simply dropped.
- **Options finish together** because whatever waits for the last step of one option waits for the last step of each, unless that step itself comes later.
- **What a prep step waits for** is prep too, and no later. If that step is pinned to serving, the plan is refused.
- **Step 6 and step 7 happen together.** Steps are placed latest first. When a busy piece of equipment moves one earlier, the steps between it and the next hold move with it and the hold stretches, up to its maximum. A hold is never planned past its maximum: what is left over is a gap. If something else needs the hold's equipment for part of the time, it stretches as far as it can.
- **Equipment that has room but the wrong setting** does not move the step. Both stay and it is a clash. A full piece of equipment moves the step whatever its setting.
- **A step pinned to a time can have a gap after it too**, and it is reported. A wait that is meant is written as a hold.
- **A gap after an `action` is a warning**, because a chopped carrot can wait. After a timer, probe or hold it is a clash.
- **Batch recipes do not scale by people.** Quantities follow the number of batches. If the plan changes 4 batches to 5, quantities are five quarters of what is written.
- **A choice the plan does not make** uses the recipe's first option, and a notice says so.
- **A part used by two parts of one dish** appears twice, under each path. Only the same part listed twice in one recipe is refused.
- **A dish appears once in a meal**, in one course.
- **Batches** get ids ending `.1`, `.2`. An extra row's id starts with `extra/`.
- **An adaptation's path** names items by id, for example `steps/roast/probes/0/target`. `null` removes an item, and an object with a new id adds one. An adapted recipe is validated again. An adaptation cannot lower a safe minimum, set a target below it, change the food, or remove the probe or the step that carries it. Nor can it go round one: no probe can be added to a step that ends at the first probe to finish, and a check cannot be taken out of the batches it was written in.
- **What nobody is having** is left out, with its parts, and a notice says so. That is a split choice whose options are all counted as 0.
- **Notices** also say when a plan's change lets a step go ahead of a temperature check it used to wait for, and when no step waits for a part, which then ends at serving.
- **A plan's `date`** is the day of its first course.

## What `findClashes` reports

| Kind | Severity | Means |
|---|---|---|
| `equipment-full` | clash | More steps at once than the equipment holds. Only after a shift |
| `equipment-setting` | clash | Steps sharing equipment need different settings |
| `equipment-mode` | clash | The equipment has no such setting |
| `equipment-unknown` | warning | Not in the kitchen list; one is assumed. Not reported for the generic kitchen |
| `gap` | clash, or warning after an action | It finishes before it is needed and no hold can cover the wait |
| `out-of-order` | clash | A step starts before one it waits for has finished. Only after a shift |
| `late` | clash | A step finishes after it is due. Only after a shift |
| `hold-too-long`, `hold-too-short` | clash | Outside the hold's limits. Only after a shift |
| `no-probe-free` | clash | Every probe is in use |
| `probe-shared` | clash | One probe is needed in two places at once. Only after a shift |
| `too-many-hands` | warning | More actions at once than people cooking |
| `already-passed` | clash | Given the time now, a step should already have started |
| `not-seared` | clash | Only in a running cook: the step that sears a food was skipped, and a later step relies on it. Known gap: searing done in a prep cook of its own is not in the main cook, so skipping it gives no warning |

## The worked example

`tests/fixtures/plans/example-lunch-plan.json`: soup at 12:30, then a roast, steamed vegetables and batch puddings at 13:30, for 6. Each time was worked by hand from the method above, with its reason, in `tests/fixtures/core/example-lunch-timeline.json`, and the code must reproduce it. In short:

| Step | Start | End | Why |
|---|---|---|---|
| Carve | 13:15 | 13:25 | 10 min, pinned 5 min before serving |
| Rest | 12:45 | 13:15 | its minimum, 30 min |
| Crisp | 12:30 | 12:45 | 15 min at this meal, not the recipe's 10 |
| Roast | 10:35 | 12:30 | 100 to 130 min, planned at 115 |
| Heat the oven | 10:20 | 10:35 | 15 min |
| Prepare the bird | 10:05 | 10:20 | 15 min |
| Soft carrots | 13:11 | 13:28 | 17 min, ending with the crunchy ones |
| Crunchy carrots | 13:18 | 13:28 | 10 min, until the vegetables are served |

In the generic kitchen the steamer holds one thing, so the soft carrots move to 13:01 and `findClashes` reports that they finish 10 minutes early.

## Known limits

- One cook's attention is modelled only as a count of overlapping actions.
- Oven recovery time after a setting change is not modelled; put it in as a `fixed` heat step.
- A step that joins two recipes (two vegetables sharing one pan) is modelled by `after` across parts of one dish. Sharing across unrelated dishes is not supported; the shared step goes in one recipe and the other notes it.
