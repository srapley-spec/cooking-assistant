# Decisions: what is made whole

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D790 | A recipe made in one piece, such as a cake, a loaf or a tray bake, keeps its amounts as written however many are eating. It says so with `madeWhole`. The plan says how many the amounts are for, or that they are too few. | A cake for 10 was scaled to 2 during a real bake: a fifth of the mixture, in the same tin for the same time. The cost: making two cakes, or a smaller one, is the person's own change to the recipe. | Proposed by Claude | The rule in `../timeline.md` that every quantity follows the head count |
| D791 | When a recipe does not say, a step that names a tin that shapes the food, such as a cake tin, means it is made whole. The words are data, in `packages/core/src/data/whole-words.json`. | Recipes saved before this say nothing, and an assistant can forget. Full amounts are the safer mistake. The cost: a tin that is not listed is missed until the recipe says so. | Proposed by Claude | Nothing |
| D792 | Eggs are always a whole number: the nearest, and never none. Nothing else is changed to suit. | Nobody can use 0.6 of an egg. The nearest is the smallest change to the mixture. The cost: a batter for fewer people can be a little richer than written. | Proposed by Claude | Nothing |

Known limit: a cook keeps its amounts from when it starts (D572), so one already running when this arrives still shows the old ones.
