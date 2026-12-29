# Story: menu, plan, shopping, people and kitchen screens

Items 12, 15 and 17 of [the build](slice-1.md). Status: built, not deployed.

## Done when

- A menu can be read by anyone. Planning it asks for a sign-in and keeps what was already chosen.
- A dish can be left out. A course with no dishes goes from the plan.
- Naming who is coming counts the heads and shares out the choices people differ on, and says who is not known (F16).
- The plan is one timeline (F3). What people cannot have comes first, then what does not work, then what is worth knowing (F4).
- Every step opens to what it needs and how to do it (F6). Running late moves the meal (F5).
- Adjust and shop can each be skipped, and any step opened from any other.
- What is in the house is ticked and stays ticked when the plan changes (D184). The rest goes to Reminders one item each, or is shown as text where there are no Reminders (F13).
- People and equipment are saved as each change is made. A save over somebody else's newer change is refused, and says so.
- The same things can be done on a phone and an iPad (F20). On an iPad the list is on the left and what is open is on the right.

## Not in this story

- Adjusting with the assistant, the cook itself, and hearts: other stories.
- Starting a cook from a saved plan needs the Worker to read that plan. Until it does, the Worker answers that there is no such plan.
- Adding to Reminders on a real device: physical test T4.

## Choices made here, pending Sam

- One time to eat for each course, picked with the device's own clock, in place of the prototype's five-minute buttons.
- Steps for the day before and that morning are marked done or skipped on the plan. Timed steps are marked in the cook (D120).
- While the meal is being cooked, and after, the plan shows how far each step has got, leads back to the cook, and no longer offers to start it or move it. A cook finished by mistake cannot be started again from its plan: plan the meal again from its menu.
- Choices not saved are kept while other stages are looked at (D177).
- Steps that belong together before the day can be started with timers in one tap, and the plan then leads to the cook until they are all marked (D123).
- Shopping is grouped by whether it is still to buy, on the list or in the house, and each line names its dishes ([meals across days](meals-across-days.md)).
- Equipment is one list with no headings, because the kitchen format has no groups.
- Kitchen offers the equipment recipes ask for that is not listed, so that names match.
- Removing a person or a piece of equipment takes a second press. Removing a need or a preference takes one.

Usual times and limits are in `packages/site/src/config/meal.json`, `equipment-limits.json` and `shopping.json`.

## Privacy

The people, their needs and the kitchen list come only from the Worker after sign-in. Nothing about them is in the built site. Every example is invented.
