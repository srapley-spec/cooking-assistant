# Decisions: each step's own share, and asking about a step

These came from Sam's report of 1 Jan 2027: cooking a banana bread by talking to an assistant was much easier than in the app, but the split of the chocolate between the batter and the top was missed.

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D860 | A step can say how much of an ingredient it takes itself (`takes`, by ingredient id, in the ingredient's unit). The app scales it with the rest and shows it as that step's share. The shares of one ingredient may not come to more than there is. | A recipe said only which steps use a thing, so every step showed the total. Words such as "two thirds" leave the cook to do sums with floury hands. | Proposed by Claude | Nothing |
| D861 | The recipe writer is told to give a part as an amount in the step's words and in `takes`, and to say when to look first at anything in an oven for 30 minutes or more. Nothing yet rings at that first look. | Both were what made the spoken cook easy to follow. An alert for the first look needs a change to how timers alert, which is left for later. | Proposed by Claude | Nothing |
| D862 | "Ask about this step" is on each unfinished step of a one-dish cook and answers in place. | The question screen existed but nothing in the app led to it. | Proposed by Claude | Nothing |
