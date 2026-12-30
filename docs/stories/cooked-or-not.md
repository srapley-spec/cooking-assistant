# Story: cooked, or not cooked yet

Laura, through Sam, 29 Dec 2026: she wants "a really clear distinction between recipes that she's found but hasn't actually created yet, or rather hasn't cooked". Sam agreed a drawing of it the same day. Feature F32, decisions D410 to D417. That evening Sam was asked whether what has been cooked, and who saved a recipe, should stay out of the public data, and chose "Keep both private".

Status: built. Tested with invented recipes only, not on a real phone.

## Done when

1. To somebody signed in, every recipe says "Cooked" or "Not cooked yet", the same way in the list, on the recipe and on its own page. The two differ in words and shape, not only in colour.
2. A switch under Filter on Recipes (D440) shows all, cooked, or not cooked yet, with how many of each. The choice is in the address, and works together with search and the filters.
3. One tap on "We've cooked it" marks a recipe and its parts. It stays where it is on the screen, with Undo.
4. A recipe marked by mistake can be changed back at any time.
5. Ending a cook marks every dish somebody ticked a step of. The debrief offers "We've cooked it" for each dish of the meal still not marked. Neither saves anything in public.
6. A new recipe starts as not cooked yet. Whoever checks the draft can say they already cook it. A made-up recipe can't be saved as cooked.
7. A recipe Claude made up says so before and after it is cooked.
8. On a phone the list starts within the first screen.
9. Somebody not signed in is not told which are cooked, on any screen or page.
10. No public save says which recipes have been cooked, or who made it. A recipe saved before this has been cooked if the record of a meal written up afterwards has it.

## Known limits

- "Cooked" means anybody here has made it. It does not say who, when or how often.
- With no connection, or a server that does not answer in time, nobody is told, because the mark is not in the pages built with the site.
- Changing a recipe with Claude keeps its mark, even when the change is a large one.
- A dish made without ticking any of its steps is not marked until somebody says so.
- A recipe stored before this that had `untested` in its public file keeps it there until it is next saved. What earlier public saves said, names included, stays in the history of the data repository, which is not rewritten.
- A public record of a meal still shows that its dishes were cooked. Somebody chooses to publish that, after seeing it.
