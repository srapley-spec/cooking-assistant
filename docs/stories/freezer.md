# Story: what is in the freezer, and using it up

Sam, 29 Dec 2026: "We also need a what's in the freezer section of the app, because we have a lot of stuff in the freezer that I'd like to do an inventory of and that can be stored, and then the app can help us actually use it so we don't have stuff sitting and getting thrown away."

Status: the list and the order to use things in are built on the server and in the core. The screens are built as Sam agreed them on 29 Dec 2026, at `/freezer/` and `/freezer/add/`. Nothing in the app links to them until the Week screen is there to hold the link. Feature F30, decisions D400 to D405.

## Done when

Built here:

- A drawer is saved in one go, and saved once even when it is sent twice.
- Something can be changed, moved, used up, thrown away, or put back after a mistake.
- What to use first comes first. Nothing is guessed: no date or no kind of food means "not known".
- The list answers only to a signed-in device.
- What somebody says or types, or up to three photos of a drawer, is read into a list to check. Nothing is saved by reading it, and what was unclear says what to check.

- The first inventory can be done one drawer at a time, standing at the freezer, and still works one thing at a time without the assistant.
- Using some, using it all, throwing it away, moving and changing something can each be undone.
- From something in the freezer, the household's own recipes that use it are offered.

Still to come:

- A link to the freezer from Week, with a line when something is past its best.
- After the household's own recipes, ideas for new ones that use it.
- The shopping list offers what is already frozen, and uses it only when a person says so.
- Something kept for a planned meal says so, and is free again when the meal is removed.

## Limits

- Recipes are found by the words of their ingredients, so one that says it another way, such as "stock" for chicken stock, is missed.
- A photo and a spoken list have never been read by a real model, and the screens have not been used on a real phone or iPad.
- The app trusts the date and place it is given. It does not know the freezer's temperature.
- It says nothing about food frozen after its use-by date.
- It does not check what is in the freezer against what someone cannot eat. A tub's contents are only what somebody called it.
