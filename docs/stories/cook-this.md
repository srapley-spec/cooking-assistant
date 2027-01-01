# Story: from a recipe to cooking it

Sam, 30 Dec 2026, said "Build them" to four recommendations of a review. This is the fourth: "Cook this" on every recipe, to cook it now or put it on a day, without going to Week and finding the recipe again. Feature F39, decisions D460 to D463.

Status: built. Tested with invented recipes in Chromium at phone and iPad size. Not tried on a real phone.

## Done when

1. Every recipe has "Cook this", straight under its name and whether it has been cooked: on its own page, beside the list, and as a card.
2. It opens in place, asks how much to make (`../decisions/how-much-to-make.md`) and offers "Cook it now", or any of the next seven days.
3. "Cook it now" puts the dish on today, timed so that its first step is a few minutes away, and shows its steps. **Nothing starts** until somebody presses "Start the cook" there.
4. Asking again on the same day uses the meal already on today and times it from now, rather than adding a second, with the amounts asked for this time. If that meal is being cooked, it opens the cook and changes nothing. That holds for a dish ready after midnight too, although Week shows it on the day it is eaten.
5. A day puts the dish on that day for the usual number of people at the usual time, says so, shows the day as chosen so that a second tap adds nothing, and offers Undo, "Choose who and when" and the week.
6. If it cannot be saved it says so, stays on the recipe, and leaves nothing half made on today.
7. Somebody not signed in is not offered it.

## Known limits

- Something a dish needs done the day before, or that morning, is not timed, so for a dish cooked now it is still to do. The steps list it first, before the cook is started.
- "Today" uses the usual time, as in Week, even when that has passed. "Cook it now" is the way to cook late in the day.
- While something else is being cooked, "Cook it now" still puts the dish on today. The next screen says it can start when the other has finished.
- A meal of several dishes is still made from a menu or in Week.
- "Skip shopping: start the cook" on the plan still starts a cook with one tap. The review found that too; it is not part of this story.
