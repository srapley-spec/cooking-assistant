# Story: the cupboard, in the shopping list

Sam, 31 Dec 2026: "it needs to be able to mark off what you've already got in the cupboard and just need to check versus what you need to go and buy." Feature F48, decisions D540 to D543.

Status: built. Tested with invented data in Chromium at phone and iPad size. Not tried on a real phone.

## Done when

1. What was seen in the cupboard is in a group of its own, "Check the cupboard", above "To buy", on a meal's Shop stage and on the list for every meal.
2. Each line says what was seen, when, its size and how many, and any date on the lid, with a mark when that date has passed.
3. "We have it" puts the line in the house. "Buy it" moves it to what to buy, for everybody, and it is not asked again for that meal.
4. Nothing in the group goes to Reminders until somebody has answered, and the button that sends says how many are waiting.
5. Where somebody eating cannot have something, it takes a second tap once the packet has been read. What its name says they cannot have stays in what to buy.
6. With no cupboard list, or one with a mistake in it, everything is to buy, as before.

The list is `config/cupboard.json` in the data repository (`schemas/cupboard.schema.json`), with what has been changed in the app since (`cupboard.md`).

## Not in this story

- Seeing and changing the list in the app, which is `cupboard.md`.
- Taking anything off the cupboard list by itself when it is used up. A person does that.

## Known limits

- The amount is not compared: the line says what is needed and what was seen, and a person decides whether it is enough.
- Only what is on the cupboard list is found, so everyday things nobody listed, such as oil, salt and flour, are still "to buy".
- A recipe that says only "thyme" may mean fresh. The dried one is offered, and "Buy it" is the answer.
- If a meal is removed after "We have it", the food is shown as spare, as it is for a tick.
