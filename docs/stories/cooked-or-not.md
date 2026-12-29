# Story: cooked, or not cooked yet

Laura, through Sam, 29 Dec 2026: she wants "a really clear distinction between recipes that she's found but hasn't actually created yet, or rather hasn't cooked". Sam agreed a drawing of it the same day. Feature F32, decisions D410 to D414.

Status: built. Tested with invented recipes only, not on a real phone.

## Done when

1. Every recipe says "Cooked" or "Not cooked yet", the same way in the list, on the recipe and on its own page. The two differ in words and shape, not only in colour.
2. A switch at the top of Recipes shows all, cooked, or not cooked yet, with how many of each. The choice is in the address, and works together with search and the filters.
3. One tap on "We've cooked it" marks a recipe and its parts. It stays where it is on the screen, with Undo.
4. A recipe marked by mistake can be changed back at any time.
5. After a meal, the debrief offers "We've cooked it" for each dish not cooked before. Ending a cook saves nothing in public by itself.
6. A new recipe starts as not cooked yet. Whoever checks the draft can say they already cook it. A made-up recipe can't be saved as cooked.
7. A recipe Claude made up says so before and after it is cooked.
8. On a phone the list starts within the first screen.

## Known limits

- "Cooked" means anybody here has made it. It does not say who, when or how often.
- A recipe's own page is made when the site is built, so signed out it can show the old mark until the next build. Signed in, it asks for the stored recipe.
- Changing a recipe with Claude keeps its mark, even when the change is a large one.
- Somebody has to tap, or publish the cook. Marking by itself would need the mark to be kept privately on the server (D412).
- The recipe's public history shows when it was marked, though not by whom.
