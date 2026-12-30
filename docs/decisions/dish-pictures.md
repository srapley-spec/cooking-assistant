# Decisions: a picture on every recipe

Sam, 30 Dec 2026, said yes to a picture on every card. How it works is Claude's proposal.

| Id | Decision | Why | Status | Replaces |
|---|---|---|---|---|
| D440 | A dish's picture is the household's own photo of it, kept in the Worker's private store and shown only to somebody signed in. It is never in the recipe file or the public data repository. | Recipes are public, and a photo taken at home can show more than the food. It can be made public later; the opposite cannot be undone. The cost is that anyone not signed in sees tiles. | Proposed by Claude | Nothing. Publishing a photo with a cook record stays a separate choice (D141) |
| D441 | The newest photo of a dish is its picture, whether it was added from the recipe or after a meal. Deleting it brings back the one before. | Nobody has to choose a picture, and a photo taken after a meal is used without another step. The cost is that a poor new photo replaces a good one until it is deleted. | Proposed by Claude | Nothing |
| D442 | Until there is a photo, a dish has a plain tile in a colour for its first type of meal, by its place in the list of types. There are six colours, used again after the sixth. | The list of types is the household's own and grows, so no type is named in code. | Proposed by Claude | Nothing |
| D443 | The device sends a small copy with each photo, for lists, and may keep photos it has fetched. | A list of fifty whole photos would be tens of megabytes. The Worker cannot make a picture smaller without a paid service. | Proposed by Claude | Nothing |
