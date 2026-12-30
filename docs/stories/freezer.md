# Story: what is in the freezer, and using it up

Sam, 29 Dec 2026: "We also need a what's in the freezer section of the app, because we have a lot of stuff in the freezer that I'd like to do an inventory of and that can be stored, and then the app can help us actually use it so we don't have stuff sitting and getting thrown away."

Status: the list and the order to use things in are built on the server and in the core. The screens are built as Sam agreed them on 29 Dec 2026, at `/freezer/` and `/freezer/add/`. Week links to them. Features F30 and F35, decisions D400 to D405 and D430 to D432.

## Done when

Built here:

- A drawer is saved in one go, and saved once even when it is sent twice.
- Something can be changed, moved, used up, thrown away, or put back after a mistake.
- What to use first comes first. Nothing is guessed: no date or no kind of food means "not known".
- The list answers only to a signed-in device.
- What somebody says or types, or up to three photos of a drawer, is read into a list to check. Nothing is saved by reading it, and what was unclear says what to check.

- The first inventory can be done one drawer at a time, standing at the freezer, and still works one thing at a time without the assistant.
- Using some, using it all, throwing it away, moving and changing something can each be undone.
- Week links to the freezer from both of its views, and says how many things in it are past their best.
- From something in the freezer, the household's own recipes that use it are offered.
- The shopping list offers what is already frozen, and uses it only when a person says so. Where the amounts cannot be compared, it asks whether there is enough.
- Where somebody eating cannot have something, food whose name says it has it is never offered. Anything nobody has checked says so, and takes a second tap once the packet has been read. "Get ideas" gives the same warning.
- Something kept for a planned meal says so, and is free again when the meal is removed.
- After the household's own recipes, "Get ideas" opens the conversation about what to cook with the question already in the box. Nothing is sent until somebody chooses Suggest ideas.

## Limits

- Recipes are found by the words of their ingredients, so one that says it another way, such as "stock" for chicken stock, is missed.
- Only something whose name says exactly what the line asks for is offered, apart from words such as "frozen" and "chopped" (`packages/core/src/data/plain-words.json`). Bread is never offered for gluten-free bread, nor milk for oat milk. So "Mince" is missed for beef mince: name things in full.
- Where a recipe says only "sausages", gluten-free ones in the freezer are missed, because the names differ.
- The app knows no more of frozen food than its name, so plain food such as peas has to be checked too, and so does anything called gluten-free. What was checked is not stored, so it is asked again for the next meal.
- When somebody who cannot have something joins a meal after food was kept for it, the shopping list does not warn again about what is kept. The meal's own warnings about its recipes still show.
- One line of shopping gives one offer for all its meals, so a need at one of them counts for the others on that line.
- A photo and a spoken list have never been read by a real model, and the screens have not been used on a real phone or iPad.
- When part of something kept for a meal is taken out early, the app offers less of the rest than there is until that meal is over. It cannot tell whether what was taken was the meal's own.
- Something kept for part of a line is let go by ticking the line and unticking it again. There is no button of its own for that.
- Something kept for a meal and then used is still counted for that meal, even if it was used for something else.
- The app trusts the date and place it is given. It does not know the freezer's temperature.
- It says nothing about food frozen after its use-by date.
- The freezer's own screen says nothing about what someone cannot eat. A tub's contents are only what somebody called it.
