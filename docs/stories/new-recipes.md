# Story: asking for a new recipe

Sam, 29 Dec 2026, said yes to asking the app for a recipe that does not exist yet, such as "a chicken traybake for four, under an hour", and getting a card like every other card. Feature F27, decisions D340 to D345.

Status: the server side is built and tested against a scripted stand-in for the model. The screens are not built. No real model has written a recipe with it.

## Done when

1. A sentence becomes a draft, checked and saved the same way as a recipe from a photo or a link. Nothing is saved until a person says so.
2. The recipe says it was made up by Claude, whatever the model writes about where it is from.
3. It is marked as not cooked yet, on its card and in lists, until a published cook has used it or somebody says they have cooked it. Neither a screen nor an assistant can first save it without the mark.
4. A probe target is never below the food-safety table, and the model cannot set a limit of its own. A listed food that no step checks is pointed out on the draft.
5. It suits what the people eating cannot have. The recipe never says who it is for or what was left out for them.
6. Adding a recipe you already have stays the obvious thing on the Add screen. Asking for a new one is a quiet line below, with its own screen.

## Order of work

1. The format, the job and the mark, on the server (points 1 to 5).
2. The screen, the line on Add, the mark on the card and "We've cooked it" (points 3 and 6). After pull requests 45 and 49 and the new Add screen, which change the same files.

## Known limits

- Whether what it writes tastes good, or takes the time it says, is unknown until somebody cooks it. That is what the mark is for.
- Allergies are checked by the words in the recipe. It cannot know what a packet contains, and the draft says so. For an allergen the app keeps track of (D350), the recipe has to claim to be free of it, and the draft then says "Not checked" until a person has read the packets.
- A food missing from the food-safety table, such as fish, has no minimum to hold the recipe to, so a probe target in it is refused. The model is told to say in words how to tell that it is cooked, and any temperature in those words is flagged.
- Which foods a recipe uses is the model's own word, and so is that it is vegetarian. Unless it says it is vegetarian or vegan, the draft says which foods were checked and asks the person to look for any other meat or fish.
