# Decisions: amounts in the steps

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D570 | Every step of a plan and of a cook says how much of each thing it uses, without being opened, scaled to the people having it. | Sam, 31 Dec 2026, while cooking: a step that names the ingredients and not the quantity "is not helpful". | Asked for by Sam | Nothing |
| D571 | In a list, an amount is said at the first step that takes it, and not again at later steps of that dish that take the same amount. Opening a step still lists everything it uses. Once a timer in the cook has begun, its row says how it ends, and the amounts stay as "Started with". | One joint can be used by eight steps. The cost: a later step does not repeat an amount that was measured out earlier. | Proposed by Claude | Nothing |
| D572 | Core works the amounts out with the timeline, and a cook keeps them from when it starts. The screens only put them into words. | One answer for the plan, the cook, a device with no signal and a voice assistant. The cost: a cook already running when this arrived shows none. | Proposed by Claude | The plan screen working them out for itself |
| D573 | A row says the temperature and mode beside the oven. A note about the setting stays in the details. | Sam, 31 Dec 2026: "The oven temperature don’t appear in the app". This is the setting the recipe asks for, not a live reading. | Asked for by Sam; what the row leaves out is proposed by Claude | Nothing |

Known limits:

- A recipe says which steps use a thing, and not how much of it each takes. Where several steps share one, every place that gives the amount says it is the total: "24 tsp dripping, for all 4 batches" or "50g butter, in all". The words of the step or its details have to say how it is divided.
- An amount written inside the words of a step, such as "carve about 150 g", is not scaled. Only the ingredient list is.
