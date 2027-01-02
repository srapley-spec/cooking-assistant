# Story: what is in the cupboard, kept up to date

On 31 Dec 2026 Sam was asked whether to add a Cupboard section to the app, and chose to have it built. Feature F80, decisions D900 to D905.

Status: built, at `/cupboard/`. Tested with invented data in Chromium at phone and iPad size. Not tried on a real phone.

## Done when

1. Everything in the cupboard is in one place, in its groups, and can be searched by any of its names or its make. A long list begins folded into its groups.
2. Something that ran out is taken off in one tap, and waits under "Ran out" until somebody says it was bought again.
3. Something bought is added with only its name. Where somebody counted, "Used one" and "Got another" keep the number right.
4. What nobody was sure of, and what has a date that is past, can each be shown by itself. "It is right as it is", or a new name or make, settles what was not sure.
5. Each step can be undone, from wherever on the page it was done.
6. The shopping list, the assistant in the app and the connector for Claude and ChatGPT all go by the changes at once.
7. Nothing changed here is written to the public list it started from.
8. Week links to it from both of its views, and so does "Check the cupboard" on a shopping list.

## Not in this story

- Adding things by speaking or from a photo, as the freezer has.
- Putting what ran out on a shopping list. The list is made from planned meals only.
- Adding to the cupboard what was ticked as bought, or taking off what a cook used.

## Known limits

- The public list gives its things no id, so one is made from the name, make and size. If one of those is corrected in `config/cupboard.json` after it was changed or ran out in the app, both may be listed, or it may come back. Correct it in the app instead.
- What was changed in the app wins over a newer public list. If that list is checked again and replaced, a thing changed in the app stays as the app has it. One marked "Ran out" before then stays under "Ran out", even if it was seen again.
- A date past is shown and changes nothing else: the label does not say what kind of date it is (D543).
- Nobody is told here what somebody eating cannot have. The shopping list and the assistant still check that (D542, D762).
- "Bought again" keeps the make, size and note of the last one. Change it if the new one is different.
