# Story: prep in every recipe

Sam, 31 Dec 2026: "the prep needs to be in there, but you need to have prep, but you also need to have groupings of activities, whether they're in prep or cooking mode, for example, the rice". Feature F53, decisions D590 to D594. How it is worked out is in `../timeline.md`.

Status: built, and tested with invented recipes. The saved recipes are changed in the data repository.

## Done when

1. Chopping, soaking and the like are steps with a length, so the plan allows time for them.
2. Prep that keeps says so, on the recipe and on the plan, and one choice on the plan moves all of it to the day before, or that morning, and back.
3. What has to be done early is on the list for that day, whatever is chosen.
4. The prep list is grouped by job, like the cooking steps.
5. A meal that uses meat, fish or a stew from the freezer says to move it to the fridge the day before.
6. A recipe that Claude writes, reads or is asked to change follows these rules.

## Known limits

- No real model has written a recipe under the new instructions yet.
- Prep left undone from the day before or the morning is on the plan, not in the live cook, as before.
- Nothing reminds anybody the day before.
- How long prep takes is an estimate until somebody times it.
- Something that needs more than a day to defrost says how many days before, but is still listed under the day before.
