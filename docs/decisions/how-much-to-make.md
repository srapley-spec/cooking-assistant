# Decisions: how much to make

Sam, 1 Jan 2027: the app "should always ask if it wants to adjust the ingredients for the number of people or to base the recipe on the key ingredient - eg the bananas."

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D860 | Before a saved recipe is cooked, the app asks how much it should make: for the people eating, or from what there is of one ingredient. The rest of the dish follows either way, its parts too. | The app decided by itself, and made a fifth of a banana bread. | Decided by Sam, 1 Jan 2027 | The app deciding by itself, in D790 |
| D861 | The likely answer is picked already, and every amount it comes to is shown: the amounts that would be used anyway for a cake and anything else made to a size (as written, or for as many batches as this meal has), and the people eating for the rest. It is asked once. The answer is kept with the meal as `amounts`, and can be changed until the cook starts. An amount is kept with its unit, and if the recipe measures that ingredient in another unit by then, it is asked again. The button that starts the cook waits for it. | A question nobody has to think about costs one look. Keeping it with the meal is what makes the steps, the shopping and the voice connector agree. | Proposed by Claude | Nothing |
| D862 | A recipe can name its key ingredient, as `keyIngredient`. If it does not, the first one with an amount that scales is offered. Any other can be picked. | Saved recipes name none. The cost: the first is not always the one a person would go by. | Proposed by Claude | Nothing |
| D863 | When something made in a tin, a dish or batches is made at least a tenth smaller or bigger than it would be made anyway, the app says that the tin and the times are still the ones as written, and what to do. It does not change them. | A sum cannot say how long a smaller cake takes, and a made-up time would look as sure as a real one. | Proposed by Claude | Nothing |
| D864 | The same is asked every time a new recipe is to be written, before it is. The likely answer is picked from what was typed, such as "5 ripe bananas" or "for four". Something counted is taken for food only if it is a food the app knows is counted, or is described as one ("ripe"). | Sam's words were "always ask". Once it is written, the amounts are harder to change. | Decided by Sam, 1 Jan 2027; the guess is proposed by Claude | Nothing |
| D865 | The answer is its own part of the request. The Worker checks the recipe against it, and sends back one that does not use exactly that much, or does not serve that many. The answer is kept with the draft, for talking it over, and is told to the assistant for as long as the draft still fits it. Once somebody changes the amount there, the old one is not brought up again. | The assistant was told of 5 bananas once before, and being told was not enough. | Proposed by Claude | Nothing |
| D866 | A meal of several dishes is asked once, for the whole meal: how many are eating. Every dish follows that, except a cake or anything else made to a size, which starts from its own amounts and is shown by name. Any other dish can be picked to go by what there is of one of its ingredients. Adding a dish to the meal later asks again, with the other answers kept. | Sam's words were "always ask", and a roast should not bring up a question for each of its dishes. | That it asks is decided by Sam, 1 Jan 2027; how it asks is proposed by Claude | Nothing |

Known limits:

- In a meal of several dishes, amounts are shown in the question only for a dish that goes by what there is. The rest are on the steps and in the shopping list.
- The warning about the tin is shown before the cook, and not again during it.
- Amounts written in a step's own words are not changed.
- A cook that is running keeps the amounts it started with (D572).
- Only the screens hold back a start that nobody has sized. The Worker still accepts one, as an older copy of the site on a phone would send it, and then uses the rule in D790.
- The amount read out of what somebody typed is a first guess from a short list of words. What they have must be named, and is matched to the recipe by its words, so "nanas" would be sent back as not being bananas.
- A recipe read from a photo or a link is not asked about when it is added, because its amounts are its own. It is asked about when it is cooked.
- Whether a real model keeps to the amount at the first try has not been measured. If it does not, its answer is sent back once, and then the recipe is not written.
