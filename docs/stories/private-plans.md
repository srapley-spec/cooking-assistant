# Story: private plans, shopping and people (server side)

The Worker's part of build items 12, 15 and 17 of `slice-1.md`. Status: built, awaiting independent review. Tested against the local Workers runtime and a fake GitHub only.

## Acceptance criteria

- Plans, the household and changes to the kitchen list are stored by the Worker, never committed, and answer only to a signed-in device (N3, I2).
- A plan that names a missing recipe or menu, holds a name, or lowers a safe temperature is refused with the reason (F3, N5).
- Two people saving the same thing cannot overwrite each other unseen.
- Counts per option come from who is coming. Someone with no preference, and someone in two groups that disagree, are counted and reported (F16).
- A need is flagged on every plan's timeline and there is no way to turn it off (F16). A recipe that does not say what it contains is flagged too.
- The timeline uses the home kitchen for a home meal and the generic one otherwise (F4, F11).
- One merged shopping list per plan. What someone already has stays said when the plan is rebuilt (F13).
- A cook starts from a stored plan at its planned times, in the kitchen it is really cooked in, and its record keeps the version of every recipe used (F4, F11).
- Steps for the day before or that morning can be marked done or skipped on the plan, and the marks survive a change to the plan (F6).

## Not in this story

- The screens, and sending the list to Reminders.
- Refusing a proposal that breaks a need, which belongs to the assistant's story.

## Known limits

- Steps for the day before or that morning are not shown in the live cook or announced, because they have no times. The cook's history keeps them as they were marked when it started; a mark made on the plan after that does not reach it.
- Needs match on words, also inside longer ones: "nuts" finds "walnuts" and "peanuts". It does not find "almonds", because nothing in the word says so, so `contains` must give the general allergen as well as the food. A word of three letters is found only at the end of a longer one: "egg" is not found in "eggnog". The match on ingredient names is only a backstop.
- For what a recipe declares, the last word decides the kind: "tree nuts" and "walnuts" each flag the other. So each entry of a need must be one thing, and a list such as "nuts, celery" is refused.
- Matching errs towards a false alarm: "nuts" also flags "doughnuts" and "coconut", and someone who avoids shellfish is warned about a recipe that only says "fish".
- Somebody who lives here, does not sign in and has no heart is taken for a visitor until People says they usually eat here. Taking away somebody's heart does the same.
- A dish put on a day from Week or from its recipe is saved with a number of people and nobody picked. Its needs are checked for whoever lives here, and the plan names anybody whose need was not counted. A meal whose last name was unpicked is treated the same.
- Changing the household does not change plans already counted. Say who is coming again to recount.

## Needs Sam

Confirmation that preferences and needs are private (spec section 14). It is built that way.
