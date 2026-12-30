# Decisions: cooking a recipe from its page

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D440 | Every recipe has "Cook this", near the top, for anybody signed in. It opens in place, with "Cook it now" and the next seven days. | Sam, 30 Dec 2026: "Build them", to a review that found no way from a recipe to a day or to cooking it. Where it sits and what it offers are Claude's proposal. | Asked for by Sam; details proposed by Claude | Nothing |
| D441 | "Cook it now" never starts a cook. It opens the steps, and "Start the cook" there is the only thing that does. | The review saw one tap start a real cook hours early, and ending a cook cannot be undone. It costs one more tap. | Proposed by Claude | Nothing |
| D442 | Cooked now, the first step begins at the first five-minute mark at least five minutes away. | Time to read the steps and get things out, and times that are easy to read off a clock. Both numbers are in `packages/site/src/config/meal.json`. | Proposed by Claude | Nothing |
| D443 | Asked for now a second time, a dish already on today by itself is timed again from now and not added twice. That includes one planned for later today. | A second one would double its food on the shopping list. Who is coming is kept. | Proposed by Claude | Nothing |
