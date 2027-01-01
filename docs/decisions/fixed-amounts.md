# Decisions: amounts that stay as written

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D790 | A recipe made in one piece, such as a cake, a loaf or a tray bake, keeps its amounts as written however many are eating. So does one written to use an amount somebody gave, such as 5 bananas. It says so with `fixedAmounts`. The plan says how many the amounts are for, or that they are too few. | A cake asked for with 5 bananas was scaled to the 2 eating during a real bake: a fifth of the mixture, in the same tin for the same time. Sam, 1 Jan 2027: the recipe asked for was not what the cook showed. The cost: making two cakes, or a smaller one, is the person's own change to the recipe. | Problem reported by Sam; rule proposed by Claude | The rule in `../timeline.md` that every quantity follows the head count |
| D791 | When a recipe does not say, a step that names a tin that shapes the food, such as a cake tin, means its amounts are fixed. The words are data, in `packages/core/src/data/whole-words.json`. | Recipes saved before this say nothing, and an assistant can forget. Full amounts are the safer mistake. The cost: a tin that is not listed is missed until the recipe says so. | Proposed by Claude | Nothing |
| D793 | A part is made for as many as the dish it is in is made for, and not for the number eating. A dish with a part shaped by a tin has fixed amounts too, unless it says otherwise. | A whole cake needs all of its icing, and a whole pastry case all of its filling. It holds for a dish made in batches as well. | Proposed by Claude | Nothing |
| D792 | Eggs are always a whole number: the nearest, and never none. Nothing else is changed to suit. | Nobody can use 0.6 of an egg. The nearest is the smallest change to the mixture. The cost: a batter for fewer people can be a little richer than written. | Proposed by Claude | Nothing |

Known limits:

- A cook keeps its amounts from when it starts (D572), so one already running when this arrives still shows the old ones.
- Whether an assistant really sets `fixedAmounts` when somebody names an amount has not been tried with the real model.
- A dish with a small part baked in a tin is fixed as a whole. A main course for 4 with such a part stays at food for 4 when 12 are eating, with a notice, until the dish says `"fixedAmounts": false`.
