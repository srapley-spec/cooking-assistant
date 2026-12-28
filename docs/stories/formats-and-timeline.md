# Story: recipe formats and the meal timeline

Build items 2 (the core part), 9 and 10 of `slice-1.md`. Status: built, awaiting independent review.

## Acceptance criteria

- Every stored shape has a schema, with valid and invalid invented examples (I12).
- A valid recipe passes. Each kind of invalid recipe is refused with a useful message (F1).
- Steps are worked back from each course's serve time. Adaptations override the recipe without changing it, and changed steps are marked (F3).
- Two steps needing one oven, and two settings on one oven, are flagged. The generic kitchen works, and unlisted equipment is flagged (F4).
- A shift moves every later step and nothing already marked: twice, backwards, and from the last step (F5).
- One plan with two serve times is worked by hand, and the code reproduces it.
- No adaptation can set a target below a safe minimum (N5, in part: proposals are not built).

## Not in this story

- Recipe pages, which the site builds.
- Re-timing steps from a real finish time or a probe forecast, and starting a prep block. `shift` is the only change to a running timeline so far.
- Scaling durations with quantity, and working out the number of batches.
- The values in `config/food-safety.json`.

## Needs Sam

To confirm the food-safety values before first use. Nothing else.
