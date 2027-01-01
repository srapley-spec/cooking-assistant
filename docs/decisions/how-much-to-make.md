# Decisions: how much to make

Sam, 1 Jan 2027: the app "should always ask if it wants to adjust the ingredients for the number of people or to base the recipe on the key ingredient - eg the bananas."

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D860 | Before a saved recipe is cooked, the app asks how much it should make: for the people eating, or from what there is of one ingredient. The rest of the dish follows either way, its parts too. | The app decided by itself, and made a fifth of a banana bread. | Decided by Sam, 1 Jan 2027 | The app deciding by itself, in D790 |
| D861 | The likely answer is picked already, and every amount it comes to is shown: the amounts that would be used anyway for a cake and anything else made to a size (as written, or for as many batches as this meal has), and the people eating for the rest. It is asked once. The answer is kept with the meal as `amounts`, and can be changed until the cook starts. An amount is kept with its unit, and if the recipe measures that ingredient in another unit by then, it is asked again. The button that starts the cook waits for it. | A question nobody has to think about costs one look. Keeping it with the meal is what makes the steps, the shopping and the voice connector agree. | Proposed by Claude | Nothing |
| D862 | A recipe can name its key ingredient, as `keyIngredient`. If it does not, the first one with an amount that scales is offered. Any other can be picked. | Saved recipes name none. The cost: the first is not always the one a person would go by. | Proposed by Claude | Nothing |
| D863 | When something made in a tin, a dish or batches is made at least a tenth smaller or bigger than it would be made anyway, the app says that the tin and the times are still the ones as written, and what to do. It does not change them. | A sum cannot say how long a smaller cake takes, and a made-up time would look as sure as a real one. | Proposed by Claude | Nothing |

Known limits:

- A meal of several dishes is not asked. It is made for the people coming, as before, and its cakes keep their amounts (D790).
- The warning about the tin is shown before the cook, and not again during it.
- Amounts written in a step's own words are not changed.
- A cook that is running keeps the amounts it started with (D572).
- Only the screens hold back a start that nobody has sized. The Worker still accepts one, as an older copy of the site on a phone would send it, and then uses the rule in D790.
- Asking for a new recipe does not ask this yet.
