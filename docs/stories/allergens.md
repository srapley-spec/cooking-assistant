# Story: allergen tags

Feature F28. Sam, 29 Dec 2026, asked for an allergen tag on every recipe, starting with gluten, with other categories over time.

Status: built, reviewed and on `main` since pull request 70. Tested with invented recipes in Chromium. It has not been tried on a phone or with the real model.

## Done when

- Every recipe says one of three things about gluten, on its card, on its own page and in its text copy: "Gluten-free", "Contains gluten" or "Not checked for gluten". The last is always said there, never left blank.
- A row in a list says only the first two. Where any row says nothing, one line under the list says that nobody has checked those (D451).
- Only a person can make a recipe gluten-free, by saying they have checked every ingredient and read the packets. They can do it on a draft before saving it, and on a saved recipe from "Change this recipe".
- A recipe with an ingredient that has gluten by its name is not shown as gluten-free, whatever it says it suits, unless a person says of that very food that there is none in it (D355). The recipe then says which foods those were. An ingredient whose own name says it is gluten-free does not count. Those words clear only the one food they are about: "gluten-free sausages wrapped in puff pastry" still has gluten, and so does "non-gluten-free flour".
- A dish is gluten-free only if everything in it is, however deep the parts go. It names the parts nobody has checked.
- Foods whose packet has to be read, such as stock, soy sauce, sausages and oats, are named beside "Not checked".
- A new or changed ingredient, method step, choice or summary puts the recipe back to "Not checked", whoever changed it through a proposal, a draft or an adjusted meal. A changed number or time does not. Taking out the ingredient that had gluten does not bring an old check back.
- What a source, an import or an assistant says is a claim, kept in `diet`. It shows as "Not checked for gluten", with "The recipe says it is gluten-free, but nobody has checked". A person's check is a field of its own, `checkedFree`, which no assistant can write.
- An assistant that reads a recipe out, or answers a question about a step, is given what is known about each allergen in the whole dish, in place of the claim and the check.
- A check is saved only if the recipe as stored says nothing that was not on the person's screen, and only if nothing in it has the allergen.
- Recipes can be filtered to those that are gluten-free, or to those nobody has checked. The first also says how many are not checked.
- A person in People who has to avoid gluten, or needs food to be gluten-free, is flagged on every meal they eat at that has a recipe nobody has checked. A visitor eats at a meal once they are picked (D530).
- What an ingredient must be without is said in its name, because the shopping list, Reminders and the freezer leave notes out. A recipe with "gluten-free" or "without nuts" only in a note is not saved, and says which ingredient to change (D356).
- A recipe that contains gluten can also say "Can be made gluten-free", highlighted, in the list, on its card and in its text copy (feature F41, D357 to D359). A footnote at the end says what to use instead of each ingredient, what else changes, and which packets to read.
- That is shown only while the swaps cover every food with gluten, in the recipe and in every part. "Change this recipe" and the draft say what is left over when they do not. The recipe still counts as containing gluten in the filter, in a warning about a meal and when it is read out.
- The assistant suggests the footnote when a recipe is added or made up, marked to check, and for a saved recipe when asked with one button. A person can correct it or take it off a draft. Nothing is saved until they say so.
- Another allergen is added by adding one entry to `packages/core/src/data/allergens.json`. No code changes.

## Where the word lists come from

- Coeliac UK, [a guide to grains](https://www.coeliac.org.uk/app/uploads/Grains-Page/a-guide-to-grains-nov-2024-1.pdf): the grains that have gluten and those that do not.
- Coeliac UK, [gluten-free checklist](https://www.coeliac.org.uk/app/uploads/gluten-free-checklist-may-2024-1-1.pdf): foods that are safe, not safe, or need the label read.
- Coeliac UK, [oats](https://www.coeliac.org.uk/living-with-coeliac-disease/food-and-drink/food-and-drink-information/oats/): only oats labelled gluten-free are suitable, and a very small number of people still react to those. So oats are always something to check.

The lists put those sources into the words recipes use, and add everyday foods made from the same grains, such as baguette and penne. The lists only help a person look. A food missing from them leaves a recipe "Not checked", never "Gluten-free".

## Known limits

- The app cannot know the brand somebody buys, what a packet says today, or whether crumbs from other food got in. The card says so.
- It looks for gluten in ingredients and the notes on them, not in the words of the method. If flour is not an ingredient, "Dust with flour" in a step leaves the recipe "Not checked", not "Contains gluten". The person checking has to read the method too.
- The footnote is checked against ingredients, not the method or the footnote's own notes: a step or a note that brings in flour no ingredient names has to be spotted by whoever checks it.
- Where the recipe itself lists gluten or wheat, at least one swap must be for an ingredient that may have it. The app cannot tell whether that was all of it, so the footnote says what the recipe lists and to make sure nothing else has any.
- Whether a swap works in the pan is the assistant's opinion until somebody cooks it. What it writes has not been tried with the real model.
- A note that also offers a choice, such as "gluten-free, white or brown", is taken for a remark, so it is not asked about. Only the foods in `packages/core/src/data/absences.json` are asked about: the 14 allergens that [have to be declared in the UK](https://www.food.gov.uk/business-guidance/allergen-guidance-for-food-businesses), their common kinds, and some other foods people avoid. "Without seeds" is left alone. So is any food not on that list, and "no salt", which is usually about the cooking.
- A person who says a recipe is gluten-free is believed, except where an ingredient plainly says otherwise.
- A whole recipe saved through `PUT /recipes/:id` keeps the check it is sent with. No screen sends one.
- Rewording a step means checking again, even if the new words are harmless.
- When the assistant is changing a recipe or a meal it still sees the recipe as it is written, claims included, because it has to be able to change them.
- The other allergens food businesses must declare are not on the list yet. For those the older, looser matching in `private-plans.md` still applies.
