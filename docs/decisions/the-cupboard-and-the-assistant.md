# Decisions: what the assistant knows of the cupboard

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D760 | Every job that says what to cook with is given the cupboard list: ideas, new recipes, changes to a recipe before or after it is saved, changes to one meal, and questions about a step. Reading a recipe in from a page or a photo is not, because that writes down what the source says. | Sam asked Ideas to look in the cupboard and it could not (1 Jan 2027): the point of the list is that the app uses it. It costs about a cent a message, by estimate. | The use is Sam's; which jobs is proposed by Claude | Nothing |
| D761 | What is on the list counts as something they have. What is not on it is never called missing, only "not on the list". What the person says wins. | The list is what was seen on one day, and nobody listed flour, sugar or anything fresh. | Proposed by Claude | Nothing |
| D762 | Anything `unconfirmed` is left out, and so is anything whose names or note say that somebody eating cannot have it, as for the shopping list (D541, D542). For the rest the assistant is told that nobody has checked the packets. A question about a step is now told what has to be avoided too. | A suggestion to use something from the cupboard could otherwise break a need. | Proposed by Claude | Nothing |
| D763 | A recipe, or a change to one, never says what was in the cupboard, its brand or its age. | Recipes are public, and are cooked again when the cupboard has changed. | Proposed by Claude | Nothing |
