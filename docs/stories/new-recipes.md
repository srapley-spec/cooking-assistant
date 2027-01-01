# Story: asking for a new recipe

Sam, 29 Dec 2026, said yes to asking the app for a recipe that does not exist yet, such as "a chicken traybake for four, under an hour", and getting a card like every other card. Feature F27, decisions D340 to D349.

Later that day: "Under add - can you just describe what you want. For example listing some ingredients and getting some recommendations as to what to do, before saving is a recipe. This would need to be conversational at start."

Status: the server side is built and tested against a scripted stand-in for the model. The screen for the conversation is built. No real model has written a recipe with it.

## Done when

1. A sentence becomes a draft, checked and saved the same way as a recipe from a photo or a link. Nothing is saved until a person says so.
2. The recipe says it was made up by Claude, whatever the model writes about where it is from.
3. It is marked as not cooked yet, on its card and in lists, until a cook that used it has ended or somebody says they have cooked it. Neither a screen nor an assistant can first save it without the mark. Every recipe has this mark now, not only made-up ones: `cooked-or-not.md`.
4. A probe target is never below the food-safety table, and the model cannot set a limit of its own. A listed food that no step checks is pointed out on the draft.
5. It suits what the people eating cannot have. With nobody picked, that is whoever lives here (D530). The recipe never says who it is for or what was left out for them.
6. Adding a recipe you already have stays the obvious thing on the Add screen: photo and link first and unchanged. "Get ideas for what to cook" is a smaller button below, with its own screen.
7. Saying what you have or fancy brings up to three ideas. You can answer back, and each reply keeps to everything said before.
8. Picking an idea has the recipe written, and opens the draft. Somebody who knows what they want can skip the ideas.
9. An idea that is a recipe there is already opens it, and the conversation is still there on the way back.
10. A recipe there is already is offered only if it suits them. No idea, in its name, its line or what it uses, breaks what the people eating cannot have.
11. When something fails the words are kept. A conversation stops at 10 messages, and its ideas can still be written.
12. Ideas and new recipes take account of what was said about past meals, what has a heart, and how the people eating like their food (F45, D520, D521).
13. Ideas and new recipes know what was seen in the cupboard, without being told. Asked what else a dish needs, the answer names what is on the list and what is not (F59, D760 to D763).
14. Before a recipe is written, the person is asked how much it should make: for the people eating, or from what they have of one ingredient. It always asks, with the likely answer picked, and a recipe that does not fit the answer is refused (F72, D864, D865).

## Order of work

1. The format, the job and the mark, on the server (points 1 to 5).
2. The conversation, on the server and its screen, and the mark on the card (points 3 and 7 to 11).
3. The button on Add and "We've cooked it" on the card (points 3 and 6).
4. "Ideas" in the bar (D202).

## Known limits

- The cupboard list is what was seen on one day. Nothing is taken off it when it is used up, and fresh food is not on it.
- What is in the cupboard is not checked against what an answer in words says about it. Ideas and recipes are still held to the needs of whoever is eating.
- How people like their food is kept only for choices that a saved recipe offers, such as crunchy or soft vegetables. A liking of another sort cannot be entered yet.
- Names in past feedback are hidden only if the person or group is listed.
- The sentence above the ideas is not checked against what somebody cannot have, because "I have left the celery out" is a fair thing to say. The ideas are, and so is any recipe written from them. An idea that says it is "without celery" is refused, which is the safe way round.
- Names from People are hidden from the model however they are typed, capitals or not. If somebody's name is also a food, the model is not told that food. Hiding only names with a capital would send the others, so the food is what is lost.
- Whether what it writes tastes good, or takes the time it says, is unknown until somebody cooks it. That is what the mark is for.
- Allergies are checked by the words in the recipe. It cannot know what a packet contains, and the draft says so. For an allergen the app keeps track of (D350), the recipe has to claim to be free of it, and the draft then says "Not checked" until a person has read the packets.
- A food missing from the food-safety table, such as fish, has no minimum to hold the recipe to, so a probe target in it is refused. The model is told to say in words how to tell that it is cooked, and any temperature in those words is flagged.
- Which foods a recipe uses is the model's own word, and so is that it is vegetarian. Unless it says it is vegetarian or vegan, the draft says which foods were checked and asks the person to look for any other meat or fish.
- Nobody has measured what a conversation costs or how long a reply takes. The most one message can cost is counted against the monthly cap before it is sent.
- The conversation is kept in the browser's tab, so it is gone when the tab or the app is closed, or this device is signed out, and it does not move to another device.
- Leaving the screen while a recipe is being written loses sight of it. If it finishes, it is under Drafts to check.
