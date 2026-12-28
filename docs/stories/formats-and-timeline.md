# Story: recipe formats and the meal timeline

Build items 2 (the core part), 9 and 10 of `slice-1.md`, and the core functions that later items use. Status: built, awaiting independent review.

## Acceptance criteria

- Every stored shape has a schema, with valid and invalid invented examples (I12).
- A valid recipe passes. Each kind of invalid recipe is refused with a useful message (F1).
- Steps are worked back from each course's serve time. Adaptations override the recipe without changing it, and changed steps are marked (F3).
- Two steps needing one oven, and two settings on one oven, are flagged. The generic kitchen works, and unlisted equipment is flagged (F4).
- A shift moves every later step and nothing already marked: twice, backwards, and from the last step (F5).
- One plan with two serve times is worked by hand, and the code reproduces it.
- No adaptation can set a target below a safe minimum (N5, in part: proposals are not built).

## Added in the second pull request

- What uses a recipe, searching and filtering, and what to suggest for the time of year (F19, in part).
- One shopping list for a plan, adding up what several dishes need (F13, in part).
- A probe's finish is forecast from its readings, and tested on the four recorded curves (F8, in part). Food kept hot that drops below the line is reported (N5, in part).
- When a step ends at a different time from the plan, the rest is re-timed around it.
- Day-before and morning prep is split into blocks, and starting one gives its steps times (third pull request).

## Not in this story

- Recipe pages, which the site builds.
- The button and the server route that start a prep block. The calculation, `startPrep`, is here.
- Scaling durations with quantity, and working out the number of batches.
- The values in `config/food-safety.json`.

## Needs Sam

To confirm the food-safety values before first use. Nothing else.
