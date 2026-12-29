# Story: change any saved recipe

Feature F26. Sam, 29 Dec 2026, said yes to changing any recipe whenever he likes, such as "make this gluten-free" or "use less sugar", with every change shown before it saves and no food-safety temperature lowered by the assistant.

Status: built, awaiting independent review. Tested against a scripted stand-in for the model. It has never been tried with the real one.

## Done when

- A signed-in person opens a recipe, presses "Change this recipe" and says what to change in one box.
- Each change comes back as before and after with a reason. Any can be rejected, and one button saves the rest in one commit: all of them, or none.
- Nothing is saved before that button. The recipe drawn on the screen follows as soon as it is saved.
- Asking again takes the place of what was suggested and not saved.
- A change that lowers, removes or goes round a safe minimum is refused, both when it is suggested and when it is saved.
- A change to a part names the other dishes it would change.
- A change that brings in a new food names it and what each dish it goes into says it contains and suits, and asks whether that is still true. It also says to look at the temperature checks, or that there are none. A change for one meal says the same.
- Adding or taking off one allergy entry never loses another that the screen had not seen. A recipe that has never said what it contains is shown differently from one that says there is nothing.
- The assistant can add to what a recipe contains. Only a person can take something off, or say that it suits a diet, and taking off a warning asks them to check the ingredients first.

## Choices made here

- The recipe itself changes; no copy is made (D330). The earlier version stays in the data repository's history, and the app has no button to go back to it.
- The changes use the same proposals as the debrief and the voice connector, so they also wait under "Proposed changes" on Home.

## Known limits

- A cooking time in a recipe with no temperature check can be shortened. The person sees it before saving, but nothing else stops it.
- The assistant is told not to swap one meat for another where there are temperature checks. The Worker cannot tell meat from anything else, so it warns about every new food. It sees a food only as an ingredient or a part, not in the words of a step.
- A person can type only into the box and the allergy lists. There is no screen for editing a saved recipe line by line.
- A recipe's own page is written when the site is built, so it shows the old version until the next build. The screen links to the recipe inside Recipes instead, which shows what is stored now.
