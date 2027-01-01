# Story: ending a cook

Sam, 1 Jan 2027: "The end of the cook is not intuitive at all. There's too many button presses. It's not clear what's going on. I don't really understand why I have to make a decision. Surely it's just a case of I want to delete it, I want to save it, and if I want to edit it later, I can do so." Feature F57, decisions D730 to D737 in [`decisions/ending-a-cook.md`](../decisions/ending-a-cook.md).

Status: built. Tested with invented meals, in Chromium only. Not tried on a real phone or with a real cook.

## What it was

Eight taps and three decisions: "Finish the cook", "Finish now" under a warning, a page that only said the cook had finished, "Say how it went", a page of seven sections ending in three switches for what becomes public, "Publish this cook", "Publish it" under another warning, and "Done: back to Home". A meal left unpublished stayed on Home under "Carry on" and "Meals with no record yet", and was never among the meals cooked.

## Done when

1. "Finish the cook" asks one question, with "Save it", "Delete it" and "Not yet, keep cooking". Nothing is sent until one of the first two is pressed.
2. "Save it" ends the cook and opens the meal's page, which says "Saved" and offers "Done" before anything else.
3. A saved meal is under "Cooked recently" on Home at once, for anybody signed in, and opens the same page, where anything can be added or changed later.
4. Nothing is made public by ending a cook. Publishing is folded away at the foot of the meal's page and works as before.
5. "Delete it" ends the cook, takes it out of every list, marks nothing as cooked and leaves its plan as not cooked. It can no longer be opened, published or ended, and what was said or photographed in it counts for nothing. Home says "Cook deleted." with Undo.
6. Undo puts the cook back as a saved meal, exactly as if "Save it" had been pressed, and opens it.
7. A saved meal can be deleted later from its own page, unless it has a public record.
8. Home offers nothing about a meal that has ended except its place under "Cooked recently".
9. If deleting or saving fails, the cook is still on the screen and says so.

## Not in this story

- The meal's page keeps every part it had, each as one row to open (D738 to D740). To answer a gap, whoever is answering is still chosen under "Quick things", which is now another row to open first.
- The page "This cook has finished" is still what the Cook stage of a meal shows once it is over.
- A deleted cook is hidden, not removed from the store (D734).
- Last time's temperature curve and the learning of oven timings still read what they read before.

## Limits

- Deleting a cook that was saved first does not take back what it marked as cooked. "Change to not cooked yet" on the recipe does.
- Deleting prep alone leaves its ticks on the plan, because each went there as it was made. The card says so.
- Undo is offered once, on arriving at Home. After leaving Home there is no screen that puts a deleted cook back.
- Somebody not signed in sees only the meals with a public record.
