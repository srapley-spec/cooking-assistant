# Story: meals across days, and one shopping list for them

Sam, 29 Dec 2026: "We need a planning function as well. i.e. we're cooking x on saturday and y on sunday which should then link back to food being bought." (Spelling corrected.)

Status: built, not deployed. Sending to Reminders has not been tried on a real device.

## Done when

Server side:

- Meals on different days share one list. The same thing in the same unit is one line, which says how much each meal needs.
- The list can be for a run of days, everything from a day on, or one meal.
- Each line is still to buy, sent, or in the house, for each meal and for all of them together.
- Sending again adds only what has not been sent. A meal that has grown since adds the difference and says what was sent before.
- Moving a meal to another day keeps what was said about its food. Removing it keeps the food in the house for it as spare, if it has not been eaten yet, and nothing else.
- A meal that needs something spare is offered it, uses it only when somebody says so, and buys the rest. Saying it is not there after all makes it spare again.
- Where somebody eating cannot have something, spare food whose name says it has it is not offered. Anything nobody has checked says so, and takes a second tap once the packet has been read (D187).
- Everything on the list can be marked as bought at once.
- A meal that no longer works with its recipes says why, and the others are still listed.
- Each meal says how many of its things are in the house.

Screens:

- Meals can be seen by day, added from a menu or a single dish, moved to another day, and removed.
- The shopping list for one meal and the list for all of them show the same states.
- From any of these screens it is clear where you are, and any stage of any meal can be opened.
- A meal being cooked, or already cooked, stays on its day and cannot be moved or taken off.
- A week left open overnight, or opened again days later, starts on the day it is.
- The list beside the days on an iPad follows every meal added, moved or taken off. Until it has, nothing can be sent from it.
- Undo is offered for a meal just added or moved. It goes away once somebody else has changed the meal, or once food for an added meal has gone to Reminders.

## Not in this story

- Reading Reminders back. The app does not see what was ticked off there, so "in the house" is ticked in the app.
- Taking anything out of Reminders when a meal shrinks or is removed (D182).
- Having the assistant suggest meals for the week.
- Joining amounts in different units: 100 g of butter and 1 tbsp stay two lines.

## How the screens differ from the drawings

- Adding a meal does not ask how many people or when. It uses the usual ones and says so (D186).
- Taking a meal off takes two taps and has no Undo (D185).
- The same food in two units is two lines, one after the other, not one line with both amounts.
- A meal that no longer works with its recipes says why, but its food cannot be worked out, so it is left off the list.
- The row of stages does not mark Adjust as done, because the app does not record that a meal was looked at and left as it is.

The number of days and suggestions shown is in `packages/site/src/config/week.json`.

## Known limits

- Leaving out a dish, or cooking for fewer, does not make food spare. Only removing the whole meal does.
- A meal that no longer works with its recipes can be removed, but what was in the house for it cannot be worked out, so it is not kept as spare.
- A meal still to come with something in the house cannot be removed while its recipes cannot be read. It says so, and works again once they can.
- Whether a meal has been eaten is judged by its time, so a meal that was missed leaves nothing spare.
- If things reached Reminders but saying so here failed, the button that says it is there only while the screen stays open. After that they are offered as new again.
- A meal moved here leaves choices made for it under Choose, and not saved, out of date. Move says so first.
- The app knows no more of spare food than what the recipe called it, so plain food has to be checked too. What was checked is not stored, so it is asked again for the next meal.
- When somebody who cannot have something joins a meal after it took spare food, the shopping list does not warn again about that food.
- Ticking a line as in the house asks nothing about who is eating. Only what the app itself offers is checked.
